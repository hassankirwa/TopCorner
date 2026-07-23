import { Module } from '@nestjs/common';
import { CommunityModule } from '../community/community.module';
import { TeamsModule } from '../teams/teams.module';
import { RecommendationsController } from './recommendations.controller';
import { RecommendationsService } from './recommendations.service';

@Module({
  imports: [CommunityModule, TeamsModule],
  controllers: [RecommendationsController],
  providers: [RecommendationsService],
  exports: [RecommendationsService],
})
export class RecommendationsModule {}
