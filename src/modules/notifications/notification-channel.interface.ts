import { Notification } from '@prisma/client';

/** Delivery transport for one channel (push/SMS/email). Dev impl just logs. */
export interface NotificationChannelSender {
  send(notification: Notification): Promise<void>;
}

export const NOTIFICATION_SENDER = Symbol('NOTIFICATION_SENDER');
