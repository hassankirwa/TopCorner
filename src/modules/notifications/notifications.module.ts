import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { NotificationsProcessor } from './notifications.processor';
import { NotificationEventsHandler } from './notification-events.handler';
import { LogNotificationSender } from './log-notification.sender';
import { NOTIFICATION_SENDER } from './notification-channel.interface';
import { QUEUES } from '../../infra/bullmq/queues';

@Module({
  imports: [BullModule.registerQueue({ name: QUEUES.NOTIFICATIONS })],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    NotificationsProcessor,
    NotificationEventsHandler,
    { provide: NOTIFICATION_SENDER, useClass: LogNotificationSender },
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
