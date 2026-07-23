# TOPCORNER — Claude Design Sharpening Guide

## 1. Purpose

This document guides the redesign of the current TOPCORNER concept into a premium, modern football experience inspired by the strongest interaction patterns from Playtomic, Strava, Spotify, Airbnb, and EA Sports FC.

The product must not feel like a generic turf-booking application. It should feel like a football operating system where users can discover where to play, find suitable matches, book venues, connect with players, build teams, manage leagues, and grow a trusted football identity.

The central product idea is:

> TOPCORNER helps a player answer one question quickly: **How can I play football today?**

The primary object in the experience is not only the venue or pitch. It is the **football experience**, especially the match.

---

## 2. Product Positioning

TOPCORNER should combine:

- **Playtomic** for venue discovery, booking, calendars, availability, filters, and clean court-detail flows.
- **Spotify** for a personalized home screen driven by recommendations instead of menus.
- **Strava** for activity, community, player identity, reliability, achievements, and social proof.
- **Airbnb** for progressive forms, calm layouts, large cards, map discovery, and low-friction booking.
- **EA Sports FC** for player identity, positions, ratings, badges, teams, and football culture.

TOPCORNER should not copy any one product literally. It should borrow proven interaction patterns and adapt them to casual, competitive, social, and organized football.

---

## 3. Core Design Principles

### 3.1 Design around the player, not around menus

The home screen must feel personal.

Use:

- Greeting
- Current context
- One strong primary recommendation
- Relevant matches
- Nearby venues
- Friends playing
- Upcoming commitments
- Progress or achievements

Avoid opening with a grid of equal-weight menu icons.

Bad:

- Book Turf
- Join Match
- Create Team
- Tournament
- Players
- News
- Academy
- Coaches

Better:

- One hero action: **Play Tonight**
- A few quick actions beneath it with beautiful classic icons
- Personalized recommendations in sections

### 3.2 The match is the hero object

A user may care more about joining a good match than booking an empty turf.

The interface should prioritize:

1. Finding a suitable match
2. Joining a match
3. Booking a turf
4. Creating a match
5. Inviting friends

### 3.3 Progressive disclosure

Do not place all information on the first screen.

Show only what is necessary for the current decision.

Examples:

- Venue card: name, distance, next available time, price, rating
- Match card: format, venue, time, skill level, remaining positions, price
- Profile card: position, level, reliability, matches played

Detailed information belongs on the detail page.

### 3.4 Strong visual hierarchy

Every screen must have:

- One primary action
- One clear headline
- One obvious current state
- Supporting information below

Avoid giving every button, badge, card, and section the same prominence.

### 3.5 Calm, premium spacing

Use generous white space or dark-space rhythm.

Recommended visual language:

- Large rounded cards
- Clear typography
- Minimal borders
- Soft elevation
- Strong accent color
- Large tap targets
- Consistent iconography
- Football photography used selectively

### 3.6 Football-native language

Use language such as:

- Play tonight
- Needs one midfielder
- Match full
- Your position is available
- Team balance looks good
- Join waitlist
- Match confirmed
- Check in
- Would play again

Avoid generic marketplace language where football-specific language is clearer.

---

## 4. Recommended Information Architecture

### Bottom Navigation

Use five primary tabs:

1. **Home**
2. **Matches**
3. **Explore**
4. **Community**
5. **Me**

A floating create button can be used for:

- Create match
- Book turf
- Create team
- Invite friends
- Create competition

Do not overload bottom navigation with notifications. Notifications should remain in the top bar.

---

## 5. Home Screen

### Purpose

The home screen should immediately tell the player what they can do next.

### Structure

#### Top Bar

- User avatar
- Greeting
- Current city or area
- Notification bell

#### Personalized Hero Card

Example:

**Play Tonight**

7v7 · Intermediate · 8:00 PM  
GreenPark Arena · 3.2 km away  
Needs 1 midfielder  
KES 600

Primary button: **Join Match**

Secondary action: **View Details**

This card should be generated from:

- Preferred position
- Skill level
- Distance
- Schedule compatibility
- Venue preference
- Friends already playing
- Current squad needs
- Reliability eligibility

#### Quick Actions

Use no more than four:

- Find Match
- Book Turf
- Create Match
- Competitions

#### Recommended Matches

Horizontally scrollable cards or compact vertical cards.

Each card should show:

- Match title
- Format
- Venue
- Date and time
- Skill level
- Remaining slots
- Position need
- Price per player
- Join button

#### Nearby Turfs

Show:

- Hero image
- Venue name
- Distance
- Rating
- Next available time
- Starting price
- Favorite icon

#### Friends Playing

Show people or teams the user knows who are joining nearby matches.

#### Upcoming

If the player has a booking or match, show it prominently with:

- Countdown
- Venue
- Time
- Check-in status
- Directions
- Chat

#### Achievements or Progress

Use simple, low-maintenance metrics:

- Matches played
- Reliability streak
- MVP count
- Win streak
- First match
- Ten-match badge

Do not make statistics the center of the home screen.

---

## 6. Matches Module

### Tabs

- For You
- Open Matches
- My Matches
- Create Match

### Match Card

Show:

- Match name
- 5v5, 7v7, 11v11
- Venue
- Date and time
- Skill level
- Competitive intensity
- Price
- Remaining slots
- Missing position
- Friend avatars
- Join status

Example:

**Wednesday Night Football**  
7v7 · Intermediate  
Westlands Arena · Today, 8:00 PM  
Needs 1 defender  
KES 700

### Filters

- Distance
- Date
- Time
- Skill level
- Match format
- Price
- Position needed
- Competitive intensity
- Friends playing
- Venue type

### Match Detail Screen

#### Header

- Match name
- Venue
- Time
- Format
- Price
- Organizer
- Share
- Save

#### Participation State

- Join Match
- Request to Join
- Join Waitlist
- Already Joined
- Payment Pending
- Check-in Available

#### Position Needs

Show simple grouped slots:

- Goalkeeper
- Defender
- Midfielder
- Attacker
- Flexible

Avoid forcing detailed eleven-a-side positions for all casual formats because here we could have even 5 aside etc.

#### Players

- Joined players
- Position
- Skill level
- Reliability
- Friend status

#### Team Balance

Before the match, show a simple balance indicator:

- Balanced
- Slightly uneven
- Organizer review needed

Do not expose a complex algorithm to the user.

#### Other Sections

- Rules
- Venue details
- Match chat
- Payment status
- Organizer information
- Cancellation policy
- Check-in instructions

---

## 7. Explore Module

### Tabs

- Venues
- Players
- Teams
- Academies
- Leagues
- Coaches

### Venue Search

Top structure:

- Search field
- Map toggle
- Around me
- Favorites
- Filters

### Venue Detail

#### Header

- Hero media
- Venue name
- Location
- Distance
- Rating
- Favorite
- Share

#### Tabs

- Overview
- Book
- Matches
- Community
- Reviews

#### Overview

- Description
- Amenities
- Parking
- Floodlights
- Changing rooms
- Showers
- Toilets
- Security
- Café
- Wi-Fi
- Surface type
- Pitch sizes
- Opening hours
- Map
- Gallery
- House rules
(icons included with each ammenity)

#### Book

- Date selector
- Pitch selector
- Available time slots
- Disabled unavailable slots
- Price
- Duration
- Add-ons
- Payment

#### Matches

- Open matches at the venue
- Create match here

#### Community

- Regular players
- Top reliable players
- Recent matches
- Venue clubs or groups

---

## 8. Match Creation Flow

Use a step-by-step wizard, not a long form.

### Step 1 — Match Intent

- Casual
- Balanced
- Competitive
- Training
- Private group

### Step 2 — Venue

- Existing venue
- Already booked pitch
- Request venue booking

### Step 3 — Date and Time

- Date
- Start time
- Duration

### Step 4 — Match Format

- 5v5
- 6v6
- 7v7
- 8v8
- 11v11
- Custom

### Step 5 — Player Capacity

- Total players
- Substitutes
- Minimum players required

### Step 6 — Skill Rule

- Open to all
- Beginner friendly
- Intermediate
- Advanced
- Balanced skill
- Organizer approval

### Step 7 — Position Mode

- Open
- Preferred
- Strict
- Captain decides
- Automatic balancing

Default should be **Preferred**.

### Step 8 — Pricing

- Free
- Split venue cost
- Fixed fee per player
- Organizer pays

### Step 9 — Visibility

- Public
- Friends only
- Team only
- Invite only

### Step 10 — Review and Publish

Show a clean summary before publishing.

---

## 9. Registration and Onboarding

Registration should be short and progressive.

### Required at signup

- Name
- Phone or email
- Password or OTP
- Location

### Football profile setup

- Primary position
- Secondary position
- Skill level
- Preferred foot
- Preferred match format
- Typical availability

Position should be treated as a preference, not a permanent restriction.

Skill level should be labeled as provisional or self-declared until enough match history exists.

### Suggested position groups

- Goalkeeper
- Defender
- Midfielder
- Winger
- Striker
- Flexible

Detailed positions can be added later in the profile.

---

## 10. Player Profile

The profile should communicate football identity and trust.

### Core profile sections

- Avatar and cover
- Name
- Primary position
- Secondary positions
- Skill level
- Verified rating
- Reliability
- Sportsmanship
- Matches played
- Wins
- Goals
- MVP awards
- Teams
- Favorite venues
- Availability
- Achievements
- Reviews

### Metrics to avoid as mandatory casual-football stats

Do not require:

- Assists
- Pass completion
- Tackles
- Interceptions
- Shots on target
- Possession
- Heat maps

These require a dedicated scorer, referee, video analysis, or sensors and are too burdensome for casual play.

### Recommended profile emphasis

- Reliability
- Attendance rate
- No-show rate
- Sportsmanship
- Would play again
- Skill level
- Position
- Match history

---

## 11. Post-Match Experience

No one should be expected to record detailed events during casual play.

### Recommended flow

#### Step 1 — Match Completion

Organizer selects:

- Completed
- Cancelled
- Walkover
- Abandoned

#### Step 2 — Final Score

Organizer enters only:

- Team A score
- Team B score

#### Step 3 — Player Confirmation

Players receive:

- Confirm score
- Report issue
- Confirm attendance

#### Step 4 — Optional Goal Entry

Goals may be entered after the match by:

- Organizer
- Team captain
- Players entering their own goals

The total must reconcile with the match score before being locked.

#### Step 5 — Lightweight Rating

Each player can answer:

- Skill
- Teamwork
- Sportsmanship
- Would you play with this player again?

Keep this fast.

#### Step 6 — System Updates

Automatically update:

- Match played
- Win, loss, or draw
- Attendance
- Reliability
- No-show status
- Late cancellation
- Goals, if confirmed
- MVP, if voted
- Skill rating confidence
- Sportsmanship score

### Assists

Assists should not be a required casual-match statistic.

They may be enabled only for:

- Organized leagues
- Tournaments
- Matches with a referee
- Matches with an official scorer
- Matches with video analysis

---

## 12. Community Module

The community experience should feel like football activity, not a generic social network.

### Feed content

- Match joined
- Match result
- Team result
- New achievement
- New tournament
- Venue announcement
- Friend invitation
- Team recruitment
- Need one player
- MVP result

### Community actions

- Like
- Comment
- Share
- Join
- Invite
- Follow

Avoid turning the feed into an unmoderated general-purpose posting platform in the MVP.

---

## 13. Notifications

Notifications must be contextual and selective.

Recommended notification types:

- A nearby match needs your position
- A favorite venue has availability
- A friend joined a match
- A match at your level is open
- Your payment is pending
- Your match starts soon
- Check-in is available
- Team assignment published
- Score confirmation required
- Organizer changed the match
- A waitlist slot opened

Do not send every match to every user.

---

## 14. Visual Direction

### Theme

The design may use a premium dark football theme, but it must remain readable and clean. but also have light mode

Suggested system:

- Deep black or charcoal background
- Lime or electric green accent
- Warm neutral secondary text
- White primary text
- Green used for active, success, available, and confirmed states
- Amber for pending
- Red only for destructive or unavailable states

### Typography

Use:

- Strong display heading
- Clean sans-serif body
- Large numbers for score, rating, price, and countdown

### Card Style

- Rounded corners
- Minimal borders
- Soft shadow or tonal elevation
- Clear content groups
- Avoid excessive nested cards

### Motion

Use subtle motion for:

- Tab transitions
- Booking confirmation
- Join success
- Match countdown
- Slot selection
- Check-in confirmation

Avoid decorative animation that slows down booking or joining.

---

## 15. Key Wireframes

### Home

```text
┌─────────────────────────────┐
│ Avatar   Good evening Hassan│  Bell
│ Nairobi · Westlands         │
├─────────────────────────────┤
│ PLAY TONIGHT                │
│ 7v7 · Intermediate          │
│ GreenPark Arena · 8:00 PM   │
│ Needs 1 Midfielder          │
│ KES 600          Join Match │
├─────────────────────────────┤
│ Find Match  Book  Create  Cup│
├─────────────────────────────┤
│ Recommended Matches         │
│ [Match card]                │
│ [Match card]                │
├─────────────────────────────┤
│ Nearby Turfs                │
│ [Venue card] [Venue card]   │
├─────────────────────────────┤
│ Friends Playing             │
│ [Avatar] [Avatar] [Avatar]  │
├─────────────────────────────┤
│ Home Matches Explore Community Me │
└─────────────────────────────┘
```

### Match Detail

```text
┌─────────────────────────────┐
│ Wednesday Night Football    │
│ 7v7 · Intermediate          │
│ Westlands Arena · 8:00 PM   │
│ KES 700                     │
├─────────────────────────────┤
│ Position Needs              │
│ GK 1/1  DEF 1/2  MID 2/3   │
│ ATT 2/2                     │
├─────────────────────────────┤
│ Players                     │
│ [avatars and positions]     │
├─────────────────────────────┤
│ Team balance: Good          │
├─────────────────────────────┤
│ Venue · Rules · Chat        │
├─────────────────────────────┤
│            Join Match       │
└─────────────────────────────┘
```

### Venue Booking

```text
┌─────────────────────────────┐
│ Hero Image                  │
│ GreenPark Arena       ♡     │
│ Westlands · 3.2 km          │
├─────────────────────────────┤
│ Overview Book Matches Reviews│
├─────────────────────────────┤
│ Date selector               │
│ Pitch selector              │
│ 18:00  19:00  20:00  21:00 │
│         unavailable disabled│
├─────────────────────────────┤
│ KES 5,000 · 60 minutes      │
│              Continue       │
└─────────────────────────────┘
```

---

## 16. What Claude Design Should Improve in the Existing Concept

Claude Design should sharpen the current TOPCORNER design by applying the following changes:

1. Reduce equal-weight menu grids.
2. Make the home screen personalized.
3. Introduce one strong Play Tonight recommendation.
4. Separate Matches and Explore clearly.
5. Use progressive disclosure.
6. Simplify cards.
7. Reduce visual density.
8. Strengthen typography hierarchy.
9. Make venue booking flow closer to Playtomic.
10. Make match joining and team balancing uniquely TOPCORNER.
11. Make profile trust-focused, not statistics-heavy.
12. Remove assists as a required casual statistic.
13. Avoid live in-match stat entry for casual matches.
14. Add lightweight post-match confirmation.
15. Make reliability and attendance first-class metrics.
16. Add contextual notifications.
17. Use position and skill level to personalize recommendations.
18. Treat skill level as evolving and provisional.
19. Keep position as a preference by default.
20. Make every major screen have one obvious primary action.

---

## 17. Final Product Direction

TOPCORNER should feel like:

> A premium football companion that helps players discover where to play, join the right match, book the right turf, meet the right people, and build a trusted football identity.

The experience must remain simple even if the backend is sophisticated.

The user should never feel the complexity of matchmaking, team balancing, reliability scoring, or recommendation logic. They should only see clear recommendations, fair teams, available slots, and confident actions.
