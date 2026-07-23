import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AvailabilityModule } from '../availability/availability.module';
import { PayoutsModule } from '../payouts/payouts.module';
import { BookingsController } from './bookings.controller';
import { BookingsProcessor } from './bookings.processor';
import { BookingsService } from './bookings.service';
import { QUEUES } from '../../infra/bullmq/queues';

@Module({
  imports: [
    AvailabilityModule,
    PayoutsModule,
    BullModule.registerQueue({ name: QUEUES.BOOKINGS }),
  ],
  controllers: [BookingsController],
  providers: [BookingsService, BookingsProcessor],
  exports: [BookingsService],
})
export class BookingsModule {}
