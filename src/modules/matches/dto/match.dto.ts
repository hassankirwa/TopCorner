import { ApiProperty, ApiPropertyOptional, PartialType, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDate,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  MatchStatus,
  MatchType,
  MatchVisibility,
  PositionGroup,
  PositionMode,
  SkillMode,
  TeamAssignmentMode,
} from '@prisma/client';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class PositionRequirementDto {
  @ApiProperty({ enum: PositionGroup })
  @IsEnum(PositionGroup)
  positionGroup: PositionGroup;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(22)
  requiredCount: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  strict?: boolean;
}

export class CreateMatchDto {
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

  @ApiPropertyOptional({ enum: MatchType, default: MatchType.CASUAL })
  @IsOptional()
  @IsEnum(MatchType)
  matchType?: MatchType;

  @ApiProperty({ example: '7v7' })
  @IsString()
  @IsNotEmpty()
  format: string;

  @ApiPropertyOptional({ enum: MatchVisibility, default: MatchVisibility.PUBLIC })
  @IsOptional()
  @IsEnum(MatchVisibility)
  visibility?: MatchVisibility;

  @ApiPropertyOptional({ enum: SkillMode, default: SkillMode.OPEN })
  @IsOptional()
  @IsEnum(SkillMode)
  skillMode?: SkillMode;

  @ApiPropertyOptional({ description: 'Numeric rating floor (1.0–6.0+)' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(7)
  minRating?: number;

  @ApiPropertyOptional({ description: 'Numeric rating ceiling (1.0–6.0+)' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(7)
  maxRating?: number;

  @ApiPropertyOptional({ enum: PositionMode, default: PositionMode.PREFERRED })
  @IsOptional()
  @IsEnum(PositionMode)
  positionMode?: PositionMode;

  @ApiPropertyOptional({ enum: TeamAssignmentMode, default: TeamAssignmentMode.NONE })
  @IsOptional()
  @IsEnum(TeamAssignmentMode)
  teamAssignmentMode?: TeamAssignmentMode;

  @ApiProperty({ example: 14 })
  @IsInt()
  @Min(2)
  @Max(30)
  playerCapacity: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  substituteCapacity?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  minimumPlayers?: number;

  @ApiPropertyOptional({ default: 0, description: 'KES per player' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  pricePerPlayer?: number;

  @ApiPropertyOptional({
    default: false,
    description:
      'Split the linked booking cost equally among players; each share is paid to the venue owner. Requires bookingId.',
  })
  @IsOptional()
  @IsBoolean()
  splitPayment?: boolean;

  @ApiProperty()
  @Type(() => Date)
  @IsDate()
  startAt: Date;

  @ApiProperty()
  @Type(() => Date)
  @IsDate()
  endAt: Date;

  @ApiPropertyOptional({ description: 'Link to a confirmed booking' })
  @IsOptional()
  @IsUUID()
  bookingId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  venueId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  pitchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  joinDeadline?: Date;

  @ApiPropertyOptional({ type: [PositionRequirementDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PositionRequirementDto)
  @ArrayMaxSize(6)
  positionRequirements?: PositionRequirementDto[];
}

export class UpdateMatchDto extends PartialType(
  OmitType(CreateMatchDto, ['bookingId'] as const),
) {}

export class JoinMatchDto {
  @ApiPropertyOptional({
    enum: PositionGroup,
    description: 'The open slot the player chose; falls back to auto-allocation when omitted or full',
  })
  @IsOptional()
  @IsEnum(PositionGroup)
  positionGroup?: PositionGroup;
}

export class ListMatchesDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Filter to a specific venue' })
  @IsOptional()
  @IsUUID()
  venueId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ enum: MatchType })
  @IsOptional()
  @IsEnum(MatchType)
  matchType?: MatchType;

  @ApiPropertyOptional({ example: '7v7' })
  @IsOptional()
  @IsString()
  format?: string;

  @ApiPropertyOptional({ enum: SkillMode })
  @IsOptional()
  @IsEnum(SkillMode)
  skillMode?: SkillMode;

  @ApiPropertyOptional({ enum: MatchStatus })
  @IsOptional()
  @IsEnum(MatchStatus)
  status?: MatchStatus;

  @ApiPropertyOptional({ description: 'Matches starting on/after' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @ApiPropertyOptional({ description: 'Matches starting before' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;

  @ApiPropertyOptional({ description: 'Only matches with open slots' })
  @IsOptional()
  @Type(() => Boolean)
  joinable?: boolean;
}
