import { Test, TestingModule } from '@nestjs/testing';
import { CommentsController, CommentDto } from './comments.controller';
import { CommentsService } from './comments.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthGuard } from '../auth/auth.guard';
import { NotFoundException, ForbiddenException } from '@nestjs/common';

describe('Comments Section', () => {
  let controller: CommentsController;

  const mockPrisma = {
    remediationTask: {
      findFirst: jest.fn(),
    },
    taskComment: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  const mockAudit = {
    log: jest.fn(),
  };

  const mockAuthGuard = {
    canActivate: jest.fn(() => true),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CommentsController],
      providers: [
        CommentsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAudit },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue(mockAuthGuard)
      .compile();

    controller = module.get<CommentsController>(CommentsController);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('CommentsController & Service Integration', () => {
    const req = { orgId: 'org-1', userId: 'user-1' };
    const ip = '127.0.0.1';

    describe('createComment', () => {
      const dto: CommentDto = { body: 'This is a test comment.' };

      it('should throw NotFoundException if remediation task does not exist', async () => {
        mockPrisma.remediationTask.findFirst.mockResolvedValue(null);

        await expect(
          controller.createComment(req, 'task-1', dto, ip),
        ).rejects.toThrow(NotFoundException);

        expect(mockPrisma.remediationTask.findFirst).toHaveBeenCalledWith({
          where: { id: 'task-1', assessment: { orgId: 'org-1' } },
        });
        expect(mockPrisma.taskComment.create).not.toHaveBeenCalled();
      });

      it('should create comment and audit log if task exists', async () => {
        const mockTask = { id: 'task-1' };
        const mockComment = {
          id: 'comment-1',
          taskId: 'task-1',
          orgId: 'org-1',
          authorId: 'user-1',
          body: dto.body,
          author: { id: 'user-1', name: 'User Name', email: 'user@test.com' },
        };

        mockPrisma.remediationTask.findFirst.mockResolvedValue(mockTask);
        mockPrisma.taskComment.create.mockResolvedValue(mockComment);

        const result = await controller.createComment(req, 'task-1', dto, ip);

        expect(result).toEqual(mockComment);
        expect(mockPrisma.taskComment.create).toHaveBeenCalledWith({
          data: {
            taskId: 'task-1',
            orgId: 'org-1',
            authorId: 'user-1',
            body: dto.body,
          },
          include: {
            author: {
              select: { id: true, name: true, email: true },
            },
          },
        });
        expect(mockAudit.log).toHaveBeenCalledWith({
          orgId: 'org-1',
          userId: 'user-1',
          action: 'TASK_COMMENTED',
          entityType: 'TaskComment',
          entityId: 'comment-1',
          metadata: { taskId: 'task-1', body: dto.body.slice(0, 100) },
          ipAddress: ip,
        });
      });
    });

    describe('listComments', () => {
      it('should throw NotFoundException if task does not exist', async () => {
        mockPrisma.remediationTask.findFirst.mockResolvedValue(null);

        await expect(controller.listComments(req, 'task-1')).rejects.toThrow(
          NotFoundException,
        );
      });

      it('should list comments for valid task in chronological order', async () => {
        const mockTask = { id: 'task-1' };
        const mockComments = [
          { id: 'c1', body: 'First' },
          { id: 'c2', body: 'Second' },
        ];

        mockPrisma.remediationTask.findFirst.mockResolvedValue(mockTask);
        mockPrisma.taskComment.findMany.mockResolvedValue(mockComments);

        const result = await controller.listComments(req, 'task-1');

        expect(result).toEqual(mockComments);
        expect(mockPrisma.taskComment.findMany).toHaveBeenCalledWith({
          where: { taskId: 'task-1', orgId: 'org-1' },
          include: {
            author: {
              select: { id: true, name: true, email: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        });
      });
    });

    describe('editComment', () => {
      const dto: CommentDto = { body: 'Updated comment.' };

      it('should throw NotFoundException if comment does not exist or org mismatch', async () => {
        mockPrisma.taskComment.findUnique.mockResolvedValue(null);

        await expect(
          controller.editComment(req, 'comment-1', dto, ip),
        ).rejects.toThrow(NotFoundException);
      });

      it('should throw ForbiddenException if user is not the author of the comment', async () => {
        const mockComment = {
          id: 'comment-1',
          orgId: 'org-1',
          authorId: 'other-user',
        };
        mockPrisma.taskComment.findUnique.mockResolvedValue(mockComment);

        await expect(
          controller.editComment(req, 'comment-1', dto, ip),
        ).rejects.toThrow(ForbiddenException);
      });

      it('should update comment and log edit if authorized', async () => {
        const mockComment = {
          id: 'comment-1',
          taskId: 'task-1',
          orgId: 'org-1',
          authorId: 'user-1',
          body: 'Old comment',
        };
        const mockUpdated = { ...mockComment, body: dto.body };

        mockPrisma.taskComment.findUnique.mockResolvedValue(mockComment);
        mockPrisma.taskComment.update.mockResolvedValue(mockUpdated);

        const result = await controller.editComment(req, 'comment-1', dto, ip);

        expect(result).toEqual(mockUpdated);
        expect(mockPrisma.taskComment.update).toHaveBeenCalledWith({
          where: { id: 'comment-1' },
          data: { body: dto.body },
          include: {
            author: {
              select: { id: true, name: true, email: true },
            },
          },
        });
        expect(mockAudit.log).toHaveBeenCalledWith({
          orgId: 'org-1',
          userId: 'user-1',
          action: 'COMMENT_EDITED',
          entityType: 'TaskComment',
          entityId: 'comment-1',
          metadata: { taskId: 'task-1', body: dto.body },
          ipAddress: ip,
        });
      });
    });

    describe('deleteComment', () => {
      it('should throw NotFoundException if comment does not exist', async () => {
        mockPrisma.taskComment.findUnique.mockResolvedValue(null);

        await expect(
          controller.deleteComment(req, 'comment-1', ip),
        ).rejects.toThrow(NotFoundException);
      });

      it('should throw ForbiddenException if user is not the author', async () => {
        const mockComment = {
          id: 'comment-1',
          orgId: 'org-1',
          authorId: 'other-user',
        };
        mockPrisma.taskComment.findUnique.mockResolvedValue(mockComment);

        await expect(
          controller.deleteComment(req, 'comment-1', ip),
        ).rejects.toThrow(ForbiddenException);
      });

      it('should delete comment and log if authorized', async () => {
        const mockComment = {
          id: 'comment-1',
          taskId: 'task-1',
          orgId: 'org-1',
          authorId: 'user-1',
        };

        mockPrisma.taskComment.findUnique.mockResolvedValue(mockComment);
        mockPrisma.taskComment.delete.mockResolvedValue(mockComment);

        const result = await controller.deleteComment(req, 'comment-1', ip);

        expect(result).toEqual({ success: true });
        expect(mockPrisma.taskComment.delete).toHaveBeenCalledWith({
          where: { id: 'comment-1' },
        });
        expect(mockAudit.log).toHaveBeenCalledWith({
          orgId: 'org-1',
          userId: 'user-1',
          action: 'COMMENT_DELETED',
          entityType: 'TaskComment',
          entityId: 'comment-1',
          metadata: { taskId: 'task-1' },
          ipAddress: ip,
        });
      });
    });
  });
});
