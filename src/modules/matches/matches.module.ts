import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { MatchesController } from './matches.controller';
import { MatchesService } from './matches.service';
import { MatchesProcessor } from './matches.processor';
import { JoinService } from '../match-participants/join.service';
import { CommunityModule } from '../community/community.module';
import { TeamsModule } from '../teams/teams.module';
import { PayoutsModule } from '../payouts/payouts.module';
import { QUEUES } from '../../infra/bullmq/queues';

@Module({
  imports: [
    BullModule.registerQueue({ name: QUEUES.MATCHES }),
    CommunityModule,
    TeamsModule,
    PayoutsModule,
  ],
  controllers: [MatchesController],
  providers: [MatchesService, MatchesProcessor, JoinService],
  exports: [MatchesService, JoinService],
})
export class MatchesModule {}
