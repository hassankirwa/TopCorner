import { Module } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { DashboardService } from './dashboard.service';
import { StaffService } from './staff.service';
import { VenueDashboardController } from './venue-dashboard.controller';

@Module({
  controllers: [VenueDashboardController],
  providers: [DashboardService, AnalyticsService, StaffService],
  exports: [StaffService],
})
export class VenueDashboardModule {}
