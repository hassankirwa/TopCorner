# TopCorner — Mobile App

React Native (Expo) frontend for TopCorner — "how can I play football today?" Discover matches, join them, book turfs, and build a football identity. Built from the [TOPCORNER Claude Design guide](./DESIGN_GUIDE.md): dark-first premium theme with an electric-lime accent, the match as the hero object, and one clear primary action per screen.

Currently runs on **mock data** (`src/data/mock.ts`); the backend (the NestJS API in `../`) is wired in next.

## Stack

Expo SDK 57 · React Native 0.86 · Expo Router (file-based) · TypeScript · `@expo/vector-icons` (Ionicons). Styling is plain `StyleSheet` driven by a token system — no CSS/NativeWind.

## Run

```bash
pnpm install
pnpm start          # then press i / a, or scan the QR with Expo Go
# or target one platform:
pnpm ios            # pnpm android · pnpm web
```

## Structure

```
src/
  app/                     # Expo Router routes
    _layout.tsx            # root Stack + providers + status bar
    (tabs)/                # 5-tab shell + floating create button
      _layout.tsx          # Home · Matches · Explore · Community · Me
      index.tsx            # Home — Play Tonight hero, quick actions, carousels
      matches.tsx explore.tsx community.tsx me.tsx
    match/[id].tsx         # match detail with sticky join bar
  components/
    ui/                    # Text, Card, Button, Badge, Avatar, Chip, Screen, SectionHeader
    match/ venue/ home/    # domain components (MatchCard, PlayTonightCard, VenueCard, TopBar…)
  data/                    # types.ts + mock.ts (Nairobi/KES sample data)
  lib/labels.ts            # position/skill/format label + KES helpers
  theme/                   # tokens.ts (palette, spacing, radius, type) + useAppTheme()
```

## Design system

All color, spacing, radius, and typography live in `src/theme/tokens.ts`. Both a dark
(default) and light palette are defined; `useAppTheme()` returns the active one from the
device color scheme. Brand: charcoal `#0a0c0b` + lime `#c8ff3c`; green = available/confirmed,
amber = pending, red = destructive.

## Wiring up the backend (next)

The UI reads from `src/data/mock.ts` today. To connect the API:

1. Add an API client + config (base URL from `../.env`, auth token storage).
2. Replace the mock imports with data hooks (e.g. React Query) exposing the same
   `Match` / `Venue` / `CurrentUser` shapes already defined in `src/data/types.ts`.
3. Generate types from the backend (Prisma/OpenAPI) to replace the hand-written types.

Because screens consume typed domain objects rather than raw responses, swapping the
data source shouldn't touch the presentation layer.
