import { Test, TestingModule } from '@nestjs/testing';
import { ReportsController, TriggerReportDto } from './reports.controller';
import { ReportsService } from './reports.service';
import { AuthGuard } from '../auth/auth.guard';
import { NotFoundException } from '@nestjs/common';

describe('Reports Module', () => {
  let controller: ReportsController;

  const triggerReportSpy = jest.fn();
  const listReportsSpy = jest.fn();
  const getReportSpy = jest.fn();

  const mockReportsService = {
    triggerReport: triggerReportSpy,
    listReports: listReportsSpy,
    getReport: getReportSpy,
  };

  const mockAuthGuard = { canActivate: jest.fn(() => true) };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ReportsController],
      providers: [{ provide: ReportsService, useValue: mockReportsService }],
    })
      .overrideGuard(AuthGuard)
      .useValue(mockAuthGuard)
      .compile();

    controller = module.get<ReportsController>(ReportsController);
  });

  afterEach(() => jest.clearAllMocks());

  describe('triggerReport', () => {
    it('should call reportsService.triggerReport with correct params', async () => {
      const mockReport = {
        id: 'r1',
        status: 'pending',
        type: 'COMPLIANCE_SUMMARY',
      };
      triggerReportSpy.mockResolvedValue(mockReport);

      const req = { orgId: 'org-1', userId: 'u1' };
      const dto: TriggerReportDto = { type: 'COMPLIANCE_SUMMARY' };

      const result = await controller.triggerReport(req, dto);

      expect(result).toEqual(mockReport);
      expect(triggerReportSpy).toHaveBeenCalledWith(
        'org-1',
        'u1',
        'COMPLIANCE_SUMMARY',
      );
    });

    it('should trigger OPEN_TASKS report type', async () => {
      const mockReport = { id: 'r2', status: 'pending', type: 'OPEN_TASKS' };
      triggerReportSpy.mockResolvedValue(mockReport);

      const req = { orgId: 'org-1', userId: 'u1' };
      const dto: TriggerReportDto = { type: 'OPEN_TASKS' };

      const result = await controller.triggerReport(req, dto);
      expect(result).toEqual(mockReport);
    });
  });

  describe('listReports', () => {
    it('should return a list of reports for the organization', async () => {
      const reports = [
        { id: 'r1', status: 'completed', type: 'COMPLIANCE_SUMMARY' },
        { id: 'r2', status: 'pending', type: 'OPEN_TASKS' },
      ];
      listReportsSpy.mockResolvedValue(reports);

      const req = { orgId: 'org-1' };
      const result = await controller.listReports(req);

      expect(result).toEqual(reports);
      expect(listReportsSpy).toHaveBeenCalledWith('org-1');
    });

    it('should return an empty list when no reports exist', async () => {
      listReportsSpy.mockResolvedValue([]);
      const req = { orgId: 'org-1' };
      const result = await controller.listReports(req);
      expect(result).toEqual([]);
    });
  });

  describe('getReport', () => {
    it('should return a single report by id', async () => {
      const report = {
        id: 'r1',
        status: 'completed',
        type: 'COMPLIANCE_SUMMARY',
      };
      getReportSpy.mockResolvedValue(report);

      const req = { orgId: 'org-1' };
      const result = await controller.getReport(req, 'r1');

      expect(result).toEqual(report);
      expect(getReportSpy).toHaveBeenCalledWith('org-1', 'r1');
    });

    it('should propagate NotFoundException if report is not found', async () => {
      getReportSpy.mockRejectedValue(new NotFoundException('Report not found'));

      const req = { orgId: 'org-1' };
      await expect(controller.getReport(req, 'nonexistent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
