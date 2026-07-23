import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { JOBS, QUEUES } from '../bullmq/queues';

const BATCH_SIZE = 50;
const MAX_ATTEMPTS = 10;

@Injectable()
@Processor(QUEUES.OUTBOX)
export class OutboxProcessor extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(OutboxProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly emitter: EventEmitter2,
    @InjectQueue(QUEUES.OUTBOX) private readonly queue: Queue,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(JOBS.RELAY_OUTBOX, { every: 5000 });
  }

  async process(): Promise<void> {
    const events = await this.prisma.outboxEvent.findMany({
      where: { publishedAt: null, attempts: { lt: MAX_ATTEMPTS } },
      orderBy: { createdAt: 'asc' },
      take: BATCH_SIZE,
    });

    for (const event of events) {
      try {
        this.emitter.emit(event.eventType, {
          id: event.id,
          eventType: event.eventType,
          aggregateType: event.aggregateType,
          aggregateId: event.aggregateId,
          payload: event.payload,
          createdAt: event.createdAt,
        });
        // updateMany (not update) so a row that was already published by a
        // concurrent relay, or removed underneath us, is a no-op rather than a
        // P2025. The publishedAt guard keeps at-least-once delivery honest.
        await this.prisma.outboxEvent.updateMany({
          where: { id: event.id, publishedAt: null },
          data: { publishedAt: new Date() },
        });
      } catch (error) {
        this.logger.error(`Failed to relay outbox event ${event.id}`, error as Error);
        await this.prisma.outboxEvent.updateMany({
          where: { id: event.id },
          data: { attempts: { increment: 1 } },
        });
      }
    }
  }
}
