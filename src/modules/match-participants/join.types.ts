export enum JoinResult {
  APPROVED_PRIMARY = 'APPROVED_PRIMARY',
  APPROVED_SECONDARY = 'APPROVED_SECONDARY',
  APPROVED_FLEX = 'APPROVED_FLEX',
  APPROVED_OPEN = 'APPROVED_OPEN',
  PENDING_ORGANIZER = 'PENDING_ORGANIZER',
  WAITLISTED = 'WAITLISTED',
  REJECTED_SKILL = 'REJECTED_SKILL',
  REJECTED_FULL = 'REJECTED_FULL',
  REJECTED_POSITION = 'REJECTED_POSITION',
  REJECTED_SUSPENDED = 'REJECTED_SUSPENDED',
}

export interface JoinOutcome {
  result: JoinResult;
  participantId?: string;
  assignedPositionGroup?: string | null;
  waitlistPosition?: number | null;
  warnings: string[];
  payment?: {
    required: boolean;
    paymentIntentId?: string;
    authorizationUrl?: string | null;
    deadline?: Date;
  };
}
