import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface DomainEvent {
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  payload: Prisma.InputJsonValue;
}

/**
 * Writes domain events in the same transaction as the domain change (outbox
 * pattern, spec §26). The relay processor picks them up and re-emits them
 * in-process via EventEmitter2.
 */
@Injectable()
export class OutboxService {
  constructor(private readonly prisma: PrismaService) {}

  async write(tx: Prisma.TransactionClient, event: DomainEvent): Promise<void> {
    await tx.outboxEvent.create({
      data: {
        eventType: event.eventType,
        aggregateType: event.aggregateType,
        aggregateId: event.aggregateId,
        payload: event.payload,
      },
    });
  }

  /** Convenience for writes outside an explicit transaction. */
  async writeNow(event: DomainEvent): Promise<void> {
    await this.write(this.prisma, event);
  }
}
