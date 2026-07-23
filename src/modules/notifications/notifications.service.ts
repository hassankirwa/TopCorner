import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import {
  NotificationChannel,
  NotificationType,
  Prisma,
} from '@prisma/client';
import { Queue } from 'bullmq';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { JOBS, QUEUES } from '../../infra/bullmq/queues';
import { NOTIFICATION_SENDER, NotificationChannelSender } from './notification-channel.interface';

export interface NotifyParams {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  data?: Prisma.InputJsonValue;
  /** Suppresses duplicates: same user + dedupKey is sent once (spec §23). */
  dedupKey?: string;
  channels?: NotificationChannel[];
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(QUEUES.NOTIFICATIONS) private readonly queue: Queue,
    @Inject(NOTIFICATION_SENDER) private readonly sender: NotificationChannelSender,
  ) {}

  async notify(params: NotifyParams): Promise<void> {
    const channels = params.channels ?? [NotificationChannel.IN_APP, NotificationChannel.PUSH];
    for (const channel of channels) {
      // Respect per-user channel preferences (default: enabled)
      const pref = await this.prisma.notificationPreference.findUnique({
        where: { userId_type_channel: { userId: params.userId, type: params.type, channel } },
      });
      if (pref && !pref.enabled) {
        continue;
      }
      try {
        const notification = await this.prisma.notification.create({
          data: {
            userId: params.userId,
            type: params.type,
            channel,
            title: params.title,
            body: params.body,
            data: params.data,
            dedupKey: params.dedupKey ? `${params.dedupKey}:${channel}` : null,
          },
        });
        await this.queue.add(
          JOBS.DELIVER_NOTIFICATION,
          { notificationId: notification.id },
          { removeOnComplete: true, attempts: 3, backoff: { type: 'exponential', delay: 2000 } },
        );
      } catch (error) {
        if ((error as Prisma.PrismaClientKnownRequestError).code === 'P2002') {
          continue; // duplicate suppressed by (userId, dedupKey) unique index
        }
        throw error;
      }
    }
  }

  async deliver(notificationId: string): Promise<void> {
    const notification = await this.prisma.notification.findUnique({
      where: { id: notificationId },
    });
    if (!notification || notification.sentAt) {
      return;
    }
    await this.sender.send(notification);
    await this.prisma.notification.update({
      where: { id: notificationId },
      data: { sentAt: new Date() },
    });
  }

  list(userId: string, unreadOnly = false) {
    return this.prisma.notification.findMany({
      where: {
        userId,
        channel: NotificationChannel.IN_APP,
        ...(unreadOnly ? { readAt: null } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markRead(userId: string, notificationId: string) {
    await this.prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { readAt: new Date() },
    });
    return { read: true };
  }

  async setPreference(
    userId: string,
    type: NotificationType,
    channel: NotificationChannel,
    enabled: boolean,
  ) {
    return this.prisma.notificationPreference.upsert({
      where: { userId_type_channel: { userId, type, channel } },
      create: { userId, type, channel, enabled },
      update: { enabled },
    });
  }
}
