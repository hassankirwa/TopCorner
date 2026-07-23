# TOPCORNER — Claude Design Sharpening Guide

> Synced from the TopCorner Claude Design project ("Football Turf Booking App").
> This is the design source of truth the mobile app is built from.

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

The home screen must feel personal. Use: greeting, current context, one strong primary recommendation, relevant matches, nearby venues, friends playing, upcoming commitments, progress or achievements. Avoid opening with a grid of equal-weight menu icons.

Better: one hero action (**Play Tonight**), a few quick actions beneath it, personalized recommendations in sections.

### 3.2 The match is the hero object

Prioritize: (1) finding a suitable match, (2) joining a match, (3) booking a turf, (4) creating a match, (5) inviting friends.

### 3.3 Progressive disclosure

Show only what is necessary for the current decision. Detailed information belongs on the detail page.

- Venue card: name, distance, next available time, price, rating
- Match card: format, venue, time, skill level, remaining positions, price
- Profile card: position, level, reliability, matches played

### 3.4 Strong visual hierarchy

Every screen must have one primary action, one clear headline, one obvious current state, and supporting information below.

### 3.5 Calm, premium spacing

Large rounded cards, clear typography, minimal borders, soft elevation, strong accent color, large tap targets, consistent iconography, football photography used selectively.

### 3.6 Football-native language

Use: Play tonight · Needs one midfielder · Match full · Your position is available · Team balance looks good · Join waitlist · Match confirmed · Check in · Would play again.

---

## 4. Information Architecture

### Bottom Navigation (five tabs)

1. **Home** 2. **Matches** 3. **Explore** 4. **Community** 5. **Me**

A floating create button can be used for: create match, book turf, create team, invite friends, create competition. Notifications stay in the top bar.

---

## 5. Home Screen

**Top bar:** user avatar, greeting, current city/area, notification bell.

**Personalized hero card — Play Tonight:**

```
Play Tonight
7v7 · Intermediate · 8:00 PM
GreenPark Arena · 3.2 km away
Needs 1 midfielder
KES 600            [Join Match]  View Details
```

Generated from: preferred position, skill level, distance, schedule compatibility, venue preference, friends already playing, current squad needs, reliability eligibility.

**Quick actions** (no more than four): Find Match, Book Turf, Create Match, Competitions.

**Recommended matches:** horizontally scrollable cards — title, format, venue, date/time, skill, remaining slots, position need, price per player, join button.

**Nearby turfs:** hero image, venue name, distance, rating, next available time, starting price, favorite icon.

**Friends playing · Upcoming · Achievements/Progress** (matches played, reliability streak, MVP count — don't make statistics the center of the home screen).

---

## 6. Matches Module

Tabs: For You · Open Matches · My Matches · Create Match.

**Match card:** name, format (5v5/7v7/11v11), venue, date/time, skill, intensity, price, remaining slots, missing position, friend avatars, join status.

**Filters:** distance, date, time, skill, format, price, position needed, intensity, friends playing, venue type.

**Match detail:** header (name, venue, time, format, price, organizer, share, save); participation state (Join / Request / Waitlist / Joined / Payment Pending / Check-in); position needs (grouped GK/DEF/MID/ATT/Flex slots); players (position, skill, reliability, friend status); team balance (Balanced / Slightly uneven / Organizer review — never expose the algorithm); rules, venue details, chat, payment, organizer, cancellation policy, check-in.

---

## 7. Explore Module

Tabs: Venues · Players · Teams · Academies · Leagues · Coaches.

**Venue detail:** hero media, name, location, distance, rating, favorite, share; tabs Overview / Book / Matches / Community / Reviews. Overview lists amenities with icons (parking, floodlights, changing rooms, showers, toilets, security, café, Wi-Fi, surface type, pitch sizes, hours, map, gallery, house rules). Book: date selector, pitch selector, available slots (disabled when unavailable), price, duration, add-ons, payment.

---

## 8. Match Creation Flow (step-by-step wizard)

1. Match intent (Casual / Balanced / Competitive / Training / Private)
2. Venue (existing / already booked / request booking)
3. Date and time
4. Match format (5v5 / 6v6 / 7v7 / 8v8 / 11v11 / Custom)
5. Player capacity (total, subs, minimum)
6. Skill rule (Open / Beginner / Intermediate / Advanced / Balanced / Organizer approval)
7. Position mode (Open / Preferred / Strict / Captain decides / Auto balancing) — default **Preferred**
8. Pricing (Free / Split venue cost / Fixed fee / Organizer pays)
9. Visibility (Public / Friends only / Team only / Invite only)
10. Review and publish

---

## 9. Registration and Onboarding

Short and progressive. Required at signup: name, phone/email, password or OTP, location. Football profile: primary position, secondary position, skill level, preferred foot, preferred format, availability. Position is a preference, not a permanent restriction; skill level is provisional until enough match history exists.

Position groups: Goalkeeper · Defender · Midfielder · Winger · Striker · Flexible.

---

## 10. Player Profile

Communicate football identity and trust. Sections: avatar/cover, name, primary/secondary positions, skill level, verified rating, reliability, sportsmanship, matches played, wins, goals, MVP awards, teams, favorite venues, availability, achievements, reviews.

Do **not** require casual stats like assists, pass completion, tackles, interceptions, shots on target, possession, heat maps. Emphasize reliability, attendance rate, no-show rate, sportsmanship, would-play-again, skill, position, match history.

---

## 11. Post-Match Experience

No live in-match stat entry for casual play.

1. Match completion (Completed / Cancelled / Walkover / Abandoned)
2. Final score (Team A / Team B only)
3. Player confirmation (confirm score, report issue, confirm attendance)
4. Optional goal entry (must reconcile with score before locking)
5. Lightweight rating (skill, teamwork, sportsmanship, would-play-again)
6. System updates (match played, W/L/D, attendance, reliability, no-show, goals, MVP, rating confidence, sportsmanship)

Assists only for organized leagues, tournaments, refereed matches, or matches with an official scorer.

---

## 12. Community Module

Feels like football activity, not a generic social network. Feed: match joined, match/team result, new achievement, new tournament, venue announcement, friend invitation, team recruitment, "need one player", MVP result. Actions: like, comment, share, join, invite, follow.

---

## 13. Notifications

Contextual and selective: a nearby match needs your position; a favorite venue has availability; a friend joined; a match at your level is open; payment pending; match starts soon; check-in available; team assignment published; score confirmation required; organizer changed the match; a waitlist slot opened. Do not send every match to every user.

---

## 14. Visual Direction

Premium dark football theme (readable and clean), plus a light mode.

- Deep black/charcoal background · lime/electric-green accent · warm neutral secondary text · white primary text
- Green = active/success/available/confirmed · amber = pending · red = destructive/unavailable
- Typography: strong display heading, clean sans body, large numbers for score/rating/price/countdown
- Cards: rounded corners, minimal borders, soft/tonal elevation, avoid excessive nested cards
- Motion: subtle for tab transitions, booking confirmation, join success, countdown, slot selection, check-in — nothing that slows down booking or joining

---

## 17. Final Product Direction

> A premium football companion that helps players discover where to play, join the right match, book the right turf, meet the right people, and build a trusted football identity.

The experience must remain simple even if the backend is sophisticated. The user should never feel the complexity of matchmaking, team balancing, reliability scoring, or recommendation logic — only clear recommendations, fair teams, available slots, and confident actions.
