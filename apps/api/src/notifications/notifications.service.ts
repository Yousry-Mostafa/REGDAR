import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { IsBoolean, IsOptional } from 'class-validator';

export class UpdatePreferencesDto {
  @IsBoolean()
  @IsOptional()
  emailDigest?: boolean;

  @IsBoolean()
  @IsOptional()
  emailImmediate?: boolean;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async getPreferences(userId: string) {
    let preference = await this.prisma.notificationPreference.findUnique({
      where: { userId },
    });

    if (!preference) {
      preference = await this.prisma.notificationPreference.create({
        data: {
          userId,
          emailDigest: true,
          emailImmediate: true,
        },
      });
    }

    return preference;
  }

  async updatePreferences(userId: string, dto: UpdatePreferencesDto) {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      update: {
        emailDigest:
          dto.emailDigest !== undefined ? dto.emailDigest : undefined,
        emailImmediate:
          dto.emailImmediate !== undefined ? dto.emailImmediate : undefined,
      },
      create: {
        userId,
        emailDigest: dto.emailDigest ?? true,
        emailImmediate: dto.emailImmediate ?? true,
      },
    });
  }

  async createNotification(params: {
    orgId: string;
    userId: string;
    type: string;
    title: string;
    body: string;
    metadata?: any;
  }) {
    return this.prisma.notification.create({
      data: {
        orgId: params.orgId,
        userId: params.userId,
        type: params.type,
        title: params.title,
        body: params.body,
        metadata: params.metadata || {},
      },
    });
  }

  async getNotifications(params: {
    userId: string;
    orgId: string;
    page: number;
    limit: number;
    isRead?: boolean;
  }) {
    const skip = (params.page - 1) * params.limit;

    const where: any = {
      userId: params.userId,
      orgId: params.orgId,
    };

    if (params.isRead !== undefined) {
      where.readAt = params.isRead ? { not: null } : null;
    }

    const [items, total] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: params.limit,
      }),
      this.prisma.notification.count({ where }),
    ]);

    return {
      items,
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.ceil(total / params.limit),
      },
    };
  }

  async getUnreadCount(userId: string, orgId: string) {
    const count = await this.prisma.notification.count({
      where: {
        userId,
        orgId,
        readAt: null,
      },
    });
    return { count };
  }

  async markRead(notificationId: string, userId: string, orgId: string) {
    const notification = await this.prisma.notification.findFirst({
      where: {
        id: notificationId,
        userId,
        orgId,
      },
    });

    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    });
  }

  async markAllRead(userId: string, orgId: string) {
    await this.prisma.notification.updateMany({
      where: {
        userId,
        orgId,
        readAt: null,
      },
      data: { readAt: new Date() },
    });

    return { success: true };
  }
}
