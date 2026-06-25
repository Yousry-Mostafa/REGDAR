import { Injectable, OnModuleInit, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { QueueService } from '../queue/queue.service';
import { S3Service } from '../documents/extraction/s3.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import PDFDocument from 'pdfkit';
import * as ExcelJS from 'exceljs';

@Injectable()
export class ReportsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queueService: QueueService,
    private readonly s3Service: S3Service,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  onModuleInit() {
    this.queueService.registerHandler(
      'report-generation',
      async (data: { reportId: string; orgId: string }) => {
        await this.runReportGeneration(data.reportId, data.orgId);
      },
    );
  }

  async triggerReport(orgId: string, userId: string, type: string) {
    const report = await this.prisma.report.create({
      data: {
        orgId,
        type,
        status: 'pending',
        generatedBy: userId,
      },
    });

    await this.queueService.addJob('report-generation', {
      reportId: report.id,
      orgId,
    });

    await this.auditService.log({
      orgId,
      userId,
      action: 'REPORT_REQUESTED',
      entityType: 'Report',
      entityId: report.id,
      metadata: { type },
    });

    return report;
  }

  async listReports(orgId: string) {
    return this.prisma.report.findMany({
      where: { orgId },
      orderBy: { startedAt: 'desc' },
    });
  }

  async getReport(orgId: string, reportId: string) {
    const report = await this.prisma.report.findFirst({
      where: { id: reportId, orgId },
    });

    if (!report) {
      throw new NotFoundException('Report not found');
    }

    return report;
  }

  async runReportGeneration(reportId: string, orgId: string) {
    const report = await this.prisma.report.findUnique({
      where: { id: reportId },
    });

    if (!report) return;

    try {
      await this.prisma.report.update({
        where: { id: reportId },
        data: { status: 'processing' },
      });

      const org = await this.prisma.organization.findUniqueOrThrow({
        where: { id: orgId },
      });

      // 1. Gather all required datasets
      const docsCount = await this.prisma.internalDocument.count({
        where: { orgId, isLatestVersion: true },
      });

      const obligations = await this.prisma.obligation.findMany({
        where: {
          regulation: {
            detectedAt: { lte: new Date() },
          },
        },
      });

      const assessments = await this.prisma.impactAssessment.findMany({
        where: { orgId },
        include: {
          document: true,
          regulation: true,
          reviewedBy: true,
        },
      });

      const totalAssessments = assessments.length;
      const pendingAssessments = assessments.filter(
        (a) => a.status === 'needs_review' || a.status === 'pending',
      ).length;
      const approvedAssessments = assessments.filter(
        (a) => a.status === 'approved',
      ).length;
      const rejectedAssessments = assessments.filter(
        (a) => a.status === 'rejected',
      ).length;

      let complianceScore = 100;
      if (totalAssessments > 0) {
        complianceScore = Math.round(
          ((totalAssessments - pendingAssessments) / totalAssessments) * 100,
        );
      }

      const tasks = await this.prisma.remediationTask.findMany({
        where: {
          assessment: { orgId },
        },
        include: {
          assignedTo: true,
          assessment: true,
        },
      });

      const openTasks = tasks.filter(
        (t) => t.status === 'pending' || t.status === 'in_progress',
      );
      const overdueTasks = tasks.filter(
        (t) => t.status !== 'completed' && t.dueDate && t.dueDate < new Date(),
      );
      const criticalTasks = tasks.filter(
        (t) => t.urgency === 'critical' && t.status !== 'completed',
      );

      const auditLogs = await this.prisma.auditLog.findMany({
        where: { orgId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          user: true,
        },
      });

      const changes = await this.prisma.regulationChange.findMany({
        orderBy: { detectedAt: 'desc' },
        take: 30,
        include: {
          regulationSource: true,
        },
      });

      // SLA Tracking calculations
      const totalTasksCount = tasks.length;
      const overdueTasksCount = overdueTasks.length;
      const breachedSlaCount =
        tasks.filter(
          (t) => t.completedAt && t.dueDate && t.completedAt > t.dueDate,
        ).length + overdueTasksCount;

      const slaBreachRate =
        totalTasksCount > 0
          ? Math.round((breachedSlaCount / totalTasksCount) * 100)
          : 0;
      const slaOnTimeRate = 100 - slaBreachRate;

      // 2. Generate PDF and XLSX files
      const pdfBuffer = await this.generatePdf({
        orgName: org.name,
        type: report.type,
        complianceScore,
        docsCount,
        obligationsCount: obligations.length,
        totalAssessments,
        pendingAssessments,
        approvedAssessments,
        rejectedAssessments,
        openTasks,
        overdueTasks,
        criticalTasks,
        auditLogs,
        changes,
        slaOnTimeRate,
      });

      const xlsxBuffer = await this.generateXlsx({
        orgName: org.name,
        type: report.type,
        complianceScore,
        docsCount,
        obligationsCount: obligations.length,
        totalAssessments,
        pendingAssessments,
        approvedAssessments,
        rejectedAssessments,
        tasks,
        auditLogs,
        changes,
        slaOnTimeRate,
      });

      // 3. Upload both files to S3
      const timestamp = Date.now();
      const pdfKey = `orgs/${orgId}/reports/${reportId}/report_${timestamp}.pdf`;
      const xlsxKey = `orgs/${orgId}/reports/${reportId}/report_${timestamp}.xlsx`;

      const pdfUrl = await this.s3Service.uploadBuffer(
        pdfKey,
        pdfBuffer,
        'application/pdf',
      );
      await this.s3Service.uploadBuffer(
        xlsxKey,
        xlsxBuffer,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );

      // 4. Complete report record status
      await this.prisma.report.update({
        where: { id: reportId },
        data: {
          status: 'completed',
          fileUrl: pdfUrl, // primary display url is PDF
          completedAt: new Date(),
        },
      });

      // 5. In-App Notification Trigger
      if (report.generatedBy) {
        await this.notificationsService.createNotification({
          orgId,
          userId: report.generatedBy,
          type: 'REPORT_GENERATED',
          title: `Report Ready: ${report.type.replace(/_/g, ' ')}`,
          body: `Your compliance report has been generated successfully and is ready for download.`,
          metadata: { reportId: report.id, fileUrl: pdfUrl },
        });
      }
    } catch (err) {
      await this.prisma.report.update({
        where: { id: reportId },
        data: {
          status: 'failed',
          failedAt: new Date(),
          error: err.message || String(err),
        },
      });

      if (report.generatedBy) {
        await this.notificationsService.createNotification({
          orgId,
          userId: report.generatedBy,
          type: 'REPORT_FAILED',
          title: `Report Generation Failed`,
          body: `An error occurred while generating your report: ${err.message || String(err)}`,
          metadata: { reportId: report.id },
        });
      }
    }
  }

  private async generatePdf(data: any): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      const chunks: Buffer[] = [];

      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', (err) => reject(err));

      // Brand Title Header
      doc
        .fillColor('#1e293b')
        .fontSize(24)
        .text('REGDAR COMPLIANCE REPORT', { align: 'center' });
      doc.moveDown(0.2);
      doc
        .fillColor('#64748b')
        .fontSize(12)
        .text(data.type.replace(/_/g, ' ').toUpperCase(), { align: 'center' });
      doc.moveDown(1);

      // Metadata Block
      doc
        .strokeColor('#e2e8f0')
        .lineWidth(1)
        .moveTo(50, doc.y)
        .lineTo(545, doc.y)
        .stroke();
      doc.moveDown(0.5);
      doc.fillColor('#334155').fontSize(10);
      doc.text(`Organization Name: ${data.orgName}`);
      doc.text(`Report Timestamp: ${new Date().toLocaleString()}`);
      doc.text(`Compliance Score Rating: ${data.complianceScore}%`);
      doc.moveDown(0.5);
      doc.stroke();
      doc.moveDown(1);

      // Compliance summary section
      doc
        .fillColor('#0f172a')
        .fontSize(16)
        .text('Executive Summary', { underline: true });
      doc.moveDown(0.5);
      doc.fillColor('#334155').fontSize(10);
      doc.text(`Active compliance monitored documents: ${data.docsCount}`);
      doc.text(`Discovered compliance obligations: ${data.obligationsCount}`);
      doc.text(`Total impact assessments: ${data.totalAssessments}`);
      doc.text(`SLA Performance standing: ${data.slaOnTimeRate}% On-Time`);
      doc.moveDown(1.5);

      // Section depending on type
      if (data.type === 'OPEN_TASKS' || data.type === 'COMPLIANCE_SUMMARY') {
        doc
          .fillColor('#0f172a')
          .fontSize(14)
          .text('Remediation Work Plan (Open Tasks)', { underline: true });
        doc.moveDown(0.5);
        if (data.openTasks.length === 0) {
          doc.fillColor('#64748b').fontSize(10).text('No open tasks found.');
        } else {
          doc.fillColor('#334155').fontSize(10);
          for (const t of data.openTasks.slice(0, 10)) {
            doc.text(
              `• [${t.urgency.toUpperCase()}] ${t.title} - Assigned to: ${t.assignedTo?.name || 'Unassigned'} (Due: ${t.dueDate ? new Date(t.dueDate).toLocaleDateString() : 'N/A'})`,
            );
            doc.moveDown(0.2);
          }
        }
        doc.moveDown(1.5);
      }

      if (data.type === 'OVERDUE_TASKS') {
        doc
          .fillColor('#dc2626')
          .fontSize(14)
          .text('SLA Overdue Task List', { underline: true });
        doc.moveDown(0.5);
        if (data.overdueTasks.length === 0) {
          doc.fillColor('#64748b').fontSize(10).text('No overdue tasks found.');
        } else {
          doc.fillColor('#dc2626').fontSize(10);
          for (const t of data.overdueTasks.slice(0, 10)) {
            doc.text(
              `• Overdue: ${t.title} - Assigned to: ${t.assignedTo?.name || 'Unassigned'} (Due: ${new Date(t.dueDate).toLocaleDateString()})`,
            );
            doc.moveDown(0.2);
          }
        }
        doc.moveDown(1.5);
      }

      // Add footer helper
      const pages = doc.bufferedPageRange();
      for (let i = 0; i < pages.count; i++) {
        doc.switchToPage(i);
        doc.fillColor('#94a3b8').fontSize(8);
        doc.text(
          `Page ${i + 1} of ${pages.count} • Regdar SaaS Technology Security Assessment`,
          50,
          800,
          { align: 'center', width: 495 },
        );
      }

      doc.end();
    });
  }

  private async generateXlsx(data: any): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();

    // 1. Summary sheet
    const summarySheet = workbook.addWorksheet('Summary');
    summarySheet.views = [{ showGridLines: true }];

    // Columns config
    summarySheet.columns = [
      { header: 'Compliance Metric', key: 'metric', width: 35 },
      { header: 'Value / Standing', key: 'value', width: 40 },
    ];

    // Style headers
    summarySheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFF' } };
    summarySheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: '1e293b' },
    };

    summarySheet.addRows([
      { metric: 'Organization Name', value: data.orgName },
      { metric: 'Report Run Date', value: new Date().toLocaleString() },
      { metric: 'Compliance Rating Score', value: `${data.complianceScore}%` },
      { metric: 'Active Monitored Policies', value: data.docsCount },
      { metric: 'Discovered Obligations', value: data.obligationsCount },
      { metric: 'SLA Task On-Time Rating', value: `${data.slaOnTimeRate}%` },
    ]);

    // 2. Tasks detail sheet
    const tasksSheet = workbook.addWorksheet('Remediation Tasks');
    tasksSheet.views = [{ showGridLines: true }];
    tasksSheet.columns = [
      { header: 'Task ID', key: 'id', width: 36 },
      { header: 'Title', key: 'title', width: 30 },
      { header: 'Status', key: 'status', width: 15 },
      { header: 'Urgency', key: 'urgency', width: 15 },
      { header: 'Due Date', key: 'dueDate', width: 20 },
      { header: 'Assignee', key: 'assignee', width: 25 },
    ];

    tasksSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFF' } };
    tasksSheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: '0284c7' },
    };

    if (data.tasks) {
      data.tasks.forEach((t: any) => {
        tasksSheet.addRow({
          id: t.id,
          title: t.title,
          status: t.status,
          urgency: t.urgency,
          dueDate: t.dueDate ? new Date(t.dueDate).toLocaleDateString() : 'N/A',
          assignee: t.assignedTo?.name || 'Unassigned',
        });
      });
    }

    // Add filter on Tasks
    tasksSheet.autoFilter = 'A1:F1';

    // 3. Audit Logs sheet
    const logsSheet = workbook.addWorksheet('Compliance Audit trail');
    logsSheet.views = [{ showGridLines: true }];
    logsSheet.columns = [
      { header: 'Timestamp', key: 'createdAt', width: 22 },
      { header: 'User Email', key: 'email', width: 25 },
      { header: 'User Action', key: 'action', width: 25 },
      { header: 'Target Area', key: 'entityType', width: 20 },
      { header: 'IP address', key: 'ip', width: 18 },
    ];

    logsSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFF' } };
    logsSheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: '475569' },
    };

    if (data.auditLogs) {
      data.auditLogs.forEach((l: any) => {
        logsSheet.addRow({
          createdAt: new Date(l.createdAt).toLocaleString(),
          email: l.user?.email || 'SYSTEM',
          action: l.action,
          entityType: l.entityType,
          ip: l.ipAddress || 'Internal',
        });
      });
    }

    const buffer = (await workbook.xlsx.writeBuffer()) as unknown as Buffer;
    return buffer;
  }
}
