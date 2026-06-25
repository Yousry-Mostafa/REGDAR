import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsDateString,
} from 'class-validator';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../audit/audit.service';

export class CreateTaskDto {
  @IsString()
  @IsNotEmpty()
  assessmentId: string;

  @IsString()
  @IsOptional()
  assignedToId?: string;

  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  urgency?: string;

  @IsDateString()
  @IsOptional()
  dueDate?: string;
}

export class UpdateTaskDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  assignedToId?: string;

  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  urgency?: string;

  @IsDateString()
  @IsOptional()
  dueDate?: string;
}

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
    private readonly auditService: AuditService,
  ) {}

  async listTasks(orgId: string) {
    const tasks = await this.prisma.remediationTask.findMany({
      where: {
        assessment: {
          orgId,
        },
      },
      include: {
        assignedTo: true,
        assessment: {
          include: {
            regulation: true,
            document: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      pending: tasks.filter((t) => t.status === 'pending'),
      in_progress: tasks.filter((t) => t.status === 'in_progress'),
      completed: tasks.filter((t) => t.status === 'completed'),
      dismissed: tasks.filter((t) => t.status === 'dismissed'),
    };
  }

  async getTask(id: string, orgId: string) {
    const task = await this.prisma.remediationTask.findFirst({
      where: {
        id,
        assessment: {
          orgId,
        },
      },
      include: {
        assignedTo: true,
        assessment: {
          include: {
            regulation: true,
            document: true,
          },
        },
      },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    return task;
  }

  async createTask(
    dto: CreateTaskDto,
    orgId: string,
    userId?: string,
    ipAddress?: string,
  ) {
    const assessment = await this.prisma.impactAssessment.findFirst({
      where: { id: dto.assessmentId, orgId },
    });

    if (!assessment) {
      throw new NotFoundException('Impact assessment not found');
    }

    const task = await this.prisma.remediationTask.create({
      data: {
        assessmentId: dto.assessmentId,
        assignedToId: dto.assignedToId || null,
        title: dto.title,
        description: dto.description,
        status: dto.status || 'pending',
        urgency: dto.urgency || 'medium',
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
      },
    });

    // Write TASK_CREATED to AuditLog
    await this.auditService.log({
      orgId,
      userId,
      action: 'TASK_CREATED',
      entityType: 'RemediationTask',
      entityId: task.id,
      metadata: { title: task.title, urgency: task.urgency },
      ipAddress,
    });

    if (task.assignedToId) {
      // Write TASK_ASSIGNED to AuditLog
      await this.auditService.log({
        orgId,
        userId,
        action: 'TASK_ASSIGNED',
        entityType: 'RemediationTask',
        entityId: task.id,
        metadata: { assigneeId: task.assignedToId },
        ipAddress,
      });

      await this.notificationsService.createNotification({
        orgId,
        userId: task.assignedToId,
        type: 'TASK_ASSIGNED',
        title: `Task Assigned: ${task.title}`,
        body: `A new remediation task has been assigned to you: ${task.description}`,
        metadata: { taskId: task.id },
      });
    }

    return task;
  }

  async updateTask(
    id: string,
    dto: UpdateTaskDto,
    orgId: string,
    userId?: string,
    ipAddress?: string,
  ) {
    const task = await this.prisma.remediationTask.findFirst({
      where: {
        id,
        assessment: {
          orgId,
        },
      },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    const data: any = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.assignedToId !== undefined)
      data.assignedToId = dto.assignedToId || null;
    if (dto.status !== undefined) {
      data.status = dto.status;
      if (dto.status === 'completed' && task.status !== 'completed') {
        data.completedAt = new Date();
      } else if (dto.status !== 'completed') {
        data.completedAt = null;
      }
    }
    if (dto.urgency !== undefined) data.urgency = dto.urgency;
    if (dto.dueDate !== undefined)
      data.dueDate = dto.dueDate ? new Date(dto.dueDate) : null;

    const updated = await this.prisma.remediationTask.update({
      where: { id },
      data,
    });

    // Determine and log task lifecycle events to AuditLog
    if (dto.status !== undefined && dto.status !== task.status) {
      if (dto.status === 'completed') {
        await this.auditService.log({
          orgId,
          userId,
          action: 'TASK_COMPLETED',
          entityType: 'RemediationTask',
          entityId: id,
          metadata: { title: updated.title },
          ipAddress,
        });
      } else if (task.status === 'completed') {
        await this.auditService.log({
          orgId,
          userId,
          action: 'TASK_REOPENED',
          entityType: 'RemediationTask',
          entityId: id,
          metadata: {
            title: updated.title,
            previousStatus: task.status,
            newStatus: dto.status,
          },
          ipAddress,
        });
      }
    }

    if (
      dto.assignedToId !== undefined &&
      dto.assignedToId !== task.assignedToId
    ) {
      if (dto.assignedToId && !task.assignedToId) {
        await this.auditService.log({
          orgId,
          userId,
          action: 'TASK_ASSIGNED',
          entityType: 'RemediationTask',
          entityId: id,
          metadata: { assigneeId: dto.assignedToId },
          ipAddress,
        });
      } else if (dto.assignedToId && task.assignedToId) {
        await this.auditService.log({
          orgId,
          userId,
          action: 'TASK_REASSIGNED',
          entityType: 'RemediationTask',
          entityId: id,
          metadata: {
            previousAssigneeId: task.assignedToId,
            newAssigneeId: dto.assignedToId,
          },
          ipAddress,
        });
      }
    }

    // Log a general TASK_UPDATED if other fields modified
    if (
      dto.title !== undefined ||
      dto.description !== undefined ||
      dto.urgency !== undefined ||
      dto.dueDate !== undefined
    ) {
      await this.auditService.log({
        orgId,
        userId,
        action: 'TASK_UPDATED',
        entityType: 'RemediationTask',
        entityId: id,
        metadata: {
          titleChanged: dto.title !== undefined,
          descriptionChanged: dto.description !== undefined,
          urgencyChanged: dto.urgency !== undefined,
        },
        ipAddress,
      });
    }

    if (
      data.status === 'completed' &&
      task.status !== 'completed' &&
      updated.assignedToId
    ) {
      await this.notificationsService.createNotification({
        orgId,
        userId: updated.assignedToId,
        type: 'TASK_COMPLETED',
        title: `Task Completed: ${updated.title}`,
        body: `The remediation task "${updated.title}" has been marked as completed.`,
        metadata: { taskId: updated.id },
      });
    }

    if (
      dto.assignedToId !== undefined &&
      dto.assignedToId !== task.assignedToId &&
      dto.assignedToId
    ) {
      await this.notificationsService.createNotification({
        orgId,
        userId: dto.assignedToId,
        type: 'TASK_REASSIGNED',
        title: `Task Reassigned: ${updated.title}`,
        body: `The remediation task "${updated.title}" has been reassigned to you.`,
        metadata: { taskId: updated.id },
      });
    }

    return updated;
  }

  async deleteTask(
    id: string,
    orgId: string,
    userId?: string,
    ipAddress?: string,
  ) {
    const task = await this.prisma.remediationTask.findFirst({
      where: {
        id,
        assessment: {
          orgId,
        },
      },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    await this.prisma.remediationTask.delete({
      where: { id },
    });

    await this.auditService.log({
      orgId,
      userId,
      action: 'TASK_DELETED',
      entityType: 'RemediationTask',
      entityId: id,
      metadata: { title: task.title },
      ipAddress,
    });

    return { success: true };
  }
}
