import { Test, TestingModule } from '@nestjs/testing';
import { TasksService, CreateTaskDto, UpdateTaskDto } from './tasks.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotFoundException } from '@nestjs/common';

describe('TasksService', () => {
  let service: TasksService;

  const mockFindMany = jest.fn();
  const mockFindFirst = jest.fn();
  const mockCreate = jest.fn();
  const mockUpdate = jest.fn();
  const mockDelete = jest.fn();

  const mockAssessmentFindFirst = jest.fn();

  const mockPrisma = {
    remediationTask: {
      findMany: mockFindMany,
      findFirst: mockFindFirst,
      create: mockCreate,
      update: mockUpdate,
      delete: mockDelete,
    },
    impactAssessment: {
      findFirst: mockAssessmentFindFirst,
    },
  };

  const mockAuditLog = jest.fn();
  const mockAudit = {
    log: mockAuditLog,
  };

  const mockCreateNotification = jest.fn();
  const mockNotifications = {
    createNotification: mockCreateNotification,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TasksService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAudit },
        { provide: NotificationsService, useValue: mockNotifications },
      ],
    }).compile();

    service = module.get<TasksService>(TasksService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('listTasks', () => {
    it('should list and group tasks by status', async () => {
      const mockTasks = [
        { id: '1', status: 'pending' },
        { id: '2', status: 'in_progress' },
        { id: '3', status: 'completed' },
        { id: '4', status: 'dismissed' },
      ];
      mockFindMany.mockResolvedValue(mockTasks);

      const result = await service.listTasks('org-1');

      expect(result).toEqual({
        pending: [{ id: '1', status: 'pending' }],
        in_progress: [{ id: '2', status: 'in_progress' }],
        completed: [{ id: '3', status: 'completed' }],
        dismissed: [{ id: '4', status: 'dismissed' }],
      });
      expect(mockFindMany).toHaveBeenCalled();
    });
  });

  describe('getTask', () => {
    it('should return a task if it exists', async () => {
      const mockTask = { id: 'task-1', title: 'Test Task' };
      mockFindFirst.mockResolvedValue(mockTask);

      const result = await service.getTask('task-1', 'org-1');

      expect(result).toBe(mockTask);
    });

    it('should throw NotFoundException if task does not exist', async () => {
      mockFindFirst.mockResolvedValue(null);

      await expect(service.getTask('task-1', 'org-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('createTask', () => {
    it('should throw NotFoundException if impact assessment does not exist', async () => {
      mockAssessmentFindFirst.mockResolvedValue(null);
      const dto: CreateTaskDto = {
        assessmentId: 'assess-1',
        title: 'Title',
        description: 'Desc',
      };

      await expect(service.createTask(dto, 'org-1', 'user-1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should create task, log to audit log and notify assignee', async () => {
      const mockAssessment = { id: 'assess-1' };
      const mockTask = {
        id: 'task-1',
        assessmentId: 'assess-1',
        title: 'Title',
        description: 'Desc',
        assignedToId: 'user-2',
        status: 'pending',
        urgency: 'medium',
        dueDate: null,
      };

      mockAssessmentFindFirst.mockResolvedValue(mockAssessment);
      mockCreate.mockResolvedValue(mockTask);

      const dto: CreateTaskDto = {
        assessmentId: 'assess-1',
        title: 'Title',
        description: 'Desc',
        assignedToId: 'user-2',
      };

      const result = await service.createTask(
        dto,
        'org-1',
        'user-1',
        '127.0.0.1',
      );

      expect(result).toBe(mockTask);
      expect(mockAuditLog).toHaveBeenNthCalledWith(1, {
        orgId: 'org-1',
        userId: 'user-1',
        action: 'TASK_CREATED',
        entityType: 'RemediationTask',
        entityId: 'task-1',
        metadata: { title: 'Title', urgency: 'medium' },
        ipAddress: '127.0.0.1',
      });
      expect(mockAuditLog).toHaveBeenNthCalledWith(2, {
        orgId: 'org-1',
        userId: 'user-1',
        action: 'TASK_ASSIGNED',
        entityType: 'RemediationTask',
        entityId: 'task-1',
        metadata: { assigneeId: 'user-2' },
        ipAddress: '127.0.0.1',
      });
      expect(mockCreateNotification).toHaveBeenCalledWith({
        orgId: 'org-1',
        userId: 'user-2',
        type: 'TASK_ASSIGNED',
        title: 'Task Assigned: Title',
        body: 'A new remediation task has been assigned to you: Desc',
        metadata: { taskId: 'task-1' },
      });
    });
  });

  describe('updateTask', () => {
    it('should update task details, trigger status changes and assignment audits', async () => {
      const existingTask = {
        id: 'task-1',
        status: 'pending',
        assignedToId: null,
      };
      const updatedTask = {
        id: 'task-1',
        status: 'completed',
        assignedToId: 'user-3',
        title: 'Updated Title',
      };

      mockFindFirst.mockResolvedValue(existingTask);
      mockUpdate.mockResolvedValue(updatedTask);

      const dto: UpdateTaskDto = {
        title: 'Updated Title',
        status: 'completed',
        assignedToId: 'user-3',
      };

      const result = await service.updateTask(
        'task-1',
        dto,
        'org-1',
        'user-1',
        '127.0.0.1',
      );

      expect(result).toBe(updatedTask);
      expect(mockAuditLog).toHaveBeenCalledWith({
        orgId: 'org-1',
        userId: 'user-1',
        action: 'TASK_COMPLETED',
        entityType: 'RemediationTask',
        entityId: 'task-1',
        metadata: { title: 'Updated Title' },
        ipAddress: '127.0.0.1',
      });
      expect(mockAuditLog).toHaveBeenCalledWith({
        orgId: 'org-1',
        userId: 'user-1',
        action: 'TASK_ASSIGNED',
        entityType: 'RemediationTask',
        entityId: 'task-1',
        metadata: { assigneeId: 'user-3' },
        ipAddress: '127.0.0.1',
      });
      expect(mockCreateNotification).toHaveBeenCalledWith({
        orgId: 'org-1',
        userId: 'user-3',
        type: 'TASK_COMPLETED',
        title: 'Task Completed: Updated Title',
        body: 'The remediation task "Updated Title" has been marked as completed.',
        metadata: { taskId: 'task-1' },
      });
    });

    it('should handle reassigning a task and reopening a task', async () => {
      const existingTask = {
        id: 'task-1',
        status: 'completed',
        assignedToId: 'user-2',
      };
      const updatedTask = {
        id: 'task-1',
        status: 'in_progress',
        assignedToId: 'user-3',
        title: 'Updated Title',
      };

      mockFindFirst.mockResolvedValue(existingTask);
      mockUpdate.mockResolvedValue(updatedTask);

      const dto: UpdateTaskDto = {
        status: 'in_progress',
        assignedToId: 'user-3',
      };

      const result = await service.updateTask(
        'task-1',
        dto,
        'org-1',
        'user-1',
        '127.0.0.1',
      );

      expect(result).toBe(updatedTask);
      expect(mockAuditLog).toHaveBeenCalledWith({
        orgId: 'org-1',
        userId: 'user-1',
        action: 'TASK_REOPENED',
        entityType: 'RemediationTask',
        entityId: 'task-1',
        metadata: {
          title: 'Updated Title',
          previousStatus: 'completed',
          newStatus: 'in_progress',
        },
        ipAddress: '127.0.0.1',
      });
      expect(mockAuditLog).toHaveBeenCalledWith({
        orgId: 'org-1',
        userId: 'user-1',
        action: 'TASK_REASSIGNED',
        entityType: 'RemediationTask',
        entityId: 'task-1',
        metadata: {
          previousAssigneeId: 'user-2',
          newAssigneeId: 'user-3',
        },
        ipAddress: '127.0.0.1',
      });
    });
  });

  describe('deleteTask', () => {
    it('should delete task and log to audit', async () => {
      const mockTask = { id: 'task-1', title: 'Task to delete' };
      mockFindFirst.mockResolvedValue(mockTask);
      mockDelete.mockResolvedValue(mockTask);

      const result = await service.deleteTask(
        'task-1',
        'org-1',
        'user-1',
        '127.0.0.1',
      );

      expect(result).toEqual({ success: true });
      expect(mockDelete).toHaveBeenCalledWith({ where: { id: 'task-1' } });
      expect(mockAuditLog).toHaveBeenCalledWith({
        orgId: 'org-1',
        userId: 'user-1',
        action: 'TASK_DELETED',
        entityType: 'RemediationTask',
        entityId: 'task-1',
        metadata: { title: 'Task to delete' },
        ipAddress: '127.0.0.1',
      });
    });
  });
});
