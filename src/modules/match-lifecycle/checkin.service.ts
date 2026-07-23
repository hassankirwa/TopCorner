import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AttendanceStatus,
  CheckInMethod,
  JoinStatus,
  MatchStatus,
  Role,
} from '@prisma/client';
import { createHmac, timingSafeEqual } from 'crypto';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OutboxService } from '../../infra/outbox/outbox.service';
import { distanceKm } from '../venues/venues.service';
import { StaffService } from '../venue-dashboard/staff.service';
import { CheckInDto } from './dto/lifecycle.dto';

const QR_TTL_SECONDS = 90;
const GRACE_MINUTES = 30;
const GPS_MAX_KM = 0.3;

@Injectable()
export class CheckinService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly config: ConfigService,
    private readonly staff: StaffService,
  ) {}

  private sign(matchId: string, exp: number): string {
    const secret = this.config.get<string>('JWT_ACCESS_SECRET')!;
    return createHmac('sha256', secret).update(`${matchId}.${exp}`).digest('base64url');
  }

  /** Short-lived signed QR payload so screenshots can't be reused remotely (spec §13 QR rule). */
  async issueQrToken(organizerId: string, matchId: string) {
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new NotFoundException('Match not found');
    }
    if (match.organizerId !== organizerId) {
      throw new ForbiddenException('Only the organizer can show the check-in QR');
    }
    const exp = Math.floor(Date.now() / 1000) + QR_TTL_SECONDS;
    return {
      token: `${matchId}.${exp}.${this.sign(matchId, exp)}`,
      expiresInSeconds: QR_TTL_SECONDS,
    };
  }

  private verifyQrToken(matchId: string, token: string): void {
    const parts = token.split('.');
    if (parts.length !== 3 || parts[0] !== matchId) {
      throw new BadRequestException('Invalid QR token');
    }
    const exp = Number(parts[1]);
    if (!Number.isFinite(exp) || exp * 1000 < Date.now()) {
      throw new BadRequestException('QR code expired — scan a fresh one');
    }
    const expected = Buffer.from(this.sign(matchId, exp));
    const given = Buffer.from(parts[2]);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      throw new BadRequestException('Invalid QR token');
    }
  }

  /** Self check-in via QR or GPS (spec §13). */
  async checkIn(playerId: string, matchId: string, dto: CheckInDto) {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: { venue: { select: { latitude: true, longitude: true } } },
    });
    if (!match) {
      throw new NotFoundException('Match not found');
    }
    this.assertWindowOpen(match.checkinOpenAt, match.startAt);

    if (dto.method === CheckInMethod.QR) {
      if (!dto.qrToken) {
        throw new BadRequestException('qrToken is required for QR check-in');
      }
      this.verifyQrToken(matchId, dto.qrToken);
    } else {
      if (dto.latitude === undefined || dto.longitude === undefined) {
        throw new BadRequestException('latitude/longitude are required for GPS check-in');
      }
      if (!match.venue) {
        throw new BadRequestException('This match has no venue — use QR or organizer check-in');
      }
      const dist = distanceKm(dto.latitude, dto.longitude, match.venue.latitude, match.venue.longitude);
      if (dist > GPS_MAX_KM) {
        throw new BadRequestException('You appear to be too far from the venue to check in');
      }
    }
    return this.record(matchId, playerId, dto.method as CheckInMethod, {
      latitude: dto.latitude,
      longitude: dto.longitude,
    });
  }

  /** Organizer or venue-staff confirmation for a specific player (spec §13). */
  async staffCheckIn(actor: { id: string; roles: Role[] }, matchId: string, playerId: string) {
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new NotFoundException('Match not found');
    }
    const isOrganizer = match.organizerId === actor.id;
    // Staff must be assigned to THIS venue (spec §24: staff verify check-ins
    // for assigned venues only); the venue's owner also qualifies.
    let isStaff = false;
    if (!isOrganizer && match.venueId) {
      const venue = await this.prisma.venue.findUnique({
        where: { id: match.venueId },
        select: { ownerId: true },
      });
      isStaff =
        venue?.ownerId === actor.id || (await this.staff.isStaffAt(match.venueId, actor.id));
    }
    if (!isOrganizer && !isStaff) {
      throw new ForbiddenException('Only the organizer or venue staff can confirm check-ins');
    }
    this.assertWindowOpen(match.checkinOpenAt, match.startAt);
    return this.record(
      matchId,
      playerId,
      isOrganizer ? CheckInMethod.ORGANIZER : CheckInMethod.VENUE_STAFF,
      { verifiedBy: actor.id },
    );
  }

  private assertWindowOpen(checkinOpenAt: Date | null, startAt: Date): void {
    const now = new Date();
    const opens = checkinOpenAt ?? new Date(startAt.getTime() - 45 * 60_000);
    const closes = new Date(startAt.getTime() + GRACE_MINUTES * 60_000);
    if (now < opens) {
      throw new BadRequestException(`Check-in opens at ${opens.toISOString()}`);
    }
    if (now > closes) {
      throw new BadRequestException('Check-in window has closed');
    }
  }

  private async record(
    matchId: string,
    playerId: string,
    method: CheckInMethod,
    extra: { latitude?: number; longitude?: number; verifiedBy?: string },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const participant = await tx.matchParticipant.findUnique({
        where: { matchId_playerId: { matchId, playerId } },
        include: { match: { select: { startAt: true, status: true } } },
      });
      if (!participant || participant.joinStatus !== JoinStatus.APPROVED) {
        throw new BadRequestException('Player is not an approved participant of this match');
      }
      if (participant.checkedInAt) {
        throw new BadRequestException('Already checked in');
      }
      const now = new Date();
      const attendance =
        now <= participant.match.startAt ? AttendanceStatus.PRESENT : AttendanceStatus.LATE;

      await tx.checkIn.create({
        data: { matchId, playerId, method, ...extra },
      });
      const updated = await tx.matchParticipant.update({
        where: { id: participant.id },
        data: { checkedInAt: now, attendanceStatus: attendance },
      });
      if (
        participant.match.status !== MatchStatus.IN_PROGRESS &&
        now >= participant.match.startAt
      ) {
        await tx.match.update({ where: { id: matchId }, data: { status: MatchStatus.IN_PROGRESS } });
      }
      await this.outbox.write(tx, {
        eventType: 'CheckInCompleted',
        aggregateType: 'Match',
        aggregateId: matchId,
        payload: { matchId, playerId, method, attendance },
      });
      return { checkedInAt: updated.checkedInAt, attendanceStatus: updated.attendanceStatus };
    });
  }
}
