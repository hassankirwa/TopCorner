import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Job } from 'bullmq';
import { JOBS, QUEUES } from '../../infra/bullmq/queues';
import { NotificationsService } from './notifications.service';

@Injectable()
@Processor(QUEUES.NOTIFICATIONS)
export class NotificationsProcessor extends WorkerHost {
  constructor(private readonly notifications: NotificationsService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name === JOBS.DELIVER_NOTIFICATION) {
      await this.notifications.deliver((job.data as { notificationId: string }).notificationId);
    }
  }
}
