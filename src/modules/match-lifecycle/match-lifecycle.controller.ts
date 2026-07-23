import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  CheckInDto,
  CompleteMatchDto,
  ConfirmAttendanceDto,
  ConfirmScoreDto,
  MvpVoteDto,
  RecordGoalDto,
  SubmitRatingsDto,
  SubmitScoreDto,
} from './dto/lifecycle.dto';
import { CheckinService } from './checkin.service';
import { MatchLifecycleService } from './match-lifecycle.service';
import { MvpService } from './mvp.service';
import { RatingsService } from './ratings.service';

@ApiTags('match-lifecycle')
@ApiBearerAuth()
@Controller('matches/:id')
export class MatchLifecycleController {
  constructor(
    private readonly checkin: CheckinService,
    private readonly lifecycle: MatchLifecycleService,
    private readonly ratings: RatingsService,
    private readonly mvp: MvpService,
  ) {}

  // ── Check-in (spec §13)

  @Get('qr')
  qr(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.checkin.issueQrToken(user.id, id);
  }

  @Post('check-in')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  checkIn(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CheckInDto,
  ) {
    return this.checkin.checkIn(user.id, id, dto);
  }

  @Post('participants/:playerId/check-in')
  @HttpCode(HttpStatus.OK)
  staffCheckIn(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('playerId', ParseUUIDPipe) playerId: string,
  ) {
    return this.checkin.staffCheckIn(user, id, playerId);
  }

  // ── Post-match workflow (spec §15)

  @Post('complete')
  @HttpCode(HttpStatus.OK)
  complete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteMatchDto,
  ) {
    return this.lifecycle.complete(user.id, id, dto);
  }

  @Post('score')
  @HttpCode(HttpStatus.OK)
  score(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitScoreDto,
  ) {
    return this.lifecycle.submitScore(user.id, id, dto);
  }

  @Post('confirm-score')
  @HttpCode(HttpStatus.OK)
  confirmScore(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConfirmScoreDto,
  ) {
    return this.lifecycle.confirmScore(user.id, id, dto);
  }

  @Post('attendance')
  @HttpCode(HttpStatus.OK)
  attendance(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConfirmAttendanceDto,
  ) {
    return this.lifecycle.confirmAttendance(user.id, id, dto);
  }

  // ── Goals (spec §15 step 5)

  @Post('goals')
  @HttpCode(HttpStatus.OK)
  recordGoal(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordGoalDto,
  ) {
    return this.lifecycle.recordGoal(user.id, id, dto);
  }

  @Public()
  @Get('goals')
  goals(@Param('id', ParseUUIDPipe) id: string) {
    return this.lifecycle.getGoals(id);
  }

  // ── Ratings (spec §16)

  @Post('ratings')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  rate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitRatingsDto,
  ) {
    return this.ratings.submit(user.id, id, dto);
  }

  // ── MVP (spec §18)

  @Post('mvp-vote')
  @HttpCode(HttpStatus.OK)
  mvpVote(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MvpVoteDto,
  ) {
    return this.mvp.vote(user.id, id, dto.nomineePlayerId);
  }

  @Public()
  @Get('mvp')
  mvpResults(@Param('id', ParseUUIDPipe) id: string) {
    return this.mvp.results(id);
  }
}
