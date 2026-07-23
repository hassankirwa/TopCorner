import { Body, Controller, Get, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { UpdateFootballProfileDto, UpdateProfileDto } from './dto/profile.dto';
import { PlayerProfilesService } from './player-profiles.service';

@ApiTags('profiles')
@ApiBearerAuth()
@Controller()
export class PlayerProfilesController {
  constructor(private readonly service: PlayerProfilesService) {}

  @Patch('me/profile')
  updateProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateProfileDto) {
    return this.service.updateProfile(user.id, dto);
  }

  @Patch('me/football-profile')
  updateFootballProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateFootballProfileDto,
  ) {
    return this.service.updateFootballProfile(user.id, dto);
  }

  @Get('players/:id')
  getPlayer(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getPublicProfile(id);
  }

  @Get('players/:id/stats')
  getPlayerStats(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getStats(id);
  }
}
