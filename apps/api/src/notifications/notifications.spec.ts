import { Test, TestingModule } from '@nestjs/testing';
import { NotificationsController } from './notifications.controller';
import {
  NotificationsService,
  UpdatePreferencesDto,
} from './notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthGuard } from '../auth/auth.guard';
import { NotFoundException } from '@nestjs/common';

describe('Notifications Module', () => {
  let controller: NotificationsController;
  let service: NotificationsService;

  const mockPrisma = {
    notificationPreference: {
      findUnique: jest.fn(),
      create: jest.fn(),
      upsert: jest.fn(),
    },
    notification: {
      create: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  };

  const mockAuthGuard = { canActivate: jest.fn(() => true) };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [NotificationsController],
      providers: [
        NotificationsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue(mockAuthGuard)
      .compile();

    controller = module.get<NotificationsController>(NotificationsController);
    service = module.get<NotificationsService>(NotificationsService);
  });

  afterEach(() => jest.clearAllMocks());

  describe('NotificationsService', () => {
    describe('getPreferences', () => {
      it('should return existing preferences', async () => {
        const pref = { userId: 'u1', emailDigest: true, emailImmediate: true };
        mockPrisma.notificationPreference.findUnique.mockResolvedValue(pref);

        const result = await service.getPreferences('u1');
        expect(result).toEqual(pref);
        expect(mockPrisma.notificationPreference.create).not.toHaveBeenCalled();
      });

      it('should create preferences if none exist', async () => {
        const pref = { userId: 'u1', emailDigest: true, emailImmediate: true };
        mockPrisma.notificationPreference.findUnique.mockResolvedValue(null);
        mockPrisma.notificationPreference.create.mockResolvedValue(pref);

        const result = await service.getPreferences('u1');
        expect(result).toEqual(pref);
        expect(mockPrisma.notificationPreference.create).toHaveBeenCalledWith({
          data: { userId: 'u1', emailDigest: true, emailImmediate: true },
        });
      });
    });

    describe('updatePreferences', () => {
      it('should upsert preferences', async () => {
        const updated = {
          userId: 'u1',
          emailDigest: false,
          emailImmediate: true,
        };
        mockPrisma.notificationPreference.upsert.mockResolvedValue(updated);
        const dto: UpdatePreferencesDto = { emailDigest: false };

        const result = await service.updatePreferences('u1', dto);
        expect(result).toEqual(updated);
        expect(mockPrisma.notificationPreference.upsert).toHaveBeenCalled();
      });
    });

    describe('createNotification', () => {
      it('should create a notification record', async () => {
        const notification = { id: 'n1', title: 'Test', body: 'Body' };
        mockPrisma.notification.create.mockResolvedValue(notification);

        const result = await service.createNotification({
          orgId: 'org-1',
          userId: 'u1',
          type: 'TASK_ASSIGNED',
          title: 'Test',
          body: 'Body',
          metadata: { taskId: 't1' },
        });

        expect(result).toEqual(notification);
        expect(mockPrisma.notification.create).toHaveBeenCalledWith({
          data: {
            orgId: 'org-1',
            userId: 'u1',
            type: 'TASK_ASSIGNED',
            title: 'Test',
            body: 'Body',
            metadata: { taskId: 't1' },
          },
        });
      });

      it('should default metadata to empty object if not provided', async () => {
        const notification = { id: 'n1' };
        mockPrisma.notification.create.mockResolvedValue(notification);

        await service.createNotification({
          orgId: 'org-1',
          userId: 'u1',
          type: 'TASK_ASSIGNED',
          title: 'Test',
          body: 'Body',
        });

        expect(mockPrisma.notification.create).toHaveBeenCalledWith({
          data: expect.objectContaining({ metadata: {} }),
        });
      });
    });

    describe('getNotifications', () => {
      it('should return paginated notifications with no filter', async () => {
        const items = [{ id: 'n1' }, { id: 'n2' }];
        mockPrisma.notification.findMany.mockResolvedValue(items);
        mockPrisma.notification.count.mockResolvedValue(2);

        const result = await service.getNotifications({
          userId: 'u1',
          orgId: 'org-1',
          page: 1,
          limit: 10,
        });

        expect(result.items).toEqual(items);
        expect(result.meta.total).toBe(2);
        expect(result.meta.totalPages).toBe(1);
      });

      it('should filter by isRead=false', async () => {
        mockPrisma.notification.findMany.mockResolvedValue([]);
        mockPrisma.notification.count.mockResolvedValue(0);

        await service.getNotifications({
          userId: 'u1',
          orgId: 'org-1',
          page: 1,
          limit: 10,
          isRead: false,
        });

        expect(mockPrisma.notification.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({ readAt: null }),
          }),
        );
      });

      it('should filter by isRead=true', async () => {
        mockPrisma.notification.findMany.mockResolvedValue([]);
        mockPrisma.notification.count.mockResolvedValue(0);

        await service.getNotifications({
          userId: 'u1',
          orgId: 'org-1',
          page: 1,
          limit: 10,
          isRead: true,
        });

        expect(mockPrisma.notification.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({ readAt: { not: null } }),
          }),
        );
      });
    });

    describe('getUnreadCount', () => {
      it('should return unread notification count', async () => {
        mockPrisma.notification.count.mockResolvedValue(5);

        const result = await service.getUnreadCount('u1', 'org-1');
        expect(result).toEqual({ count: 5 });
        expect(mockPrisma.notification.count).toHaveBeenCalledWith({
          where: { userId: 'u1', orgId: 'org-1', readAt: null },
        });
      });
    });

    describe('markRead', () => {
      it('should throw NotFoundException if notification not found', async () => {
        mockPrisma.notification.findFirst.mockResolvedValue(null);

        await expect(service.markRead('n1', 'u1', 'org-1')).rejects.toThrow(
          NotFoundException,
        );
      });

      it('should mark notification as read if found', async () => {
        const notification = { id: 'n1' };
        const updated = { id: 'n1', readAt: new Date() };
        mockPrisma.notification.findFirst.mockResolvedValue(notification);
        mockPrisma.notification.update.mockResolvedValue(updated);

        const result = await service.markRead('n1', 'u1', 'org-1');
        expect(result).toEqual(updated);
        expect(mockPrisma.notification.update).toHaveBeenCalledWith({
          where: { id: 'n1' },
          data: { readAt: expect.any(Date) },
        });
      });
    });

    describe('markAllRead', () => {
      it('should mark all unread notifications as read', async () => {
        mockPrisma.notification.updateMany.mockResolvedValue({ count: 3 });

        const result = await service.markAllRead('u1', 'org-1');
        expect(result).toEqual({ success: true });
        expect(mockPrisma.notification.updateMany).toHaveBeenCalledWith({
          where: { userId: 'u1', orgId: 'org-1', readAt: null },
          data: { readAt: expect.any(Date) },
        });
      });
    });
  });

  describe('NotificationsController', () => {
    const req = { userId: 'u1', orgId: 'org-1' };

    it('should call getPreferences', async () => {
      const pref = { emailDigest: true };
      jest.spyOn(service, 'getPreferences').mockResolvedValue(pref as any);
      const result = await controller.getPreferences(req);
      expect(result).toEqual(pref);
      expect(service.getPreferences).toHaveBeenCalledWith('u1');
    });

    it('should call updatePreferences', async () => {
      const updated = { emailDigest: false };
      jest
        .spyOn(service, 'updatePreferences')
        .mockResolvedValue(updated as any);
      const dto: UpdatePreferencesDto = { emailDigest: false };
      const result = await controller.updatePreferences(req, dto);
      expect(result).toEqual(updated);
    });

    it('should list notifications with default pagination', async () => {
      const data = { items: [], meta: { totalPages: 1 } };
      jest.spyOn(service, 'getNotifications').mockResolvedValue(data as any);
      const result = await controller.getNotifications(req);
      expect(service.getNotifications).toHaveBeenCalledWith({
        userId: 'u1',
        orgId: 'org-1',
        page: 1,
        limit: 20,
        isRead: undefined,
      });
      expect(result).toEqual(data);
    });

    it('should parse isRead=true filter in controller', async () => {
      jest.spyOn(service, 'getNotifications').mockResolvedValue({} as any);
      await controller.getNotifications(req, '1', '10', 'true');
      expect(service.getNotifications).toHaveBeenCalledWith(
        expect.objectContaining({ isRead: true }),
      );
    });

    it('should parse isRead=false filter in controller', async () => {
      jest.spyOn(service, 'getNotifications').mockResolvedValue({} as any);
      await controller.getNotifications(req, '1', '10', 'false');
      expect(service.getNotifications).toHaveBeenCalledWith(
        expect.objectContaining({ isRead: false }),
      );
    });

    it('should get unread count', async () => {
      jest.spyOn(service, 'getUnreadCount').mockResolvedValue({ count: 7 });
      const result = await controller.getUnreadCount(req);
      expect(result).toEqual({ count: 7 });
      expect(service.getUnreadCount).toHaveBeenCalledWith('u1', 'org-1');
    });

    it('should mark all as read', async () => {
      jest.spyOn(service, 'markAllRead').mockResolvedValue({ success: true });
      const result = await controller.markAllRead(req);
      expect(result).toEqual({ success: true });
    });

    it('should mark single notification as read', async () => {
      const updated = { id: 'n1', readAt: new Date() };
      jest.spyOn(service, 'markRead').mockResolvedValue(updated as any);
      const result = await controller.markRead(req, 'n1');
      expect(result).toEqual(updated);
      expect(service.markRead).toHaveBeenCalledWith('n1', 'u1', 'org-1');
    });
  });
});
