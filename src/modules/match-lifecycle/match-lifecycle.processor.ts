import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Job, Queue } from 'bullmq';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OutboxService } from '../../infra/outbox/outbox.service';
import { JOBS, QUEUES } from '../../infra/bullmq/queues';
import { MatchLifecycleService } from './match-lifecycle.service';
import { MvpService } from './mvp.service';
import { RatingsService } from './ratings.service';
import { ReliabilityService } from './reliability.service';

@Injectable()
@Processor(QUEUES.LIFECYCLE)
export class MatchLifecycleProcessor extends WorkerHost {
  private readonly logger = new Logger(MatchLifecycleProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly lifecycle: MatchLifecycleService,
    private readonly reliability: ReliabilityService,
    private readonly ratings: RatingsService,
    private readonly mvp: MvpService,
    @InjectQueue(QUEUES.LIFECYCLE) private readonly queue: Queue,
  ) {
    super();
  }

  /** Schedule the CHECKIN_OPEN notification when a match is published. */
  @OnEvent('MatchPublished')
  async onMatchPublished(event: { payload: { matchId: string } }): Promise<void> {
    const match = await this.prisma.match.findUnique({
      where: { id: event.payload.matchId },
      select: { id: true, checkinOpenAt: true },
    });
    if (!match?.checkinOpenAt) {
      return;
    }
    const delay = match.checkinOpenAt.getTime() - Date.now();
    if (delay > 0) {
      await this.queue.add(
        JOBS.CHECKIN_OPEN,
        { matchId: match.id },
        { delay, jobId: `checkin-open-${match.id}`, removeOnComplete: true },
      );
    }
  }

  /** Score locked → tally MVP and apply verified-rating updates. */
  @OnEvent('ScoreConfirmed')
  async onScoreConfirmed(event: { payload: { matchId: string } }): Promise<void> {
    const { matchId } = event.payload;
    await this.mvp.tally(matchId);
    await this.ratings.applyRatingUpdates(matchId);
  }

  async process(job: Job): Promise<void> {
    switch (job.name) {
      case JOBS.LOCK_SCORE:
        return this.lifecycle.lockScore((job.data as { matchId: string }).matchId);
      case JOBS.RECALC_RELIABILITY:
        return this.reliability.recalculate((job.data as { playerId: string }).playerId);
      case JOBS.CHECKIN_OPEN:
        return this.announceCheckinOpen((job.data as { matchId: string }).matchId);
    }
  }

  private async announceCheckinOpen(matchId: string): Promise<void> {
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!match || match.status === 'CANCELLED') {
      return;
    }
    await this.outbox.writeNow({
      eventType: 'CheckInWindowOpen',
      aggregateType: 'Match',
      aggregateId: matchId,
      payload: { matchId, startAt: match.startAt.toISOString() },
    });
  }
}
