import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { AttendanceStatus, CheckInMethod } from '@prisma/client';

export class CheckInDto {
  @ApiProperty({ enum: [CheckInMethod.QR, CheckInMethod.GPS] })
  @IsIn([CheckInMethod.QR, CheckInMethod.GPS])
  method: 'QR' | 'GPS';

  @ApiPropertyOptional({ description: 'Signed token from the organizer QR' })
  @IsOptional()
  @IsString()
  qrToken?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLatitude()
  latitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLongitude()
  longitude?: number;
}

export class CompleteMatchDto {
  @ApiProperty({ enum: ['COMPLETED', 'WALKOVER', 'ABANDONED'] })
  @IsIn(['COMPLETED', 'WALKOVER', 'ABANDONED'])
  outcome: 'COMPLETED' | 'WALKOVER' | 'ABANDONED';
}

export class SubmitScoreDto {
  @ApiProperty({ minimum: 0, maximum: 99 })
  @IsInt()
  @Min(0)
  @Max(99)
  teamAScore: number;

  @ApiProperty({ minimum: 0, maximum: 99 })
  @IsInt()
  @Min(0)
  @Max(99)
  teamBScore: number;
}

export class ConfirmScoreDto {
  @ApiProperty({ description: 'true = confirm, false = dispute' })
  @IsBoolean()
  confirm: boolean;
}

export class AttendanceEntryDto {
  @ApiProperty()
  @IsUUID()
  playerId: string;

  @ApiProperty({ enum: AttendanceStatus })
  @IsEnum(AttendanceStatus)
  status: AttendanceStatus;
}

export class ConfirmAttendanceDto {
  @ApiProperty({ type: [AttendanceEntryDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => AttendanceEntryDto)
  entries: AttendanceEntryDto[];
}

export class RecordGoalDto {
  @ApiProperty()
  @IsUUID()
  playerId: string;

  @ApiProperty({ enum: ['A', 'B'] })
  @IsIn(['A', 'B'])
  team: 'A' | 'B';

  @ApiProperty({ minimum: 0, maximum: 20 })
  @IsInt()
  @Min(0)
  @Max(20)
  count: number;
}

export class RatingEntryDto {
  @ApiProperty()
  @IsUUID()
  ratedPlayerId: string;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  skillScore: number;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  teamworkScore: number;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  sportsmanshipScore: number;

  @ApiProperty()
  @IsBoolean()
  wouldPlayAgain: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;
}

export class SubmitRatingsDto {
  @ApiProperty({ type: [RatingEntryDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => RatingEntryDto)
  ratings: RatingEntryDto[];
}

export class MvpVoteDto {
  @ApiProperty()
  @IsUUID()
  nomineePlayerId: string;
}
