import { Module } from '@nestjs/common';
import { PlayerProfilesController } from './player-profiles.controller';
import { PlayerProfilesService } from './player-profiles.service';

@Module({
  controllers: [PlayerProfilesController],
  providers: [PlayerProfilesService],
  exports: [PlayerProfilesService],
})
export class PlayerProfilesModule {}
