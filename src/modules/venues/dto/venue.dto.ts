import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDate,
  IsEnum,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PitchStatus, SurfaceType, VenueStatus } from '@prisma/client';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class ListVenuesDto extends PaginationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ description: 'Center latitude for radius search' })
  @IsOptional()
  @Type(() => Number)
  @IsLatitude()
  lat?: number;

  @ApiPropertyOptional({ description: 'Center longitude for radius search' })
  @IsOptional()
  @Type(() => Number)
  @IsLongitude()
  lng?: number;

  @ApiPropertyOptional({ description: 'Radius in km', default: 15 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.5)
  @Max(100)
  radiusKm?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  floodlights?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  showers?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  parkingAvailable?: boolean;

  @ApiPropertyOptional({ description: 'Search by name' })
  @IsOptional()
  @IsString()
  q?: string;
}

export class CreateVenueDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional({ example: 'https://myturf.co.ke' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;

  @ApiPropertyOptional({ example: 'https://instagram.com/myturf' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  instagram?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  city: string;

  @ApiProperty()
  @IsLatitude()
  latitude: number;

  @ApiProperty()
  @IsLongitude()
  longitude: number;

  @ApiPropertyOptional({ description: 'e.g. {"mon":{"open":"08:00","close":"22:00"}}' })
  @IsOptional()
  openingHours?: Record<string, { open: string; close: string }>;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() parkingAvailable?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() parkingNotes?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() securityAvailable?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() changingRooms?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() showers?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() toilets?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() cafe?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() wifi?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() floodlights?: boolean;
}

export class UpdateVenueDto extends PartialType(CreateVenueDto) {
  @ApiPropertyOptional({ enum: VenueStatus })
  @IsOptional()
  @IsEnum(VenueStatus)
  status?: VenueStatus;
}

export class CreatePitchDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  @ApiProperty({ enum: SurfaceType })
  @IsEnum(SurfaceType)
  surfaceType: SurfaceType;

  @ApiProperty({ isArray: true, example: ['5v5', '7v7'] })
  @IsArray()
  @IsString({ each: true })
  formatSupported: string[];

  @ApiProperty({ description: 'Maximum players' })
  @IsInt()
  @Min(2)
  capacity: number;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() indoor?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() floodlit?: boolean;

  @ApiProperty({ description: 'Price per slot in KES' })
  @IsNumber()
  @Min(0)
  basePrice: number;
}

export class UpdatePitchDto extends PartialType(CreatePitchDto) {
  @ApiPropertyOptional({ enum: PitchStatus })
  @IsOptional()
  @IsEnum(PitchStatus)
  status?: PitchStatus;

  @ApiPropertyOptional({ description: 'Enable occupancy-based dynamic pricing' })
  @IsOptional()
  @IsBoolean()
  dynamicPricingEnabled?: boolean;

  @ApiPropertyOptional({ minimum: 0, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  peakSurchargePercent?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  peakOccupancyThreshold?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 90 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(90)
  lastMinuteDiscountPercent?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 72 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(72)
  lastMinuteWindowHours?: number;
}

export class CreateAvailabilityRuleDto {
  @ApiProperty({ description: '0 = Sunday … 6 = Saturday' })
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek: number;

  @ApiProperty({ example: '08:00' })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  startTime: string;

  @ApiProperty({ example: '22:00' })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  endTime: string;

  @ApiProperty({ example: 60 })
  @IsInt()
  @Min(30)
  @Max(240)
  slotDurationMinutes: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  priceOverride?: number;
}

export class CreateBlackoutDto {
  @ApiProperty()
  @Type(() => Date)
  @IsDate()
  startAt: Date;

  @ApiProperty()
  @Type(() => Date)
  @IsDate()
  endAt: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}
