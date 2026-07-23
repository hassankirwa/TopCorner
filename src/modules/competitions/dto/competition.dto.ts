import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
  IsBoolean,
} from 'class-validator';
import { CompetitionStatus, CompetitionType } from '@prisma/client';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class CompetitionRulesDto {
  @ApiPropertyOptional({ default: 5 })
  @IsOptional()
  @IsInt()
  @Min(2)
  minSquadSize?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @IsInt()
  @Max(40)
  maxSquadSize?: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  requiredGoalkeeper?: boolean;

  @ApiPropertyOptional({ description: 'Max players rated Advanced (4.5) or above per squad' })
  @IsOptional()
  @IsInt()
  @Min(0)
  maxAdvancedPlayers?: number;

  @ApiPropertyOptional({ description: 'Registration fee in KES (payments wired in Phase 4)' })
  @IsOptional()
  @Min(0)
  entryFee?: number;
}

export class CreateCompetitionDto {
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

  @ApiProperty({ enum: CompetitionType })
  @IsEnum(CompetitionType)
  type: CompetitionType;

  @ApiPropertyOptional({ example: '7v7' })
  @IsOptional()
  @IsString()
  format?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  registrationOpenAt?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  registrationCloseAt?: Date;

  @ApiProperty()
  @Type(() => Date)
  @IsDate()
  startAt: Date;

  @ApiPropertyOptional({ default: 16 })
  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(64)
  maxTeams?: number;

  @ApiPropertyOptional({ type: CompetitionRulesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CompetitionRulesDto)
  rules?: CompetitionRulesDto;
}

export class UpdateCompetitionDto extends PartialType(CreateCompetitionDto) {}

export class ListCompetitionsDto extends PaginationDto {
  @ApiPropertyOptional({ enum: CompetitionType })
  @IsOptional()
  @IsEnum(CompetitionType)
  type?: CompetitionType;

  @ApiPropertyOptional({ enum: CompetitionStatus })
  @IsOptional()
  @IsEnum(CompetitionStatus)
  status?: CompetitionStatus;
}

export class RegisterTeamDto {
  @ApiProperty()
  @IsUUID()
  teamId: string;
}

export class AssignRefereeDto {
  @ApiProperty()
  @IsUUID()
  refereeId: string;
}
