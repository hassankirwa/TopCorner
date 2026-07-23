import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { JoinStatus, NotificationType } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { NotificationsService } from './notifications.service';

interface OutboxPayload<T> {
  eventType: string;
  aggregateId: string;
  payload: T;
}

/** Translates domain events relayed from the outbox into user notifications (spec §23). */
@Injectable()
export class NotificationEventsHandler {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly prisma: PrismaService,
  ) {}

  @OnEvent('BookingConfirmed')
  async onBookingConfirmed(event: OutboxPayload<{ bookingId: string; userId: string }>) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: event.payload.bookingId },
      include: { venue: { select: { name: true } }, pitch: { select: { name: true } } },
    });
    if (!booking) return;
    await this.notifications.notify({
      userId: booking.userId,
      type: NotificationType.BOOKING_CONFIRMED,
      title: 'Booking confirmed',
      body: `${booking.venue.name} — ${booking.pitch.name}, ${booking.startAt.toISOString()} (${booking.bookingReference})`,
      data: { bookingId: booking.id },
      dedupKey: `booking-confirmed:${booking.id}`,
    });
  }

  @OnEvent('PaymentSucceeded')
  async onPaymentSucceeded(
    event: OutboxPayload<{ intentId: string; userId: string; amount: string }>,
  ) {
    await this.notifications.notify({
      userId: event.payload.userId,
      type: NotificationType.PAYMENT_SUCCESS,
      title: 'Payment received',
      body: `Your payment of KES ${event.payload.amount} was successful.`,
      data: { intentId: event.payload.intentId },
      dedupKey: `payment-success:${event.payload.intentId}`,
    });
  }

  @OnEvent('PlayerJoinedMatch')
  async onPlayerJoined(
    event: OutboxPayload<{ matchId: string; playerId: string; organizerId: string }>,
  ) {
    const [match, profile] = await Promise.all([
      this.prisma.match.findUnique({ where: { id: event.payload.matchId } }),
      this.prisma.playerProfile.findUnique({ where: { userId: event.payload.playerId } }),
    ]);
    if (!match) return;
    await this.notifications.notify({
      userId: event.payload.organizerId,
      type: NotificationType.MATCH_UPDATED,
      title: 'New player joined',
      body: `${profile?.displayName ?? 'A player'} joined ${match.name}`,
      data: { matchId: match.id, playerId: event.payload.playerId },
      dedupKey: `joined:${match.id}:${event.payload.playerId}`,
    });
  }

  @OnEvent('PlayerJoinRequested')
  async onJoinRequested(
    event: OutboxPayload<{ matchId: string; playerId: string; organizerId: string }>,
  ) {
    const match = await this.prisma.match.findUnique({ where: { id: event.payload.matchId } });
    if (!match) return;
    await this.notifications.notify({
      userId: event.payload.organizerId,
      type: NotificationType.MATCH_UPDATED,
      title: 'Join request pending',
      body: `A player is waiting for your approval to join ${match.name}`,
      data: { matchId: match.id, playerId: event.payload.playerId },
      dedupKey: `join-request:${match.id}:${event.payload.playerId}`,
    });
  }

  @OnEvent('PlayerWaitlistPromoted')
  async onWaitlistPromoted(event: OutboxPayload<{ matchId: string; playerId: string }>) {
    const match = await this.prisma.match.findUnique({ where: { id: event.payload.matchId } });
    if (!match) return;
    await this.notifications.notify({
      userId: event.payload.playerId,
      type: NotificationType.WAITLIST_PROMOTED,
      title: "You're in!",
      body: `A spot opened up in ${match.name} and you've been promoted from the waitlist.`,
      data: { matchId: match.id },
      dedupKey: `promoted:${match.id}:${event.payload.playerId}`,
    });
  }

  @OnEvent('MatchCancelled')
  async onMatchCancelled(event: OutboxPayload<{ matchId: string }>) {
    const match = await this.prisma.match.findUnique({ where: { id: event.payload.matchId } });
    if (!match) return;
    const participants = await this.prisma.matchParticipant.findMany({
      where: { matchId: match.id, cancellationReason: { in: ['ORGANIZER_CANCELLED', 'FUNDING_FAILED'] } },
      select: { playerId: true },
    });
    for (const p of participants) {
      await this.notifications.notify({
        userId: p.playerId,
        type: NotificationType.MATCH_UPDATED,
        title: 'Match cancelled',
        body: `${match.name} on ${match.startAt.toDateString()} was cancelled by the organizer.`,
        data: { matchId: match.id },
        dedupKey: `cancelled:${match.id}`,
      });
    }
  }

  @OnEvent('CheckInWindowOpen')
  async onCheckinOpen(event: OutboxPayload<{ matchId: string }>) {
    const match = await this.prisma.match.findUnique({ where: { id: event.payload.matchId } });
    if (!match) return;
    const participants = await this.prisma.matchParticipant.findMany({
      where: { matchId: match.id, joinStatus: JoinStatus.APPROVED },
      select: { playerId: true },
    });
    for (const p of participants) {
      await this.notifications.notify({
        userId: p.playerId,
        type: NotificationType.CHECKIN_OPEN,
        title: 'Check-in is open',
        body: `Check in for ${match.name} — kickoff at ${match.startAt.toISOString()}.`,
        data: { matchId: match.id },
        dedupKey: `checkin-open:${match.id}`,
      });
    }
  }

  @OnEvent('ScoreSubmitted')
  async onScoreSubmitted(
    event: OutboxPayload<{ matchId: string; teamAScore: number; teamBScore: number }>,
  ) {
    const match = await this.prisma.match.findUnique({ where: { id: event.payload.matchId } });
    if (!match) return;
    const attended = await this.prisma.matchParticipant.findMany({
      where: { matchId: match.id, attendanceStatus: { in: ['PRESENT', 'LATE'] } },
      select: { playerId: true },
    });
    for (const p of attended) {
      await this.notifications.notify({
        userId: p.playerId,
        type: NotificationType.SCORE_CONFIRMATION,
        title: 'Confirm the final score',
        body: `${match.name} ended ${event.payload.teamAScore}–${event.payload.teamBScore}. Confirm or dispute the result.`,
        data: { matchId: match.id },
        dedupKey: `score-confirm:${match.id}`,
      });
    }
  }

  @OnEvent('MatchCompleted')
  async onMatchCompleted(event: OutboxPayload<{ matchId: string }>) {
    const match = await this.prisma.match.findUnique({ where: { id: event.payload.matchId } });
    if (!match) return;
    const attended = await this.prisma.matchParticipant.findMany({
      where: { matchId: match.id, attendanceStatus: { in: ['PRESENT', 'LATE'] } },
      select: { playerId: true },
    });
    for (const p of attended) {
      await this.notifications.notify({
        userId: p.playerId,
        type: NotificationType.RATING_REQUEST,
        title: 'How was the match?',
        body: `Rate your teammates from ${match.name} and vote for the MVP.`,
        data: { matchId: match.id },
        dedupKey: `rating-request:${match.id}`,
      });
    }
  }

  @OnEvent('TeamsBalanced')
  async onTeamsBalanced(
    event: OutboxPayload<{ matchId: string; teamA: string[]; teamB: string[] }>,
  ) {
    const match = await this.prisma.match.findUnique({ where: { id: event.payload.matchId } });
    if (!match) return;
    const assignments: [string, string][] = [
      ...event.payload.teamA.map((id) => [id, 'A'] as [string, string]),
      ...event.payload.teamB.map((id) => [id, 'B'] as [string, string]),
    ];
    for (const [playerId, team] of assignments) {
      await this.notifications.notify({
        userId: playerId,
        type: NotificationType.TEAM_ASSIGNED,
        title: `You're on Team ${team}`,
        body: `Teams are set for ${match.name}.`,
        data: { matchId: match.id, team },
        dedupKey: `team-assigned:${match.id}:${team}`,
      });
    }
  }

  @OnEvent('AchievementUnlocked')
  async onAchievement(
    event: OutboxPayload<{ playerId: string; achievement: string; matchId: string; shared: boolean }>,
  ) {
    await this.notifications.notify({
      userId: event.payload.playerId,
      type: NotificationType.ACHIEVEMENT_UNLOCKED,
      title: event.payload.shared ? 'Shared MVP!' : 'You are the MVP!',
      body: 'Your teammates voted you the most valuable player of the match.',
      data: { matchId: event.payload.matchId, achievement: event.payload.achievement },
      dedupKey: `mvp:${event.payload.matchId}:${event.payload.playerId}`,
    });
  }

  @OnEvent('MatchReminderDue')
  async onReminderDue(event: OutboxPayload<{ matchId: string; startAt: string }>) {
    const match = await this.prisma.match.findUnique({ where: { id: event.payload.matchId } });
    if (!match) return;
    const participants = await this.prisma.matchParticipant.findMany({
      where: { matchId: match.id, joinStatus: JoinStatus.APPROVED },
      select: { playerId: true },
    });
    for (const p of participants) {
      await this.notifications.notify({
        userId: p.playerId,
        type: NotificationType.MATCH_REMINDER,
        title: 'Match soon',
        body: `${match.name} kicks off at ${match.startAt.toISOString()}. See you there!`,
        data: { matchId: match.id },
        dedupKey: `reminder:${match.id}`,
      });
    }
  }
}
