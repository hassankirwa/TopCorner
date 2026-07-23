import { Injectable, Logger } from '@nestjs/common';
import { Notification } from '@prisma/client';
import { NotificationChannelSender } from './notification-channel.interface';

/** Development sender: writes deliveries to the app log. Real push/SMS/email providers replace this. */
@Injectable()
export class LogNotificationSender implements NotificationChannelSender {
  private readonly logger = new Logger('Notifications');

  async send(notification: Notification): Promise<void> {
    this.logger.log(
      `[${notification.channel}] to=${notification.userId} type=${notification.type} "${notification.title}"`,
    );
  }
}
