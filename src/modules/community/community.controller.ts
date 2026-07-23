import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsUUID } from 'class-validator';
import { FollowEntityType } from '@prisma/client';
import { Throttle } from '@nestjs/throttler';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { FriendshipsService } from './friendships.service';
import { FollowsService } from './follows.service';
import { FeedService } from './feed.service';

class FriendRequestDto {
  @ApiProperty()
  @IsUUID()
  addresseeId: string;
}

class FollowDto {
  @ApiProperty({ enum: FollowEntityType })
  @IsEnum(FollowEntityType)
  entityType: FollowEntityType;

  @ApiProperty()
  @IsUUID()
  entityId: string;
}

@ApiTags('community')
@ApiBearerAuth()
@Controller()
export class CommunityController {
  constructor(
    private readonly friendships: FriendshipsService,
    private readonly follows: FollowsService,
    private readonly feed: FeedService,
  ) {}

  // ── Friendships

  @Post('friends/requests')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  request(@CurrentUser() user: AuthenticatedUser, @Body() dto: FriendRequestDto) {
    return this.friendships.request(user.id, dto.addresseeId);
  }

  @Post('friends/requests/:id/accept')
  @HttpCode(HttpStatus.OK)
  accept(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.friendships.respond(user.id, id, true);
  }

  @Post('friends/requests/:id/decline')
  @HttpCode(HttpStatus.OK)
  decline(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.friendships.respond(user.id, id, false);
  }

  @Get('friends')
  friends(@CurrentUser() user: AuthenticatedUser) {
    return this.friendships.listFriends(user.id);
  }

  @Get('friends/requests')
  requests(@CurrentUser() user: AuthenticatedUser) {
    return this.friendships.listIncomingRequests(user.id);
  }

  @Delete('friends/:playerId')
  unfriend(
    @CurrentUser() user: AuthenticatedUser,
    @Param('playerId', ParseUUIDPipe) playerId: string,
  ) {
    return this.friendships.unfriend(user.id, playerId);
  }

  // ── Follows

  @Post('follows')
  follow(@CurrentUser() user: AuthenticatedUser, @Body() dto: FollowDto) {
    return this.follows.follow(user.id, dto.entityType, dto.entityId);
  }

  @Delete('follows/:entityType/:entityId')
  unfollow(
    @CurrentUser() user: AuthenticatedUser,
    @Param('entityType', new ParseEnumPipe(FollowEntityType)) entityType: FollowEntityType,
    @Param('entityId', ParseUUIDPipe) entityId: string,
  ) {
    return this.follows.unfollow(user.id, entityType, entityId);
  }

  @Get('follows')
  following(@CurrentUser() user: AuthenticatedUser) {
    return this.follows.list(user.id);
  }

  // ── Feed

  @Get('feed')
  getFeed(@CurrentUser() user: AuthenticatedUser, @Query('cursor') cursor?: string) {
    return this.feed.forUser(user.id, cursor);
  }
}
