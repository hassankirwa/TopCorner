import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { OfficialsController } from './officials.controller';
import { OfficialsService } from './officials.service';

@Module({
  imports: [NotificationsModule],
  controllers: [OfficialsController],
  providers: [OfficialsService],
  exports: [OfficialsService],
})
export class OfficialsModule {}
