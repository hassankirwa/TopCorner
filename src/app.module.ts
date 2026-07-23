import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { validateEnv } from './config/env.validation';
import { PrismaModule } from './infra/prisma/prisma.module';
import { OutboxModule } from './infra/outbox/outbox.module';
import { QUEUES } from './infra/bullmq/queues';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter';
import { HealthController } from './health.controller';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { PlayerProfilesModule } from './modules/player-profiles/player-profiles.module';
import { VenuesModule } from './modules/venues/venues.module';
import { AvailabilityModule } from './modules/availability/availability.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { RecommendationsModule } from './modules/recommendations/recommendations.module';
import { MatchesModule } from './modules/matches/matches.module';
import { MatchLifecycleModule } from './modules/match-lifecycle/match-lifecycle.module';
import { TeamBalancingModule } from './modules/team-balancing/team-balancing.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AuditModule } from './modules/audit/audit.module';
import { CommunityModule } from './modules/community/community.module';
import { TeamsModule } from './modules/teams/teams.module';
import { CompetitionsModule } from './modules/competitions/competitions.module';
import { OfficialsModule } from './modules/officials/officials.module';
import { PayoutsModule } from './modules/payouts/payouts.module';
import { VenueDashboardModule } from './modules/venue-dashboard/venue-dashboard.module';
import { AdminModule } from './modules/admin/admin.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    EventEmitterModule.forRoot(),
    ThrottlerModule.forRoot([
      { ttl: 60_000, limit: 120, skipIf: () => process.env.NODE_ENV === 'test' },
    ]),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get<string>('REDIS_HOST'),
          port: config.get<number>('REDIS_PORT'),
        },
        // Isolate test queues from the dev server sharing the same Redis
        prefix: config.get<string>('NODE_ENV') === 'test' ? 'bull-test' : 'bull',
      }),
    }),
    BullModule.registerQueue({ name: QUEUES.OUTBOX }),
    PrismaModule,
    OutboxModule,
    AuditModule,
    AuthModule,
    UsersModule,
    PlayerProfilesModule,
    VenuesModule,
    AvailabilityModule,
    PaymentsModule,
    BookingsModule,
    // RecommendationsModule must come before MatchesModule so that
    // GET /matches/recommended is registered ahead of GET /matches/:id.
    RecommendationsModule,
    MatchesModule,
    MatchLifecycleModule,
    TeamBalancingModule,
    NotificationsModule,
    CommunityModule,
    TeamsModule,
    CompetitionsModule,
    OfficialsModule,
    PayoutsModule,
    VenueDashboardModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: PrismaExceptionFilter },
  ],
})
export class AppModule {}
