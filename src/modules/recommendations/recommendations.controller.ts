import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { RecommendationsService } from './recommendations.service';

@ApiTags('home')
@ApiBearerAuth()
@Controller()
export class RecommendationsController {
  constructor(private readonly recommendations: RecommendationsService) {}

  // NOTE: registered before matches/:id via module import order in AppModule
  @Get('matches/recommended')
  recommended(@CurrentUser() user: AuthenticatedUser) {
    return this.recommendations.recommend(user.id);
  }

  @Get('home')
  home(@CurrentUser() user: AuthenticatedUser) {
    return this.recommendations.home(user.id);
  }

  @Get('home/play-tonight')
  playTonight(@CurrentUser() user: AuthenticatedUser) {
    return this.recommendations.playTonight(user.id);
  }
}
