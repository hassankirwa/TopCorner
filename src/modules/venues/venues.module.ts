import { Module } from '@nestjs/common';
import { VenuesController } from './venues.controller';
import { VenuesService } from './venues.service';
import { VenueOwnerGuard } from './venue-owner.guard';

@Module({
  controllers: [VenuesController],
  providers: [VenuesService, VenueOwnerGuard],
  exports: [VenuesService],
})
export class VenuesModule {}
