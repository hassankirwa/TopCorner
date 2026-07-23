import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  CreateCompetitionDto,
  ListCompetitionsDto,
  RegisterTeamDto,
  UpdateCompetitionDto,
} from './dto/competition.dto';
import { CompetitionsService } from './competitions.service';
import { FixturesService } from './fixtures.service';
import { StandingsService } from './standings.service';

@ApiTags('competitions')
@ApiBearerAuth()
@Controller('competitions')
export class CompetitionsController {
  constructor(
    private readonly competitions: CompetitionsService,
    private readonly fixtures: FixturesService,
    private readonly standings: StandingsService,
  ) {}

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateCompetitionDto) {
    return this.competitions.create(user.id, dto);
  }

  @Public()
  @Get()
  list(@Query() dto: ListCompetitionsDto) {
    return this.competitions.list(dto);
  }

  @Public()
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.competitions.getById(id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCompetitionDto,
  ) {
    return this.competitions.update(user.id, id, dto);
  }

  @Post(':id/publish')
  @HttpCode(HttpStatus.OK)
  publish(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.competitions.publish(user.id, id);
  }

  @Post(':id/register')
  @HttpCode(HttpStatus.OK)
  register(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RegisterTeamDto,
  ) {
    return this.competitions.register(user.id, id, dto);
  }

  @Post(':id/teams/:teamId/approve')
  @HttpCode(HttpStatus.OK)
  approveTeam(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('teamId', ParseUUIDPipe) teamId: string,
  ) {
    return this.competitions.decideRegistration(user.id, id, teamId, true);
  }

  @Post(':id/teams/:teamId/reject')
  @HttpCode(HttpStatus.OK)
  rejectTeam(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('teamId', ParseUUIDPipe) teamId: string,
  ) {
    return this.competitions.decideRegistration(user.id, id, teamId, false);
  }

  @Post(':id/generate-fixtures')
  @HttpCode(HttpStatus.OK)
  generateFixtures(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.fixtures.generate(user.id, id);
  }

  @Public()
  @Get(':id/standings')
  getStandings(@Param('id', ParseUUIDPipe) id: string) {
    return this.standings.standings(id);
  }

  @Public()
  @Get(':id/bracket')
  getBracket(@Param('id', ParseUUIDPipe) id: string) {
    return this.standings.bracket(id);
  }
}
