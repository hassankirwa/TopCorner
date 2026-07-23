# TOPCORNER — NestJS Backend Architecture, Rules, and Logic Plan

## 1. Purpose

This document defines the backend architecture, domain model, modules, business rules, workflows, APIs, events, validations, and system logic for TOPCORNER.

The platform supports:

- User onboarding
- Player profiles
- Positions and skill levels
- Venue discovery
- Turf booking
- Match creation
- Open match discovery
- Match joining
- Position allocation
- Team balancing
- Payments
- Check-in
- Reliability scoring
- Post-match confirmation
- Ratings
- Community
- Teams
- Leagues and tournaments
- Notifications
- Admin and venue operations

The recommended stack is:

- NestJS
- PostgreSQL
- Redis
- BullMQ
- WebSockets
- Object storage for media
- OpenSearch optional for later scale
- Keycloak, Auth0, Clerk, or NestJS-managed JWT authentication

---

## 2. Architecture Style

Use a modular monolith first, with clear domain boundaries so modules can later be extracted into services.

Recommended structure:

```text
src/
  modules/
    auth/
    users/
    player-profiles/
    positions/
    skill-ratings/
    venues/
    pitches/
    availability/
    bookings/
    matches/
    match-participants/
    team-balancing/
    payments/
    checkins/
    reliability/
    ratings/
    goals/
    communities/
    teams/
    competitions/
    notifications/
    media/
    admin/
    audit/
```

Use:

- Controllers for transport
- Services for application logic
- Domain services for algorithms
- Repositories for persistence
- Events for side effects
- DTO validation using class-validator or Zod
- Guards for authorization
- Interceptors for tracing and audit
- Outbox pattern for reliable events

---

## 3. User and Player Model

### users

```text
id
phone
email
password_hash
status
phone_verified_at
email_verified_at
last_login_at
created_at
updated_at
```

### player_profiles

```text
id
user_id
display_name
avatar_url
cover_url
bio
city
latitude
longitude
preferred_foot
self_declared_level
verified_rating
rating_confidence
primary_position_group
secondary_position_groups
preferred_formats
preferred_days
preferred_time_ranges
position_flexibility
visibility
created_at
updated_at
```

### Position Groups

Use broad groups for casual football:

- GK
- DEF
- MID
- WING
- ATT
- FLEX

Detailed positions may exist separately:

- CB
- LB
- RB
- CDM
- CM
- CAM
- LW
- RW
- ST

### Position Rules

- Primary position is required in football profile setup.
- Secondary positions are optional.
- Position is a preference by default.
- Position must not permanently block a player from casual matches unless a match is configured as strict.
- FLEX players may fill any non-goalkeeper slot unless explicitly restricted.
- Goalkeeper should remain an explicit opt-in position.

---

## 4. Skill Level Model

### Self-Declared Levels

- Beginner
- Recreational
- Intermediate
- Advanced
- Competitive
- Elite

### Numeric Mapping

```text
Beginner      1.0–1.9
Recreational  2.0–2.9
Intermediate  3.0–3.9
Advanced      4.0–4.9
Competitive   5.0–5.9
Elite         6.0+
```

### Registration Rule

At onboarding:

```text
self_declared_level = selected value
verified_rating = midpoint or lower bound of selected band
rating_confidence = LOW
rating_status = PROVISIONAL
```

### Rating Confidence

- LOW: fewer than 3 confirmed matches
- MEDIUM: 3–9 confirmed matches
- HIGH: 10 or more confirmed matches with sufficient peer feedback

### Skill Compatibility Defaults

```text
Casual match        ±1.5
Balanced match      ±0.8
Competitive match   ±0.4
```

### Match Skill Modes

- OPEN
- BEGINNER_FRIENDLY
- RANGE_SOFT
- RANGE_STRICT
- ORGANIZER_APPROVAL
- BALANCED
- COMPETITIVE

### Skill Enforcement

- OPEN: no restriction
- RANGE_SOFT: allow with warning
- RANGE_STRICT: block outside range
- ORGANIZER_APPROVAL: create pending request
- BALANCED: permit join if team balancing remains acceptable
- COMPETITIVE: strict range plus stronger confidence requirement

---

## 5. Venue and Pitch Model

### venues

```text
id
owner_id
name
slug
description
phone
email
address
city
latitude
longitude
opening_hours
parking_available
parking_notes
security_available
changing_rooms
showers
toilets
cafe
wifi
floodlights
status
rating_average
rating_count
created_at
updated_at
```

### pitches

```text
id
venue_id
name
surface_type
format_supported
capacity
indoor
floodlit
base_price
status
created_at
updated_at
```

### pitch_availability_rules

```text
id
pitch_id
day_of_week
start_time
end_time
slot_duration_minutes
price_override
active
```

### pitch_blackouts

```text
id
pitch_id
start_at
end_at
reason
```

---

## 6. Booking Domain

### bookings

```text
id
booking_reference
user_id
venue_id
pitch_id
start_at
end_at
duration_minutes
subtotal
fees
total
currency
status
payment_status
booking_type
hold_expires_at
created_at
updated_at
```

### Booking Statuses

- DRAFT
- HELD
- PAYMENT_PENDING
- CONFIRMED
- CANCELLED
- COMPLETED
- EXPIRED
- REFUNDED

### Availability Rule

A slot is available only when:

- Pitch is active
- Venue is active
- Slot falls within operating hours
- Slot is not blacked out
- No overlapping held or confirmed booking exists
- Hold has not expired

### Reservation Hold

When a user selects a slot:

- Create a temporary hold
- Default hold duration: 5–10 minutes
- Prevent double booking
- Expire automatically through BullMQ

### Booking Transaction

Use a database transaction or advisory lock to ensure only one booking can confirm a pitch and time range.

---

## 7. Match Domain

### matches

```text
id
organizer_id
venue_id
pitch_id
booking_id
name
description
match_type
format
visibility
skill_mode
min_rating
max_rating
competitive_intensity
position_mode
team_assignment_mode
player_capacity
substitute_capacity
minimum_players
price_per_player
currency
start_at
end_at
status
checkin_open_at
join_deadline
cancellation_deadline
created_at
updated_at
```

### Match Types

- CASUAL
- BALANCED
- COMPETITIVE
- TRAINING
- PRIVATE
- LEAGUE
- TOURNAMENT

### Match Statuses

- DRAFT
- PUBLISHED
- FILLING
- FULL
- CONFIRMED
- IN_PROGRESS
- COMPLETED
- CANCELLED
- ABANDONED
- WALKOVER

### Match Visibility

- PUBLIC
- FRIENDS
- TEAM
- INVITE_ONLY

### Position Modes

- OPEN
- PREFERRED
- STRICT
- CAPTAIN_DECIDES
- AUTO_BALANCE

Default: PREFERRED

### Team Assignment Modes

- NONE
- MANUAL
- RANDOM
- AUTO_BALANCE
- CAPTAINS_PICK

---

## 8. Match Position Requirements

### match_position_requirements

```text
id
match_id
position_group
required_count
filled_count
strict
```

### Position Assignment Order

When a player joins:

1. Primary position
2. Secondary positions in preference order
3. FLEX if enabled
4. Any available non-strict slot
5. Waitlist or organizer approval

### Join Result Examples

- APPROVED_PRIMARY
- APPROVED_SECONDARY
- APPROVED_FLEX
- PENDING_ORGANIZER
- WAITLISTED
- REJECTED_SKILL
- REJECTED_FULL
- REJECTED_POSITION
- REJECTED_SUSPENDED

### Strict Position Rule

If strict mode is enabled:

- User must match an available allowed position
- Organizer may override manually

### Preferred Position Rule

If preferred mode is enabled:

- Try to honor position
- Do not block match filling unnecessarily
- Store assigned position separately from preferred position

---

## 9. Match Participant Model

### match_participants

```text
id
match_id
player_id
join_status
payment_status
assigned_position_group
assigned_team_id
join_source
organizer_approved_at
checked_in_at
attendance_status
cancellation_at
cancellation_reason
created_at
updated_at
```

### Join Statuses

- REQUESTED
- APPROVED
- WAITLISTED
- REJECTED
- CANCELLED
- REMOVED

### Attendance Statuses

- UNKNOWN
- PRESENT
- LATE
- ABSENT
- EXCUSED
- NO_SHOW

---

## 10. Join Match Workflow

When a player requests to join:

1. Confirm user is active.
2. Confirm player is not suspended.
3. Confirm match is joinable.
4. Confirm join deadline has not passed.
5. Confirm player is not already joined.
6. Confirm no overlapping confirmed match or booking exists.
7. Evaluate payment requirement.
8. Evaluate skill rule.
9. Evaluate position availability.
10. Evaluate capacity.
11. Apply organizer approval rule if required.
12. Reserve participant slot.
13. Reserve position slot.
14. Create payment intent if necessary.
15. Recalculate match fill state.
16. Recalculate team balance preview.
17. Notify organizer and player.
18. Write audit event.

Use a transaction for slot and position reservation.

---

## 11. Match Recommendation Engine

### Candidate Filter

Only include matches that are:

- Future
- Not cancelled
- Joinable
- Within radius
- Not already joined
- Not conflicting with user schedule
- Compatible with visibility
- Compatible with skill or approval flow
- Not blocked by user or organizer

### Recommendation Score

Suggested weighting:

```text
Location proximity        25%
Time compatibility        20%
Skill compatibility       20%
Position need             20%
Friends/community         10%
Venue preference           5%
```

Additional modifiers:

- Favorite venue bonus
- Previous good experience bonus
- Organizer trust bonus
- Reliability eligibility
- Match urgency bonus
- Recently viewed bonus
- Avoid repeated irrelevant recommendations

### Play Tonight Card

The backend should return a dedicated endpoint:

```http
GET /home/play-tonight
```

The result should select the strongest currently joinable match for the player.

---

## 12. Team Balancing Engine

### Inputs

- Verified skill rating
- Rating confidence
- Primary position
- Secondary positions
- Assigned position
- Goalkeeper availability
- Recent performance
- Reliability
- Friend grouping preference
- Avoid-player constraints
- Captain constraints

### Objective

Minimize:

```text
abs(teamA_strength - teamB_strength)
```

while maximizing:

- Position coverage
- Goalkeeper fairness
- Similar average rating
- Similar rating variance
- Similar number of high-rated players

### Team Strength

Suggested formula:

```text
team_strength =
  average_skill_rating
  + position_coverage_bonus
  + goalkeeper_coverage_bonus
  + chemistry_modifier
  - reliability_risk_penalty
```

### Rules

- Do not place all strongest attackers on one team.
- Do not place all defenders on one team.
- Avoid one team having no goalkeeper if the other has one.
- Avoid stacking all beginners together.
- Treat low-confidence ratings conservatively.
- Organizer can override assignments.
- Re-run balancing whenever confirmed participants change.

### Output

```json
{
  "balanceStatus": "GOOD",
  "difference": 0.21,
  "teams": [...],
  "warnings": []
}
```

---

## 13. Check-In and Attendance

### Recommended Check-In Methods

- QR code
- Organizer confirmation
- GPS-assisted check-in
- Venue staff confirmation

### Check-In Window

Default:

- Opens 30–60 minutes before kickoff
- Closes 15–30 minutes after kickoff

### Attendance Logic

- PRESENT: checked in within window
- LATE: checked in after kickoff but within grace period
- NO_SHOW: approved participant did not check in and organizer confirms absence
- EXCUSED: valid cancellation before threshold
- ABSENT: did not attend but not penalized as no-show due to organizer decision

### QR Rule

The match QR should be short-lived or signed to prevent remote check-in abuse.

---

## 14. Reliability Scoring

Reliability must remain separate from skill.

### reliability_stats

```text
player_id
matches_joined
matches_attended
late_count
late_cancel_count
no_show_count
organizer_removal_count
attendance_rate
reliability_score
updated_at
```

### Suggested Formula

```text
score = 100
  - no_show_count * 15
  - late_cancel_count * 5
  - late_count * 2
  + attended_streak_bonus
```

Clamp to 0–100.

Use rolling windows so old behavior does not punish forever.

Suggested periods:

- Last 20 matches
- Last 90 days

### Reliability Rules

- No-show is the strongest penalty.
- Late cancellation is a moderate penalty.
- Early cancellation should have little or no penalty.
- Organizer cancellation should not penalize players.
- Venue cancellation should not penalize players.
- Reliability should recover through consistent attendance.

---

## 15. Post-Match Workflow

No live event tracking is required for casual matches.

### Step 1 — Completion

Organizer marks:

- COMPLETED
- CANCELLED
- WALKOVER
- ABANDONED

### Step 2 — Final Score

Organizer enters:

```text
team_a_score
team_b_score
```

### Step 3 — Confirmation

Players receive confirmation request.

Statuses:

- PENDING_CONFIRMATION
- CONFIRMED
- DISPUTED
- LOCKED

Suggested lock rule:

- Lock if organizer entered score and no dispute after a defined period
- Or lock after majority confirmation
- Admin review if dispute threshold is reached

### Step 4 — Attendance Confirmation

Organizer or venue staff confirms absent and no-show players.

### Step 5 — Optional Goals

Goals may be recorded after the match.

Allowed recorders:

- Organizer
- Captain
- Player self-entry

### Goal Reconciliation

Sum of confirmed player goals per team must equal final team score.

If not equal:

- Mark as incomplete
- Do not publish individual goal totals
- Ask organizer to resolve

### Assists Rule

Do not require assists for casual matches.

Assists are enabled only when:

- Match type is LEAGUE or TOURNAMENT
- Official scorer is assigned
- Referee is assigned
- Video or sensor integration exists

---

## 16. Ratings and Peer Feedback

### player_match_ratings

```text
id
match_id
rater_player_id
rated_player_id
skill_score
teamwork_score
sportsmanship_score
would_play_again
comment
created_at
```

### Rules

- Player may only rate players from a match they attended.
- Player cannot rate themselves.
- One rating per rated player per match.
- Hide individual rater identity by default.
- Require minimum sample size before showing public averages.
- Apply outlier resistance.
- Reduce influence of suspicious reciprocal rating rings.

### Verified Rating Update

Use peer scores, organizer rating, opponent strength, and match results carefully.

Do not rely only on goals.

A simple initial model:

```text
new_rating = old_rating + K * (observed_score - expected_score)
```

Observed score may combine:

- Skill peer rating
- Organizer rating
- Team result
- Match difficulty

Position-specific detailed metrics are optional future work.

---

## 17. MVP Statistics

Track automatically or with low effort:

- Matches played
- Wins
- Draws
- Losses
- Win rate
- Goals, if confirmed
- MVP awards
- Attendance rate
- No-show rate
- Reliability score
- Sportsmanship score
- Would play again percentage
- Favorite venue
- Preferred position
- Current form

Do not make assists, tackles, pass completion, or interceptions mandatory.

---

## 18. MVP Voting

### match_mvp_votes

```text
id
match_id
voter_player_id
nominee_player_id
created_at
```

Rules:

- Only attended players may vote.
- No self-vote, unless product chooses to allow it.
- One vote per player.
- Winner determined after voting window closes.
- Tie resolved by organizer vote or shared MVP.

---

## 19. Payments

### payment_intents

```text
id
user_id
booking_id
match_id
provider
amount
currency
status
provider_reference
expires_at
created_at
updated_at
```

### Payment Statuses

- CREATED
- PENDING
- SUCCESS
- FAILED
- CANCELLED
- REFUNDED
- PARTIALLY_REFUNDED

### Match Payment Rules

- APPROVED_UNPAID may reserve a slot for a limited time.
- Payment timeout releases slot.
- Organizer may sponsor or waive payment.
- Refund depends on cancellation policy.
- Venue or organizer cancellation triggers full refund where applicable.

### Kenya Integrations

Likely providers:

- M-Pesa STK Push
- Card gateway
- Wallet balance later

Use provider webhooks and idempotency keys.

---

## 20. Community and Social Graph

### friendships

```text
requester_id
addressee_id
status
created_at
updated_at
```

### follows

```text
follower_id
followed_entity_type
followed_entity_id
created_at
```

### activity_feed

Generate activities from domain events:

- Match joined
- Match completed
- Team won
- Achievement unlocked
- Tournament opened
- Venue posted availability

Avoid storing feed text only. Store structured event type and payload.

---

## 21. Teams

### teams

```text
id
owner_id
name
logo_url
city
home_venue_id
visibility
skill_level
created_at
updated_at
```

### team_members

```text
team_id
player_id
role
status
shirt_number
joined_at
```

Roles:

- OWNER
- MANAGER
- CAPTAIN
- PLAYER

---

## 22. Leagues and Tournaments

### competitions

```text
id
organizer_id
name
type
format
registration_open_at
registration_close_at
start_at
end_at
status
rules_json
```

### Competition Rules

May include:

- Minimum squad size
- Maximum squad size
- Required goalkeeper
- Maximum advanced players
- Age restrictions
- Gender category
- Registration fee
- Match rules
- Discipline rules

### Official Match Statistics

For organized competition only, allow:

- Goals
- Assists
- Yellow cards
- Red cards
- Referee notes
- Lineups
- Substitutions
- MVP

---

## 23. Notifications

### notification_types

- MATCH_RECOMMENDATION
- POSITION_NEEDED
- FRIEND_JOINED_MATCH
- BOOKING_CONFIRMED
- PAYMENT_PENDING
- PAYMENT_SUCCESS
- MATCH_REMINDER
- CHECKIN_OPEN
- TEAM_ASSIGNED
- MATCH_UPDATED
- WAITLIST_PROMOTED
- SCORE_CONFIRMATION
- RATING_REQUEST
- ACHIEVEMENT_UNLOCKED

### Rules

- Use user preferences.
- Suppress duplicates.
- Rate-limit promotional notifications.
- Position-needed alerts should target only relevant players.
- Reminder schedule should be configurable.

Channels:

- Push
- SMS
- Email
- WhatsApp later

---

## 24. Authorization

Roles:

- PLAYER
- ORGANIZER
- VENUE_STAFF
- VENUE_OWNER
- REFEREE
- COMPETITION_ADMIN
- PLATFORM_ADMIN

Rules:

- Only organizer can modify match details.
- Venue owner can manage only owned venues.
- Venue staff can verify check-ins for assigned venues.
- Referee can record official competition events.
- Admin actions must be audited.

---

## 25. Audit and Moderation

### audit_logs

```text
id
actor_id
action
entity_type
entity_id
before_json
after_json
ip_address
created_at
```

Track:

- Match changes
- Participant removal
- Score changes
- Rating moderation
- Refunds
- Reliability overrides
- Suspensions

### Reports

Users may report:

- Player misconduct
- Fake profile
- Abusive organizer
- Unsafe venue
- Incorrect score
- Payment issue

---

## 26. Key Events

Publish domain events such as:

```text
UserRegistered
PlayerProfileCompleted
MatchPublished
PlayerJoinRequested
PlayerJoinedMatch
PlayerWaitlisted
PaymentSucceeded
BookingConfirmed
CheckInCompleted
MatchCompleted
ScoreSubmitted
ScoreConfirmed
RatingSubmitted
ReliabilityUpdated
TeamsBalanced
AchievementUnlocked
```

Use an outbox table for reliable delivery.

---

## 27. Background Jobs

Use BullMQ for:

- Expiring booking holds
- Expiring unpaid match slots
- Match reminders
- Check-in opening
- No-show evaluation
- Score confirmation timeout
- Rating request notifications
- Reliability recalculation
- Team rebalance
- Recommendation refresh
- Push notification delivery

---

## 28. Suggested APIs

### Auth

```http
POST /auth/register
POST /auth/login
POST /auth/verify-otp
POST /auth/refresh
```

### Profile

```http
GET /me
PATCH /me/profile
PATCH /me/football-profile
GET /players/:id
```

### Home

```http
GET /home
GET /home/play-tonight
```

### Venues

```http
GET /venues
GET /venues/:id
GET /venues/:id/availability
POST /venues/:id/favorite
DELETE /venues/:id/favorite
```

### Bookings

```http
POST /bookings/hold
POST /bookings/:id/pay
POST /bookings/:id/confirm
POST /bookings/:id/cancel
GET /bookings/:id
```

### Matches

```http
GET /matches
GET /matches/recommended
GET /matches/:id
POST /matches
PATCH /matches/:id
POST /matches/:id/publish
POST /matches/:id/join
POST /matches/:id/leave
POST /matches/:id/waitlist
POST /matches/:id/check-in
POST /matches/:id/complete
POST /matches/:id/score
POST /matches/:id/confirm-score
POST /matches/:id/ratings
GET /matches/:id/team-balance
POST /matches/:id/rebalance
```

---

## 29. Database Integrity Rules

Use unique and exclusion constraints where possible.

Examples:

- One participant record per player per match
- One rating per rater-rated player-match tuple
- One booking reference per booking
- Prevent overlapping confirmed bookings for same pitch
- Prevent multiple active holds for same slot and pitch
- One MVP vote per voter per match

Use soft deletes only where history matters.

---

## 30. Security

- Hash passwords securely.
- Encrypt sensitive payment references where necessary.
- Validate webhook signatures.
- Use idempotency keys for payment and join flows.
- Rate-limit login, OTP, join, review, and report endpoints.
- Use signed media URLs.
- Prevent location leakage by reducing precision on public profiles.
- Audit admin overrides.

---

## 31. MVP Scope Recommendation

### Phase 1

- Authentication
- Player profile
- Position and self-declared level
- Venue directory
- Availability
- Booking
- Match creation
- Join match
- Match recommendations
- Payments
- Notifications

### Phase 2

- Team balancing
- Check-in
- Reliability
- Post-match score
- Player ratings
- Goals
- MVP

### Phase 3

- Teams
- Community feed
- Leagues
- Tournaments
- Referee tools
- Official statistics

### Phase 4

- Advanced recommendations
- Video stats
- Venue analytics
- Dynamic pricing
- Subscriptions
- Sponsorships

---

## 32. Final Backend Principle

The backend may be sophisticated, but the user experience must remain simple.

Use position and skill to improve:

- Recommendations
- Position filling
- Team balancing
- Invitations
- Competition eligibility

Do not use them as rigid barriers by default.

Use reliability and attendance as stronger trust signals than detailed match statistics.

For casual football:

- Do not require live stat entry.
- Do not require assists.
- Do not require event-by-event scoring.
- Record score after the match.
- Confirm participation.
- Collect lightweight peer feedback.
- Update trust and skill gradually.

The key product rule is:

> Position is a preference, skill is provisional and evolving, and reliability is earned through behavior.
