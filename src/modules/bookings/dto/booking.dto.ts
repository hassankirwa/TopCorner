import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsIn, IsOptional, IsString, IsUUID } from 'class-validator';

export class HoldBookingDto {
  @ApiProperty()
  @IsUUID()
  pitchId: string;

  @ApiProperty({ example: '2026-07-15T17:00:00.000Z' })
  @Type(() => Date)
  @IsDate()
  startAt: Date;

  @ApiProperty({ example: '2026-07-15T18:00:00.000Z' })
  @Type(() => Date)
  @IsDate()
  endAt: Date;
}

export class PayBookingDto {
  @ApiPropertyOptional({ enum: ['card', 'mobile_money'], default: 'card' })
  @IsOptional()
  @IsIn(['card', 'mobile_money'])
  channel?: 'card' | 'mobile_money';

  @ApiPropertyOptional({ description: 'Client idempotency key' })
  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}

export class CancelBookingDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}
