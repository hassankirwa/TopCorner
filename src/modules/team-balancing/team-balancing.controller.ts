import { Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { TeamBalancingService } from './team-balancing.service';

@ApiTags('team-balancing')
@ApiBearerAuth()
@Controller('matches/:id')
export class TeamBalancingController {
  constructor(private readonly balancing: TeamBalancingService) {}

  @Get('team-balance')
  preview(@Param('id', ParseUUIDPipe) id: string) {
    return this.balancing.preview(id);
  }

  @Post('rebalance')
  @HttpCode(HttpStatus.OK)
  rebalance(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.balancing.rebalance(user.id, id);
  }
}
