import type { BadgeTone } from '@/components/ui/Badge';
import type { PositionGroup, SkillLevel, TeamBalance } from '@/data/types';

export const POSITION_LABEL: Record<PositionGroup, string> = {
  GK: 'Goalkeeper',
  DEF: 'Defender',
  MID: 'Midfielder',
  ATT: 'Attacker',
  FLEX: 'Flexible',
};

export const POSITION_LABEL_PLURAL: Record<PositionGroup, string> = {
  GK: 'Goalkeepers',
  DEF: 'Defenders',
  MID: 'Midfielders',
  ATT: 'Attackers',
  FLEX: 'Flexible',
};

export function skillTone(skill: SkillLevel): BadgeTone {
  switch (skill) {
    case 'Beginner':
      return 'info';
    case 'Casual':
      return 'neutral';
    case 'Intermediate':
      return 'accent';
    case 'Competitive':
      return 'warning';
    case 'Semi-pro':
      return 'danger';
  }
}

export function balanceTone(balance: TeamBalance): BadgeTone {
  switch (balance) {
    case 'Balanced':
      return 'success';
    case 'Slightly uneven':
      return 'warning';
    case 'Organizer review':
      return 'danger';
  }
}

/** "Needs 1 midfielder" style line. */
export function needsLine(position: PositionGroup, spotsLeft: number): string {
  const noun =
    spotsLeft === 1
      ? POSITION_LABEL[position].toLowerCase()
      : POSITION_LABEL_PLURAL[position].toLowerCase();
  return `Needs ${spotsLeft} ${noun}`;
}

/** Thousands grouping without relying on Hermes Intl. */
function group(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Currency — the product is Kenya-based and the backend stores KES. */
export function money(amount: number): string {
  return `KES ${group(amount)}`;
}

export function dist(km: number): string {
  return `${km} km`;
}
