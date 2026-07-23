import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { CheckinService } from './checkin.service';
import { MatchLifecycleController } from './match-lifecycle.controller';
import { MatchLifecycleProcessor } from './match-lifecycle.processor';
import { MatchLifecycleService } from './match-lifecycle.service';
import { MvpService } from './mvp.service';
import { RatingsService } from './ratings.service';
import { ReliabilityService } from './reliability.service';
import { QUEUES } from '../../infra/bullmq/queues';
import { VenueDashboardModule } from '../venue-dashboard/venue-dashboard.module';

@Module({
  imports: [BullModule.registerQueue({ name: QUEUES.LIFECYCLE }), VenueDashboardModule],
  controllers: [MatchLifecycleController],
  providers: [
    CheckinService,
    MatchLifecycleService,
    MatchLifecycleProcessor,
    MvpService,
    RatingsService,
    ReliabilityService,
  ],
  exports: [MatchLifecycleService, ReliabilityService],
})
export class MatchLifecycleModule {}
