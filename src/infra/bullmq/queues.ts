export const QUEUES = {
  BOOKINGS: 'bookings',
  MATCHES: 'matches',
  LIFECYCLE: 'lifecycle',
  OUTBOX: 'outbox',
  NOTIFICATIONS: 'notifications',
} as const;

export const JOBS = {
  EXPIRE_BOOKING_HOLD: 'expire-booking-hold',
  EXPIRE_UNPAID_SLOT: 'expire-unpaid-slot',
  MATCH_REMINDER: 'match-reminder',
  PROMOTE_WAITLIST: 'promote-waitlist',
  RELAY_OUTBOX: 'relay-outbox',
  DELIVER_NOTIFICATION: 'deliver-notification',
  CHECKIN_OPEN: 'checkin-open',
  LOCK_SCORE: 'lock-score',
  RECALC_RELIABILITY: 'recalc-reliability',
  FUNDING_DEADLINE: 'funding-deadline',
} as const;
