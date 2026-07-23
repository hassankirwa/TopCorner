import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  CompetitionStatus,
  CompetitionTeamStatus,
  CompetitionType,
  MatchStatus,
  MatchType,
  MatchVisibility,
  Prisma,
  ScoreStatus,
  TeamAssignmentMode,
} from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OutboxService } from '../../infra/outbox/outbox.service';
import { CompetitionsService } from './competitions.service';
import { StandingsService } from './standings.service';

const WEEK_MS = 7 * 24 * 3_600_000;
const MATCH_DURATION_MS = 2 * 3_600_000;

interface Pairing {
  homeTeamId: string;
  awayTeamId: string;
  round: number;
}

@Injectable()
export class FixturesService {
  private readonly logger = new Logger(FixturesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly competitions: CompetitionsService,
    private readonly standings: StandingsService,
  ) {}

  /** Organizer generates fixtures; the competition goes ACTIVE (spec §22). */
  async generate(actorId: string, competitionId: string) {
    const competition = await this.competitions.getOwned(actorId, competitionId);
    if (competition.status !== CompetitionStatus.REGISTRATION) {
      throw new BadRequestException(`Competition is ${competition.status}`);
    }
    const approved = await this.prisma.competitionTeam.findMany({
      where: { competitionId, status: CompetitionTeamStatus.APPROVED },
      orderBy: { registeredAt: 'asc' },
    });
    if (approved.length < 2) {
      throw new BadRequestException('At least 2 approved teams are required');
    }
    const teamIds = approved.map((t) => t.teamId);

    const pairings =
      competition.type === CompetitionType.LEAGUE
        ? this.roundRobin(teamIds)
        : this.knockoutFirstRound(teamIds);

    const created = await this.prisma.$transaction(async (tx) => {
      const matches = [];
      for (const pairing of pairings) {
        matches.push(
          await this.createFixture(tx, competition, pairing),
        );
      }
      await tx.competition.update({
        where: { id: competitionId },
        data: { status: CompetitionStatus.ACTIVE },
      });
      await this.outbox.write(tx, {
        eventType: 'FixturesGenerated',
        aggregateType: 'Competition',
        aggregateId: competitionId,
        payload: { competitionId, matchCount: matches.length, type: competition.type },
      });
      return matches;
    });
    this.logger.log(`Generated ${created.length} fixtures for ${competition.name}`);
    return { generated: created.length, rounds: Math.max(...pairings.map((p) => p.round)) };
  }

  /**
   * Called when a competition match's score locks: for tournaments, generate
   * the next knockout round once the current round is complete; for leagues,
   * complete the competition when every fixture is locked.
   */
  async onFixtureScoreLocked(matchId: string): Promise<void> {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: { competition: true },
    });
    if (!match?.competition || match.round === null) {
      return;
    }
    const competition = match.competition;
    if (competition.status !== CompetitionStatus.ACTIVE) {
      return;
    }

    const roundMatches = await this.prisma.match.findMany({
      where: { competitionId: competition.id, round: match.round },
      include: { score: true },
    });
    const allLocked = roundMatches.every((m) => m.score?.status === ScoreStatus.LOCKED);
    if (!allLocked) {
      return;
    }

    if (competition.type === CompetitionType.TOURNAMENT) {
      await this.advanceKnockout(competition.id, match.round, roundMatches);
    } else {
      const unlocked = await this.prisma.match.count({
        where: {
          competitionId: competition.id,
          OR: [{ score: null }, { score: { status: { not: ScoreStatus.LOCKED } } }],
        },
      });
      if (unlocked === 0) {
        await this.completeLeague(competition.id);
      }
    }
  }

  // ── Internals

  /** Circle-method round robin: n-1 rounds (or n if odd, with byes skipped). */
  private roundRobin(teamIds: string[]): Pairing[] {
    const teams = [...teamIds];
    if (teams.length % 2 === 1) {
      teams.push('BYE');
    }
    const n = teams.length;
    const pairings: Pairing[] = [];
    for (let round = 0; round < n - 1; round++) {
      for (let i = 0; i < n / 2; i++) {
        const home = teams[i];
        const away = teams[n - 1 - i];
        if (home !== 'BYE' && away !== 'BYE') {
          // Alternate home/away by round for fairness
          pairings.push(
            round % 2 === 0
              ? { homeTeamId: home, awayTeamId: away, round: round + 1 }
              : { homeTeamId: away, awayTeamId: home, round: round + 1 },
          );
        }
      }
      // rotate all but the first
      teams.splice(1, 0, teams.pop()!);
    }
    return pairings;
  }

  /** Single elimination round 1; teams beyond the pairable set get byes into round 2. */
  private knockoutFirstRound(teamIds: string[]): Pairing[] {
    const n = teamIds.length;
    let p = 1;
    while (p * 2 <= n) {
      p *= 2;
    }
    // p = largest power of two ≤ n; round-1 eliminates (n - p) teams via (n - p) matches
    const round1MatchCount = n - p;
    const pairings: Pairing[] = [];
    // The last 2×(n−p) registered teams play round 1; the rest have byes
    const playing = teamIds.slice(n - round1MatchCount * 2);
    for (let i = 0; i < playing.length; i += 2) {
      pairings.push({ homeTeamId: playing[i], awayTeamId: playing[i + 1], round: 1 });
    }
    if (pairings.length === 0) {
      // n is a power of two — everyone plays round 1
      for (let i = 0; i < teamIds.length; i += 2) {
        pairings.push({ homeTeamId: teamIds[i], awayTeamId: teamIds[i + 1], round: 1 });
      }
    }
    return pairings;
  }

  private async advanceKnockout(
    competitionId: string,
    round: number,
    roundMatches: { homeTeamId: string | null; awayTeamId: string | null; score: { teamAScore: number; teamBScore: number } | null }[],
  ): Promise<void> {
    const winners = roundMatches.map((m) => {
      const score = m.score!;
      return score.teamAScore > score.teamBScore ? m.homeTeamId! : m.awayTeamId!;
    });

    // Byes (teams with no match in any round ≤ current) join the pool
    const played = await this.prisma.match.findMany({
      where: { competitionId, round: { lte: round } },
      select: { homeTeamId: true, awayTeamId: true },
    });
    const playedIds = new Set(played.flatMap((m) => [m.homeTeamId, m.awayTeamId]));
    const byeTeams = await this.prisma.competitionTeam.findMany({
      where: { competitionId, status: CompetitionTeamStatus.APPROVED, teamId: { notIn: [...playedIds].filter((v): v is string => !!v) } },
      select: { teamId: true },
    });
    const pool = [...byeTeams.map((b) => b.teamId), ...winners];

    if (pool.length === 1) {
      await this.completeTournament(competitionId, pool[0]);
      return;
    }

    const competition = await this.prisma.competition.findUniqueOrThrow({
      where: { id: competitionId },
    });
    await this.prisma.$transaction(async (tx) => {
      // Both last-round events can be relayed in the same outbox batch —
      // serialize on the competition row and generate the next round once.
      await tx.$queryRaw`SELECT id FROM competitions WHERE id = ${competitionId} FOR UPDATE`;
      const alreadyGenerated = await tx.match.count({
        where: { competitionId, round: round + 1 },
      });
      if (alreadyGenerated > 0) {
        return;
      }
      for (let i = 0; i + 1 < pool.length; i += 2) {
        await this.createFixture(tx, competition, {
          homeTeamId: pool[i],
          awayTeamId: pool[i + 1],
          round: round + 1,
        });
      }
    });
    this.logger.log(`Generated round ${round + 1} for competition ${competitionId}`);
  }

  private async completeTournament(competitionId: string, championTeamId: string): Promise<void> {
    const updated = await this.prisma.competition.updateMany({
      where: { id: competitionId, status: CompetitionStatus.ACTIVE },
      data: { status: CompetitionStatus.COMPLETED, championTeamId, endAt: new Date() },
    });
    if (updated.count === 0) {
      return; // already completed by a concurrent event
    }
    await this.outbox.writeNow({
      eventType: 'CompetitionCompleted',
      aggregateType: 'Competition',
      aggregateId: competitionId,
      payload: { competitionId, championTeamId },
    });
  }

  private async completeLeague(competitionId: string): Promise<void> {
    // Champion = standings leader, using the same Pts → GD → GF tiebreaks
    const table = await this.standings.standings(competitionId);
    await this.completeTournament(competitionId, table[0]?.teamId ?? '');
  }

  private async createFixture(
    tx: Prisma.TransactionClient,
    competition: { id: string; organizerId: string; name: string; type: CompetitionType; format: string | null; startAt: Date },
    pairing: Pairing,
  ) {
    const [home, away] = await Promise.all([
      tx.team.findUniqueOrThrow({ where: { id: pairing.homeTeamId }, select: { name: true } }),
      tx.team.findUniqueOrThrow({ where: { id: pairing.awayTeamId }, select: { name: true } }),
    ]);
    const startAt = new Date(competition.startAt.getTime() + (pairing.round - 1) * WEEK_MS);
    return tx.match.create({
      data: {
        organizerId: competition.organizerId,
        competitionId: competition.id,
        round: pairing.round,
        homeTeamId: pairing.homeTeamId,
        awayTeamId: pairing.awayTeamId,
        name: `${home.name} vs ${away.name} — ${competition.name} R${pairing.round}`,
        matchType: competition.type === CompetitionType.LEAGUE ? MatchType.LEAGUE : MatchType.TOURNAMENT,
        format: competition.format ?? '7v7',
        visibility: MatchVisibility.PUBLIC,
        teamAssignmentMode: TeamAssignmentMode.MANUAL,
        playerCapacity: 22,
        startAt,
        endAt: new Date(startAt.getTime() + MATCH_DURATION_MS),
        joinDeadline: startAt,
        status: MatchStatus.CONFIRMED, // fixtures are not open for public joining
      },
    });
  }
}
