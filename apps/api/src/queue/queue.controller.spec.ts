import { Test, TestingModule } from '@nestjs/testing';
import { QueueController } from './queue.controller';
import { QueueService } from './queue.service';
import { AuthGuard } from '../auth/auth.guard';
import { ForbiddenException } from '@nestjs/common';

describe('QueueController', () => {
  let controller: QueueController;

  const mockGetDlqJobs = jest.fn();
  const mockReplayJob = jest.fn();

  const mockQueueService = {
    getDlqJobs: mockGetDlqJobs,
    replayJob: mockReplayJob,
  };

  const mockAuthGuard = {
    canActivate: jest.fn(() => true),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [QueueController],
      providers: [{ provide: QueueService, useValue: mockQueueService }],
    })
      .overrideGuard(AuthGuard)
      .useValue(mockAuthGuard)
      .compile();

    controller = module.get<QueueController>(QueueController);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('getDlq', () => {
    it('should throw ForbiddenException if user is not admin', async () => {
      const req = { user: { role: 'member' } };
      await expect(controller.getDlq(req)).rejects.toThrow(ForbiddenException);
    });

    it('should call getDlqJobs if user is admin', async () => {
      const req = { user: { role: 'admin' } };
      const expected = [{ id: 'job-1' }];
      mockGetDlqJobs.mockResolvedValue(expected);

      const result = await controller.getDlq(req);

      expect(result).toBe(expected);
      expect(mockGetDlqJobs).toHaveBeenCalled();
    });
  });

  describe('replay', () => {
    it('should throw ForbiddenException if user is not admin', async () => {
      const req = { user: { role: 'member' } };
      await expect(controller.replay(req, 'job-1')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should call replayJob if user is admin', async () => {
      const req = { user: { role: 'admin' } };
      const expected = { success: true };
      mockReplayJob.mockResolvedValue(expected);

      const result = await controller.replay(req, 'job-1');

      expect(result).toBe(expected);
      expect(mockReplayJob).toHaveBeenCalledWith('job-1');
    });
  });
});
