import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  CreateAvailabilityRuleDto,
  CreateBlackoutDto,
  CreatePitchDto,
  CreateVenueDto,
  ListVenuesDto,
  UpdatePitchDto,
  UpdateVenueDto,
} from './dto/venue.dto';
import { VenueOwnerGuard } from './venue-owner.guard';
import { VenuesService } from './venues.service';

@ApiTags('venues')
@Controller('venues')
export class VenuesController {
  constructor(private readonly venues: VenuesService) {}

  @Public()
  @Get()
  list(@Query() dto: ListVenuesDto) {
    return this.venues.list(dto);
  }

  @ApiBearerAuth()
  @Roles(Role.VENUE_OWNER)
  @Get('mine')
  listMine(@CurrentUser() user: AuthenticatedUser) {
    return this.venues.listMine(user.id);
  }

  @Public()
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.venues.getById(id);
  }

  @ApiBearerAuth()
  @Post(':id/favorite')
  favorite(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.venues.favorite(user.id, id);
  }

  @ApiBearerAuth()
  @Delete(':id/favorite')
  unfavorite(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.venues.unfavorite(user.id, id);
  }

  // ── Owner operations

  @ApiBearerAuth()
  @Roles(Role.VENUE_OWNER)
  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateVenueDto) {
    return this.venues.create(user.id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(VenueOwnerGuard)
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateVenueDto) {
    return this.venues.update(id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(VenueOwnerGuard)
  @Post(':venueId/pitches')
  createPitch(@Param('venueId', ParseUUIDPipe) venueId: string, @Body() dto: CreatePitchDto) {
    return this.venues.createPitch(venueId, dto);
  }

  @ApiBearerAuth()
  @UseGuards(VenueOwnerGuard)
  @Patch(':venueId/pitches/:pitchId')
  updatePitch(
    @Param('venueId', ParseUUIDPipe) venueId: string,
    @Param('pitchId', ParseUUIDPipe) pitchId: string,
    @Body() dto: UpdatePitchDto,
  ) {
    return this.venues.updatePitch(venueId, pitchId, dto);
  }

  @ApiBearerAuth()
  @UseGuards(VenueOwnerGuard)
  @Post(':venueId/pitches/:pitchId/availability-rules')
  addRule(
    @Param('venueId', ParseUUIDPipe) venueId: string,
    @Param('pitchId', ParseUUIDPipe) pitchId: string,
    @Body() dto: CreateAvailabilityRuleDto,
  ) {
    return this.venues.addAvailabilityRule(venueId, pitchId, dto);
  }

  @ApiBearerAuth()
  @UseGuards(VenueOwnerGuard)
  @Delete(':venueId/pitches/:pitchId/availability-rules/:ruleId')
  removeRule(
    @Param('venueId', ParseUUIDPipe) venueId: string,
    @Param('pitchId', ParseUUIDPipe) pitchId: string,
    @Param('ruleId', ParseUUIDPipe) ruleId: string,
  ) {
    return this.venues.removeAvailabilityRule(venueId, pitchId, ruleId);
  }

  @ApiBearerAuth()
  @UseGuards(VenueOwnerGuard)
  @Post(':venueId/pitches/:pitchId/blackouts')
  addBlackout(
    @Param('venueId', ParseUUIDPipe) venueId: string,
    @Param('pitchId', ParseUUIDPipe) pitchId: string,
    @Body() dto: CreateBlackoutDto,
  ) {
    return this.venues.addBlackout(venueId, pitchId, dto);
  }

  @ApiBearerAuth()
  @UseGuards(VenueOwnerGuard)
  @Delete(':venueId/pitches/:pitchId/blackouts/:blackoutId')
  removeBlackout(
    @Param('venueId', ParseUUIDPipe) venueId: string,
    @Param('pitchId', ParseUUIDPipe) pitchId: string,
    @Param('blackoutId', ParseUUIDPipe) blackoutId: string,
  ) {
    return this.venues.removeBlackout(venueId, pitchId, blackoutId);
  }
}
