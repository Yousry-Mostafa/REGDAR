import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async createComment(params: {
    taskId: string;
    orgId: string;
    userId: string;
    body: string;
    ipAddress?: string;
  }) {
    // Verify task exists and belongs to the user's organization
    const task = await this.prisma.remediationTask.findFirst({
      where: {
        id: params.taskId,
        assessment: {
          orgId: params.orgId,
        },
      },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    const comment = await this.prisma.taskComment.create({
      data: {
        taskId: params.taskId,
        orgId: params.orgId,
        authorId: params.userId,
        body: params.body,
      },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    await this.auditService.log({
      orgId: params.orgId,
      userId: params.userId,
      action: 'TASK_COMMENTED',
      entityType: 'TaskComment',
      entityId: comment.id,
      metadata: { taskId: params.taskId, body: params.body.slice(0, 100) },
      ipAddress: params.ipAddress,
    });

    return comment;
  }

  async listComments(taskId: string, orgId: string) {
    // Verify task exists and belongs to organization
    const task = await this.prisma.remediationTask.findFirst({
      where: {
        id: taskId,
        assessment: {
          orgId,
        },
      },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    return this.prisma.taskComment.findMany({
      where: {
        taskId,
        orgId,
      },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: {
        createdAt: 'asc', // chronological
      },
    });
  }

  async editComment(params: {
    commentId: string;
    orgId: string;
    userId: string;
    body: string;
    ipAddress?: string;
  }) {
    const comment = await this.prisma.taskComment.findUnique({
      where: { id: params.commentId },
    });

    if (!comment || comment.orgId !== params.orgId) {
      throw new NotFoundException('Comment not found');
    }

    if (comment.authorId !== params.userId) {
      throw new ForbiddenException('You can only edit your own comments');
    }

    const updated = await this.prisma.taskComment.update({
      where: { id: params.commentId },
      data: { body: params.body },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    await this.auditService.log({
      orgId: params.orgId,
      userId: params.userId,
      action: 'COMMENT_EDITED',
      entityType: 'TaskComment',
      entityId: comment.id,
      metadata: { taskId: comment.taskId, body: params.body.slice(0, 100) },
      ipAddress: params.ipAddress,
    });

    return updated;
  }

  async deleteComment(params: {
    commentId: string;
    orgId: string;
    userId: string;
    ipAddress?: string;
  }) {
    const comment = await this.prisma.taskComment.findUnique({
      where: { id: params.commentId },
    });

    if (!comment || comment.orgId !== params.orgId) {
      throw new NotFoundException('Comment not found');
    }

    if (comment.authorId !== params.userId) {
      throw new ForbiddenException('You can only delete your own comments');
    }

    await this.prisma.taskComment.delete({
      where: { id: params.commentId },
    });

    await this.auditService.log({
      orgId: params.orgId,
      userId: params.userId,
      action: 'COMMENT_DELETED',
      entityType: 'TaskComment',
      entityId: comment.id,
      metadata: { taskId: comment.taskId },
      ipAddress: params.ipAddress,
    });

    return { success: true };
  }
}
