import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { OfficialEventType } from '@prisma/client';
import { Public } from '../../common/decorators/public.decorator';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { AssignRefereeDto } from '../competitions/dto/competition.dto';
import { OfficialsService } from './officials.service';

class RecordOfficialEventDto {
  @ApiProperty({ enum: OfficialEventType })
  @IsEnum(OfficialEventType)
  type: OfficialEventType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  playerId?: string;

  @ApiPropertyOptional({ description: 'Fixture team the event belongs to' })
  @IsOptional()
  @IsUUID()
  teamId?: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 130 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(130)
  minute?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

@ApiTags('officials')
@ApiBearerAuth()
@Controller('matches/:id')
export class OfficialsController {
  constructor(private readonly officials: OfficialsService) {}

  @Post('referee')
  @HttpCode(HttpStatus.OK)
  assignReferee(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignRefereeDto,
  ) {
    return this.officials.assignReferee(user.id, id, dto.refereeId);
  }

  @Post('official-events')
  recordEvent(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordOfficialEventDto,
  ) {
    return this.officials.recordEvent(user.id, id, dto);
  }

  @Public()
  @Get('official-events')
  listEvents(@Param('id', ParseUUIDPipe) id: string) {
    return this.officials.listEvents(id);
  }

  @Delete('official-events/:eventId')
  removeEvent(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
  ) {
    return this.officials.removeEvent(user.id, id, eventId);
  }
}
