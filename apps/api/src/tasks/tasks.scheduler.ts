import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class TasksScheduler {
  private readonly logger = new Logger(TasksScheduler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // Run daily at 8:00 AM
  @Cron('0 8 * * *')
  async handleDailyTasksCheck() {
    this.logger.log('Starting daily tasks overdue and escalation check...');
    try {
      const now = new Date();
      const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);

      const overdueTasks = await this.prisma.remediationTask.findMany({
        where: {
          dueDate: {
            lt: now,
          },
          status: {
            notIn: ['completed', 'dismissed'],
          },
        },
        include: {
          assignedTo: true,
          assessment: {
            include: {
              org: true,
              regulation: true,
            },
          },
        },
      });

      this.logger.log(`Found ${overdueTasks.length} overdue tasks.`);

      for (const task of overdueTasks) {
        const isCriticalEscalation =
          task.dueDate && task.dueDate < threeDaysAgo;

        if (isCriticalEscalation) {
          const admins = await this.prisma.user.findMany({
            where: {
              orgId: task.assessment.orgId,
              role: 'admin',
            },
          });

          const adminSubject = `[CRITICAL ESCALATION] Overdue Task SLA Breached: ${task.title}`;
          const adminHtml = `
            <h2>Critical Task SLA Breach</h2>
            <p>The task <strong>${task.title}</strong> is overdue by more than 72 hours.</p>
            <p><strong>Description:</strong> ${task.description}</p>
            <p><strong>Due Date:</strong> ${task.dueDate?.toLocaleDateString() || 'No due date'}</p>
            <p><strong>Assignee:</strong> ${task.assignedTo?.name || 'Unassigned'}</p>
            <p><strong>Regulation:</strong> ${task.assessment.regulation.title}</p>
            <p>Please log in to the Regdar dashboard to resolve this compliance risk immediately.</p>
          `;

          for (const admin of admins) {
            await this.emailService.sendEmail(
              admin.email,
              adminSubject,
              adminHtml,
            );
            await this.notificationsService.createNotification({
              orgId: task.assessment.orgId,
              userId: admin.id,
              type: 'ESCALATION_TRIGGERED',
              title: `SLA Breached: Overdue Task Escalation`,
              body: `Task "${task.title}" is overdue by more than 72 hours and SLA has been breached.`,
              metadata: { taskId: task.id },
            });
          }
        } else {
          if (task.assignedTo) {
            const warningSubject = `[WARNING] Task is Overdue: ${task.title}`;
            const warningHtml = `
              <h2>Task Overdue Alert</h2>
              <p>Hello ${task.assignedTo.name},</p>
              <p>The compliance remediation task <strong>${task.title}</strong> assigned to you is overdue.</p>
              <p><strong>Description:</strong> ${task.description}</p>
              <p><strong>Due Date:</strong> ${task.dueDate?.toLocaleDateString() || 'No due date'}</p>
              <p>Please complete this task as soon as possible to avoid escalation to your organization admin.</p>
            `;
            await this.emailService.sendEmail(
              task.assignedTo.email,
              warningSubject,
              warningHtml,
            );
            await this.notificationsService.createNotification({
              orgId: task.assessment.orgId,
              userId: task.assignedTo.id,
              type: 'TASK_OVERDUE',
              title: `Task Overdue Warning: ${task.title}`,
              body: `Your assigned task "${task.title}" is overdue. Please resolve it as soon as possible.`,
              metadata: { taskId: task.id },
            });
          }
        }
      }
    } catch (err) {
      this.logger.error(`Daily tasks check failed: ${err.message}`);
    }
  }

  // Run every Friday at 4 PM
  @Cron('0 16 * * 5')
  async handleWeeklyDigest() {
    this.logger.log('Starting weekly organization compliance digest...');
    try {
      const orgs = await this.prisma.organization.findMany();
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

      for (const org of orgs) {
        const openTasks = await this.prisma.remediationTask.findMany({
          where: {
            assessment: { orgId: org.id },
            status: { notIn: ['completed', 'dismissed'] },
          },
        });

        const pendingAssessments = await this.prisma.impactAssessment.findMany({
          where: {
            orgId: org.id,
            status: 'needs_review',
          },
          include: {
            regulation: true,
          },
        });

        const recentLogs = await this.prisma.auditLog.findMany({
          where: {
            orgId: org.id,
            createdAt: { gte: sevenDaysAgo },
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        });

        const users = await this.prisma.user.findMany({
          where: {
            orgId: org.id,
          },
          include: {
            notificationPreference: true,
          },
        });

        const recipients = users.filter((u) => {
          if (!u.notificationPreference) return true;
          return u.notificationPreference.emailDigest;
        });

        if (recipients.length === 0) continue;

        const digestSubject = `[Regdar] Weekly Compliance Digest: ${org.name}`;
        const digestHtml = `
          <h2>Weekly Compliance Digest for ${org.name}</h2>
          <p>Here is your weekly summary of compliance tasks, assessments, and activity.</p>
          
          <h3>Open Remediation Tasks (${openTasks.length})</h3>
          ${
            openTasks.length > 0
              ? `<ul>${openTasks.map((t) => `<li><strong>${t.title}</strong> (Urgency: ${t.urgency}, Status: ${t.status})</li>`).join('')}</ul>`
              : '<p>No open tasks. Well done!</p>'
          }
          
          <h3>Assessments Pending Approval (${pendingAssessments.length})</h3>
          ${
            pendingAssessments.length > 0
              ? `<ul>${pendingAssessments.map((a) => `<li><strong>${a.regulation.title}</strong> (Urgency: ${a.urgency})</li>`).join('')}</ul>`
              : '<p>No assessments pending review.</p>'
          }
          
          <h3>Recent Compliance Activity Logs</h3>
          ${
            recentLogs.length > 0
              ? `<ul>${recentLogs.map((l) => `<li>${l.createdAt.toLocaleDateString()}: ${l.action} (${l.entityType})</li>`).join('')}</ul>`
              : '<p>No recent activity logs.</p>'
          }
          
          <p>Log in to the Regdar Portal to manage your organization's compliance standing.</p>
        `;

        for (const user of recipients) {
          await this.emailService.sendEmail(
            user.email,
            digestSubject,
            digestHtml,
          );
        }
      }
    } catch (err) {
      this.logger.error(`Weekly digest failed: ${err.message}`);
    }
  }
}
