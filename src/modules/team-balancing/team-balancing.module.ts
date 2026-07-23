import { Module } from '@nestjs/common';
import { TeamBalancingController } from './team-balancing.controller';
import { TeamBalancingService } from './team-balancing.service';

@Module({
  controllers: [TeamBalancingController],
  providers: [TeamBalancingService],
  exports: [TeamBalancingService],
})
export class TeamBalancingModule {}
