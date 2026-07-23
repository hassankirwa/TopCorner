import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { CommunityController } from './community.controller';
import { FeedEventsHandler } from './feed-events.handler';
import { FeedService } from './feed.service';
import { FollowsService } from './follows.service';
import { FriendshipsService } from './friendships.service';

@Module({
  imports: [NotificationsModule],
  controllers: [CommunityController],
  providers: [FriendshipsService, FollowsService, FeedService, FeedEventsHandler],
  exports: [FriendshipsService, FollowsService, FeedService],
})
export class CommunityModule {}
