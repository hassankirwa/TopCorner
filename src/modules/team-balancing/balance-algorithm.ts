import { PositionGroup, RatingConfidence } from '@prisma/client';

/**
 * Pure team-balancing algorithm (spec §12): snake-draft seeding by effective
 * rating, then local-search swaps minimizing strength difference with
 * position-coverage and goalkeeper-fairness penalties.
 */
export interface BalancePlayer {
  playerId: string;
  displayName: string;
  rating: number | null;
  confidence: RatingConfidence;
  position: PositionGroup | null;
  reliabilityScore: number;
}

export interface BalancedTeams {
  balanceStatus: 'GOOD' | 'OK' | 'POOR';
  difference: number;
  teams: {
    team: 'A' | 'B';
    players: { playerId: string; displayName: string; effectiveRating: number; position: PositionGroup | null }[];
    avgRating: number;
    strength: number;
  }[];
  warnings: string[];
}

const NEUTRAL_RATING = 3.0;
const MAX_SWAP_ITERATIONS = 200;

/** Low-confidence ratings are treated conservatively — shrunk toward neutral (spec §12). */
export function effectiveRating(rating: number | null, confidence: RatingConfidence): number {
  if (rating === null) {
    return NEUTRAL_RATING;
  }
  if (confidence === RatingConfidence.LOW) {
    return rating * 0.7 + NEUTRAL_RATING * 0.3;
  }
  if (confidence === RatingConfidence.MEDIUM) {
    return rating * 0.9 + NEUTRAL_RATING * 0.1;
  }
  return rating;
}

interface Assigned extends BalancePlayer {
  eff: number;
}

function teamStrength(team: Assigned[]): number {
  if (team.length === 0) {
    return 0;
  }
  const avg = team.reduce((s, p) => s + p.eff, 0) / team.length;
  const positions = new Set(team.map((p) => p.position).filter(Boolean));
  const coverageBonus = positions.size * 0.03;
  const gkBonus = team.some((p) => p.position === PositionGroup.GK) ? 0.1 : 0;
  const avgReliability = team.reduce((s, p) => s + p.reliabilityScore, 0) / team.length;
  const reliabilityPenalty = ((100 - avgReliability) / 100) * 0.15;
  return avg + coverageBonus + gkBonus - reliabilityPenalty;
}

function variance(team: Assigned[]): number {
  if (team.length === 0) return 0;
  const avg = team.reduce((s, p) => s + p.eff, 0) / team.length;
  return team.reduce((s, p) => s + (p.eff - avg) ** 2, 0) / team.length;
}

function cost(a: Assigned[], b: Assigned[]): number {
  const gkA = a.filter((p) => p.position === PositionGroup.GK).length;
  const gkB = b.filter((p) => p.position === PositionGroup.GK).length;
  // Never both GKs on one side when there are exactly two
  const gkPenalty = gkA + gkB === 2 && (gkA === 2 || gkB === 2) ? 5 : Math.abs(gkA - gkB) * 0.3;

  const posImbalance = ['DEF', 'MID', 'WING', 'ATT']
    .map((g) => {
      const cA = a.filter((p) => p.position === g).length;
      const cB = b.filter((p) => p.position === g).length;
      return Math.abs(cA - cB);
    })
    .reduce((s, d) => s + Math.max(0, d - 1) * 0.15, 0);

  return (
    Math.abs(teamStrength(a) - teamStrength(b)) +
    gkPenalty +
    posImbalance +
    Math.abs(variance(a) - variance(b)) * 0.2
  );
}

export function balanceTeams(players: BalancePlayer[]): BalancedTeams {
  const pool: Assigned[] = players
    .map((p) => ({ ...p, eff: effectiveRating(p.rating, p.confidence) }))
    .sort((x, y) => y.eff - x.eff);

  // Snake draft: A B B A A B B A … spreads the strongest players
  const a: Assigned[] = [];
  const b: Assigned[] = [];
  pool.forEach((p, i) => {
    (i % 4 === 0 || i % 4 === 3 ? a : b).push(p);
  });

  // Local search: try single-player swaps that reduce cost
  let best = cost(a, b);
  for (let iter = 0; iter < MAX_SWAP_ITERATIONS; iter++) {
    let improved = false;
    for (let i = 0; i < a.length && !improved; i++) {
      for (let j = 0; j < b.length && !improved; j++) {
        [a[i], b[j]] = [b[j], a[i]];
        const c = cost(a, b);
        if (c < best - 1e-9) {
          best = c;
          improved = true;
        } else {
          [a[i], b[j]] = [b[j], a[i]]; // revert
        }
      }
    }
    if (!improved) {
      break;
    }
  }

  const difference = Math.abs(teamStrength(a) - teamStrength(b));
  const warnings: string[] = [];
  const gkA = a.filter((p) => p.position === PositionGroup.GK).length;
  const gkB = b.filter((p) => p.position === PositionGroup.GK).length;
  if (gkA + gkB === 0) {
    warnings.push('No goalkeepers in this match');
  } else if (gkA === 0 || gkB === 0) {
    warnings.push('Only one team has a goalkeeper');
  }
  if (players.some((p) => p.confidence === RatingConfidence.LOW)) {
    warnings.push('Some ratings are provisional — balance may be approximate');
  }
  if (Math.abs(a.length - b.length) > 1) {
    warnings.push('Teams differ in size by more than one player');
  }

  const toTeam = (team: Assigned[], label: 'A' | 'B') => ({
    team: label,
    players: team.map((p) => ({
      playerId: p.playerId,
      displayName: p.displayName,
      effectiveRating: Math.round(p.eff * 100) / 100,
      position: p.position,
    })),
    avgRating:
      team.length === 0
        ? 0
        : Math.round((team.reduce((s, p) => s + p.eff, 0) / team.length) * 100) / 100,
    strength: Math.round(teamStrength(team) * 100) / 100,
  });

  return {
    balanceStatus: difference < 0.25 ? 'GOOD' : difference < 0.6 ? 'OK' : 'POOR',
    difference: Math.round(difference * 100) / 100,
    teams: [toTeam(a, 'A'), toTeam(b, 'B')],
    warnings,
  };
}
