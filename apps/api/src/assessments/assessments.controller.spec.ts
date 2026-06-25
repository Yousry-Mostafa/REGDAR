import { Test, TestingModule } from '@nestjs/testing';
import {
  AssessmentsController,
  ReviewAssessmentDto,
} from './assessments.controller';
import { AssessmentsService } from './assessments.service';
import { AuthGuard } from '../auth/auth.guard';
import { ForbiddenException } from '@nestjs/common';

describe('AssessmentsController', () => {
  let controller: AssessmentsController;
  let service: AssessmentsService;

  const mockAssessmentsService = {
    listAssessments: jest.fn(),
    getAssessment: jest.fn(),
    approve: jest.fn(),
    reject: jest.fn(),
  };

  const mockAuthGuard = {
    canActivate: jest.fn(() => true),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AssessmentsController],
      providers: [
        {
          provide: AssessmentsService,
          useValue: mockAssessmentsService,
        },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue(mockAuthGuard)
      .compile();

    controller = module.get<AssessmentsController>(AssessmentsController);
    service = module.get<AssessmentsService>(AssessmentsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('list', () => {
    it('should call assessmentsService.listAssessments with parsed parameters', async () => {
      const mockReq = { orgId: 'org-123' };
      const mockResult = { data: [], total: 0 };
      mockAssessmentsService.listAssessments.mockResolvedValue(mockResult);

      const result = await controller.list(
        mockReq,
        '2',
        '10',
        'PENDING_REVIEW',
      );

      expect(service.listAssessments).toHaveBeenCalledWith({
        orgId: 'org-123',
        page: 2,
        limit: 10,
        status: 'PENDING_REVIEW',
      });
      expect(result).toEqual(mockResult);
    });

    it('should handle default and negative pagination parameters', async () => {
      const mockReq = { orgId: 'org-123' };
      mockAssessmentsService.listAssessments.mockResolvedValue({ data: [] });

      await controller.list(mockReq, '-5', '-10', undefined);

      expect(service.listAssessments).toHaveBeenCalledWith({
        orgId: 'org-123',
        page: 1,
        limit: 1,
        status: undefined,
      });
    });
  });

  describe('get', () => {
    it('should call assessmentsService.getAssessment with orgId and id', async () => {
      const mockReq = { orgId: 'org-123' };
      const mockResult = { id: 'assess-1' };
      mockAssessmentsService.getAssessment.mockResolvedValue(mockResult);

      const result = await controller.get(mockReq, 'assess-1');

      expect(service.getAssessment).toHaveBeenCalledWith('org-123', 'assess-1');
      expect(result).toEqual(mockResult);
    });
  });

  describe('approve', () => {
    const dto: ReviewAssessmentDto = { reviewNotes: 'Approved note' };
    const ipAddress = '127.0.0.1';

    it('should allow admin, compliance_officer, and reviewer to approve', async () => {
      const mockReq = {
        orgId: 'org-123',
        userId: 'user-1',
        user: { role: 'compliance_officer' },
      };
      mockAssessmentsService.approve.mockResolvedValue({ success: true });

      const result = await controller.approve(
        mockReq,
        'assess-1',
        dto,
        ipAddress,
      );

      expect(service.approve).toHaveBeenCalledWith({
        orgId: 'org-123',
        userId: 'user-1',
        id: 'assess-1',
        reviewNotes: 'Approved note',
        ipAddress,
      });
      expect(result).toEqual({ success: true });
    });

    it('should throw ForbiddenException if user role is not allowed to approve', async () => {
      const mockReq = {
        orgId: 'org-123',
        userId: 'user-1',
        user: { role: 'member' },
      };

      await expect(
        controller.approve(mockReq, 'assess-1', dto, ipAddress),
      ).rejects.toThrow(ForbiddenException);
      expect(service.approve).not.toHaveBeenCalled();
    });
  });

  describe('reject', () => {
    const dto: ReviewAssessmentDto = { reviewNotes: 'Rejected note' };
    const ipAddress = '127.0.0.1';

    it('should allow admin, compliance_officer, and reviewer to reject', async () => {
      const mockReq = {
        orgId: 'org-123',
        userId: 'user-1',
        user: { role: 'admin' },
      };
      mockAssessmentsService.reject.mockResolvedValue({ success: true });

      const result = await controller.reject(
        mockReq,
        'assess-1',
        dto,
        ipAddress,
      );

      expect(service.reject).toHaveBeenCalledWith({
        orgId: 'org-123',
        userId: 'user-1',
        id: 'assess-1',
        reviewNotes: 'Rejected note',
        ipAddress,
      });
      expect(result).toEqual({ success: true });
    });

    it('should throw ForbiddenException if user role is not allowed to reject', async () => {
      const mockReq = {
        orgId: 'org-123',
        userId: 'user-1',
        user: { role: 'member' },
      };

      await expect(
        controller.reject(mockReq, 'assess-1', dto, ipAddress),
      ).rejects.toThrow(ForbiddenException);
      expect(service.reject).not.toHaveBeenCalled();
    });
  });
});
