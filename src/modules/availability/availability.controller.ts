import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { AvailabilityService } from './availability.service';

@ApiTags('venues')
@Controller('venues')
export class AvailabilityController {
  constructor(private readonly availability: AvailabilityService) {}

  @Public()
  @Get(':id/availability')
  @ApiQuery({ name: 'date', example: '2026-07-15' })
  @ApiQuery({ name: 'pitchId', required: false })
  getAvailability(
    @Param('id', ParseUUIDPipe) venueId: string,
    @Query('date') date: string,
    @Query('pitchId') pitchId?: string,
  ) {
    return this.availability.getVenueAvailability(venueId, date, pitchId);
  }
}
