import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  PositionGroup,
  PreferredFoot,
  ProfileVisibility,
  SkillLevel,
} from '@prisma/client';

export class UpdateProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLatitude()
  latitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLongitude()
  longitude?: number;

  @ApiPropertyOptional({ enum: ProfileVisibility })
  @IsOptional()
  @IsEnum(ProfileVisibility)
  visibility?: ProfileVisibility;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  coverUrl?: string;
}

export class UpdateFootballProfileDto {
  @ApiProperty({ enum: PositionGroup })
  @IsEnum(PositionGroup)
  primaryPositionGroup: PositionGroup;

  @ApiPropertyOptional({ enum: PositionGroup, isArray: true })
  @IsOptional()
  @IsArray()
  @IsEnum(PositionGroup, { each: true })
  @ArrayMaxSize(4)
  secondaryPositionGroups?: PositionGroup[];

  @ApiPropertyOptional({ enum: SkillLevel })
  @IsOptional()
  @IsEnum(SkillLevel)
  selfDeclaredLevel?: SkillLevel;

  @ApiPropertyOptional({ enum: PreferredFoot })
  @IsOptional()
  @IsEnum(PreferredFoot)
  preferredFoot?: PreferredFoot;

  @ApiPropertyOptional({ isArray: true, example: ['5v5', '7v7'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  preferredFormats?: string[];

  @ApiPropertyOptional({ isArray: true, description: '0 = Sunday … 6 = Saturday' })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  preferredDays?: number[];

  @ApiPropertyOptional({ description: 'e.g. [{"start":"18:00","end":"21:00"}]' })
  @IsOptional()
  preferredTimeRanges?: { start: string; end: string }[];

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  positionFlexibility?: boolean;
}
