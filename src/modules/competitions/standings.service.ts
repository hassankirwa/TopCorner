import { Injectable, NotFoundException } from '@nestjs/common';
import { ScoreStatus } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';

interface StandingRow {
  teamId: string;
  teamName: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
}

@Injectable()
export class StandingsService {
  constructor(private readonly prisma: PrismaService) {}

  /** League table from LOCKED scores: 3-1-0, sorted Pts → GD → GF (spec §22). */
  async standings(competitionId: string): Promise<StandingRow[]> {
    const competition = await this.prisma.competition.findUnique({
      where: { id: competitionId },
      include: {
        teams: {
          where: { status: 'APPROVED' },
          include: { team: { select: { id: true, name: true } } },
        },
      },
    });
    if (!competition) {
      throw new NotFoundException('Competition not found');
    }
    const rows = new Map<string, StandingRow>(
      competition.teams.map((ct) => [
        ct.teamId,
        {
          teamId: ct.teamId,
          teamName: ct.team.name,
          played: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          goalDifference: 0,
          points: 0,
        },
      ]),
    );

    const matches = await this.prisma.match.findMany({
      where: { competitionId, score: { status: ScoreStatus.LOCKED } },
      include: { score: true },
    });
    for (const match of matches) {
      const score = match.score!;
      const home = match.homeTeamId ? rows.get(match.homeTeamId) : undefined;
      const away = match.awayTeamId ? rows.get(match.awayTeamId) : undefined;
      if (!home || !away) {
        continue;
      }
      home.played += 1;
      away.played += 1;
      home.goalsFor += score.teamAScore;
      home.goalsAgainst += score.teamBScore;
      away.goalsFor += score.teamBScore;
      away.goalsAgainst += score.teamAScore;
      if (score.teamAScore > score.teamBScore) {
        home.wins += 1;
        home.points += 3;
        away.losses += 1;
      } else if (score.teamAScore < score.teamBScore) {
        away.wins += 1;
        away.points += 3;
        home.losses += 1;
      } else {
        home.draws += 1;
        away.draws += 1;
        home.points += 1;
        away.points += 1;
      }
    }
    for (const row of rows.values()) {
      row.goalDifference = row.goalsFor - row.goalsAgainst;
    }
    return [...rows.values()].sort(
      (a, b) => b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor,
    );
  }

  /** Bracket view for tournaments: rounds with pairings and results. */
  async bracket(competitionId: string) {
    const competition = await this.prisma.competition.findUnique({
      where: { id: competitionId },
      select: { id: true, type: true, status: true, championTeamId: true },
    });
    if (!competition) {
      throw new NotFoundException('Competition not found');
    }
    const matches = await this.prisma.match.findMany({
      where: { competitionId },
      include: {
        score: true,
        homeTeam: { select: { id: true, name: true } },
        awayTeam: { select: { id: true, name: true } },
      },
      orderBy: [{ round: 'asc' }, { createdAt: 'asc' }],
    });
    const rounds = new Map<number, unknown[]>();
    for (const match of matches) {
      const round = match.round ?? 0;
      if (!rounds.has(round)) {
        rounds.set(round, []);
      }
      rounds.get(round)!.push({
        matchId: match.id,
        startAt: match.startAt,
        homeTeam: match.homeTeam,
        awayTeam: match.awayTeam,
        score:
          match.score && match.score.status === ScoreStatus.LOCKED
            ? { home: match.score.teamAScore, away: match.score.teamBScore }
            : null,
        status: match.status,
      });
    }
    return {
      status: competition.status,
      championTeamId: competition.championTeamId,
      rounds: [...rounds.entries()].map(([round, fixtures]) => ({ round, fixtures })),
    };
  }
}
