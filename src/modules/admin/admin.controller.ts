import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsEnum } from 'class-validator';
import { Role, UserStatus, VenueStatus } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { AdminService } from './admin.service';

class SetRolesDto {
  @ApiProperty({ enum: Role, isArray: true })
  @IsArray()
  @ArrayNotEmpty()
  @IsEnum(Role, { each: true })
  roles: Role[];
}

@ApiTags('admin')
@ApiBearerAuth()
@Roles(Role.PLATFORM_ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('stats')
  stats() {
    return this.admin.stats();
  }

  @Get('venues')
  venues() {
    return this.admin.listVenues();
  }

  @Post('venues/:id/approve')
  @HttpCode(HttpStatus.OK)
  approveVenue(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.setVenueStatus(id, VenueStatus.ACTIVE);
  }

  @Post('venues/:id/suspend')
  @HttpCode(HttpStatus.OK)
  suspendVenue(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.setVenueStatus(id, VenueStatus.SUSPENDED);
  }

  @Get('users')
  users() {
    return this.admin.listUsers();
  }

  @Post('users/:id/suspend')
  @HttpCode(HttpStatus.OK)
  suspendUser(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.setUserStatus(id, UserStatus.SUSPENDED);
  }

  @Post('users/:id/activate')
  @HttpCode(HttpStatus.OK)
  activateUser(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.setUserStatus(id, UserStatus.ACTIVE);
  }

  @Post('users/:id/roles')
  @HttpCode(HttpStatus.OK)
  setRoles(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SetRolesDto) {
    return this.admin.setRoles(id, dto.roles);
  }
}
