import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsOptional, IsUUID } from 'class-validator';
import { BookingStatus } from '@prisma/client';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { VenueOwnerGuard } from '../venues/venue-owner.guard';
import { AnalyticsService } from './analytics.service';
import { DashboardService } from './dashboard.service';
import { StaffService } from './staff.service';

class ListVenueBookingsDto extends PaginationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;
}

class AddStaffDto {
  @ApiProperty()
  @IsUUID()
  userId: string;
}

@ApiTags('venue-dashboard')
@ApiBearerAuth()
@UseGuards(VenueOwnerGuard)
@Controller('venues/:venueId')
export class VenueDashboardController {
  constructor(
    private readonly dashboard: DashboardService,
    private readonly analytics: AnalyticsService,
    private readonly staff: StaffService,
  ) {}

  @Get('bookings')
  bookings(
    @Param('venueId', ParseUUIDPipe) venueId: string,
    @Query() dto: ListVenueBookingsDto,
    @Query('status', new ParseEnumPipe(BookingStatus, { optional: true }))
    status?: BookingStatus,
  ) {
    return this.dashboard.bookings(venueId, dto, { from: dto.from, to: dto.to, status });
  }

  @Get('dashboard')
  summary(@Param('venueId', ParseUUIDPipe) venueId: string) {
    return this.dashboard.summary(venueId);
  }

  @Get('analytics')
  getAnalytics(
    @Param('venueId', ParseUUIDPipe) venueId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const toDate = to ? new Date(to) : new Date();
    const fromDate = from ? new Date(from) : new Date(toDate.getTime() - 30 * 24 * 3_600_000);
    return this.analytics.analytics(venueId, fromDate, toDate);
  }

  @Get('staff')
  listStaff(@Param('venueId', ParseUUIDPipe) venueId: string) {
    return this.staff.list(venueId);
  }

  @Post('staff')
  addStaff(
    @CurrentUser() user: AuthenticatedUser,
    @Param('venueId', ParseUUIDPipe) venueId: string,
    @Body() dto: AddStaffDto,
  ) {
    return this.staff.add(user.id, venueId, dto.userId);
  }

  @Delete('staff/:userId')
  removeStaff(
    @CurrentUser() user: AuthenticatedUser,
    @Param('venueId', ParseUUIDPipe) venueId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.staff.remove(user.id, venueId, userId);
  }
}
