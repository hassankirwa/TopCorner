import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { TeamsModule } from '../teams/teams.module';
import { CompetitionsController } from './competitions.controller';
import { CompetitionsHandler } from './competitions.handler';
import { CompetitionsService } from './competitions.service';
import { FixturesService } from './fixtures.service';
import { StandingsService } from './standings.service';

@Module({
  imports: [NotificationsModule, TeamsModule],
  controllers: [CompetitionsController],
  providers: [CompetitionsService, FixturesService, StandingsService, CompetitionsHandler],
  exports: [CompetitionsService, FixturesService],
})
export class CompetitionsModule {}
