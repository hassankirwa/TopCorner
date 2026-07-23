import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  NotificationType,
  OfficialEventType,
  Role,
  ScoreStatus,
} from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';

export interface RecordOfficialEventParams {
  type: OfficialEventType;
  playerId?: string;
  teamId?: string;
  minute?: number;
  note?: string;
}

@Injectable()
export class OfficialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Competition organizer assigns a REFEREE-role user to a fixture (spec §24). */
  async assignReferee(actorId: string, matchId: string, refereeId: string) {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: { competition: true },
    });
    if (!match) {
      throw new NotFoundException('Match not found');
    }
    if (!match.competitionId || !match.competition) {
      throw new BadRequestException('Referees are assigned to competition fixtures only');
    }
    if (match.competition.organizerId !== actorId) {
      throw new ForbiddenException('Only the competition organizer can assign referees');
    }
    const referee = await this.prisma.user.findUnique({
      where: { id: refereeId },
      select: { id: true, roles: true },
    });
    if (!referee || !referee.roles.includes(Role.REFEREE)) {
      throw new BadRequestException('The assignee must hold the REFEREE role');
    }

    const updated = await this.prisma.match.update({
      where: { id: matchId },
      data: { refereeId },
    });
    await this.audit.log({
      actorId,
      action: 'match.assign_referee',
      entityType: 'Match',
      entityId: matchId,
      after: { refereeId },
    });
    await this.notifications.notify({
      userId: refereeId,
      type: NotificationType.FIXTURE_SCHEDULED,
      title: 'Refereeing assignment',
      body: `You have been assigned to referee ${match.name}.`,
      data: { matchId },
      dedupKey: `referee-assigned:${matchId}`,
    });
    return { matchId: updated.id, refereeId };
  }

  /**
   * Official statistics recorded by the assigned referee (spec §22). This is
   * the only place ASSIST is allowed — assists require an official scorer.
   */
  async recordEvent(actorId: string, matchId: string, params: RecordOfficialEventParams) {
    const match = await this.assertAssignedReferee(actorId, matchId);
    await this.assertScoreNotLocked(matchId);

    if (params.playerId) {
      const participant = await this.prisma.matchParticipant.findUnique({
        where: { matchId_playerId: { matchId, playerId: params.playerId } },
      });
      const isTeamFixture = match.homeTeamId !== null;
      // For team fixtures players aren't match_participants; validate team membership instead
      if (isTeamFixture) {
        if (!params.teamId || (params.teamId !== match.homeTeamId && params.teamId !== match.awayTeamId)) {
          throw new BadRequestException('teamId must be one of the fixture teams');
        }
        const member = await this.prisma.teamMember.findUnique({
          where: { teamId_playerId: { teamId: params.teamId, playerId: params.playerId } },
        });
        if (!member || member.status !== 'ACTIVE') {
          throw new BadRequestException('Player is not an active member of that team');
        }
      } else if (!participant) {
        throw new BadRequestException('Player is not part of this match');
      }
    }

    const event = await this.prisma.officialMatchEvent.create({
      data: {
        matchId,
        type: params.type,
        playerId: params.playerId,
        teamId: params.teamId,
        minute: params.minute,
        note: params.note,
        recordedById: actorId,
      },
    });
    await this.audit.log({
      actorId,
      action: 'match.official_event',
      entityType: 'Match',
      entityId: matchId,
      after: { eventId: event.id, type: params.type, playerId: params.playerId },
    });
    return event;
  }

  async removeEvent(actorId: string, matchId: string, eventId: string) {
    await this.assertAssignedReferee(actorId, matchId);
    await this.assertScoreNotLocked(matchId);
    const deleted = await this.prisma.officialMatchEvent.deleteMany({
      where: { id: eventId, matchId },
    });
    if (deleted.count === 0) {
      throw new NotFoundException('Event not found');
    }
    await this.audit.log({
      actorId,
      action: 'match.official_event_removed',
      entityType: 'Match',
      entityId: matchId,
      after: { eventId },
    });
    return { deleted: true };
  }

  listEvents(matchId: string) {
    return this.prisma.officialMatchEvent.findMany({
      where: { matchId },
      orderBy: [{ minute: 'asc' }, { createdAt: 'asc' }],
    });
  }

  private async assertAssignedReferee(actorId: string, matchId: string) {
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new NotFoundException('Match not found');
    }
    if (!match.competitionId) {
      throw new BadRequestException('Official events apply to competition fixtures only');
    }
    if (match.refereeId !== actorId) {
      throw new ForbiddenException('Only the assigned referee can record official events');
    }
    return match;
  }

  private async assertScoreNotLocked(matchId: string): Promise<void> {
    const score = await this.prisma.matchScore.findUnique({ where: { matchId } });
    if (score?.status === ScoreStatus.LOCKED) {
      throw new BadRequestException('Score is locked — official events can no longer change');
    }
  }
}
