/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiFetch } from '@/api/client';
import * as adapt from '@/api/adapters';

/** Home aggregate: hero, recommended carousel, next game. */
export function useHome() {
  return useQuery({
    queryKey: ['home'],
    queryFn: async () => {
      const d = await apiFetch<any>('/home');
      return {
        playTonight: d?.playTonight ? adapt.toMatch(d.playTonight) : null,
        recommended: ((d?.recommended as any[]) ?? []).map(adapt.toMatch),
        nextGame: d?.upcomingMatches?.[0] ? adapt.toNextGame(d.upcomingMatches[0]) : null,
      };
    },
  });
}

export function useVenues() {
  return useQuery({
    queryKey: ['venues'],
    queryFn: async () => {
      const d = await apiFetch<any>('/venues');
      return ((d?.items as any[]) ?? []).map(adapt.toVenue);
    },
  });
}

export function useVenue(id: string) {
  return useQuery({
    queryKey: ['venue', id],
    enabled: !!id,
    queryFn: async () => adapt.toVenue(await apiFetch<any>(`/venues/${id}`)),
  });
}

export interface Slot {
  pitchId: string;
  pitchName: string;
  startAt: string;
  endAt: string;
  price: number;
  currency: string;
  dynamicPricing: 'PEAK' | 'LAST_MINUTE' | null;
}

/** date = YYYY-MM-DD (venue-local). */
export function useAvailability(venueId: string, date: string) {
  return useQuery({
    queryKey: ['availability', venueId, date],
    enabled: !!venueId && !!date,
    queryFn: () => apiFetch<Slot[]>(`/venues/${venueId}/availability?date=${date}`),
  });
}

export function useHoldBooking() {
  return useMutation({
    mutationFn: (b: { pitchId: string; startAt: string; endAt: string }) =>
      apiFetch<any>('/bookings/hold', { method: 'POST', body: b }),
  });
}

export function usePayBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (bookingId: string) =>
      apiFetch<any>(`/bookings/${bookingId}/pay`, { method: 'POST', body: { channel: 'card' } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['availability'] }),
  });
}

/** Chip label ("5-a-side") → backend Match.format string ("5v5"). */
const FORMAT_QUERY: Record<string, string> = {
  '5-a-side': '5v5',
  '7-a-side': '7v7',
  '9-a-side': '9v9',
  '11-a-side': '11v11',
};

export function useMatches(chip?: string) {
  const format = chip ? FORMAT_QUERY[chip] : undefined;
  return useQuery({
    queryKey: ['matches', format ?? 'all'],
    queryFn: async () => {
      const qs = format ? `&format=${encodeURIComponent(format)}` : '';
      const d = await apiFetch<any>(`/matches?joinable=true${qs}`);
      return ((d?.items as any[]) ?? []).map(adapt.toMatch);
    },
  });
}

export function useMatch(id: string) {
  return useQuery({
    queryKey: ['match', id],
    enabled: !!id,
    queryFn: async () => adapt.toMatch(await apiFetch<any>(`/matches/${id}`)),
  });
}

export function useMatchesByVenue(venueId: string) {
  return useQuery({
    queryKey: ['matches', 'venue', venueId],
    enabled: !!venueId,
    queryFn: async () => {
      const d = await apiFetch<any>(`/matches?joinable=true&venueId=${venueId}`);
      return ((d?.items as any[]) ?? []).map(adapt.toMatch);
    },
  });
}

export function useCompetitions() {
  return useQuery({
    queryKey: ['competitions'],
    queryFn: async () => {
      const d = await apiFetch<any>('/competitions');
      return ((d?.items as any[]) ?? []).map(adapt.toTournament);
    },
  });
}

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      const me = await apiFetch<any>('/me');
      let stats: any;
      try {
        stats = await apiFetch<any>(`/players/${me.id}/stats`);
      } catch {
        /* stats optional */
      }
      return adapt.toCurrentUser(me, stats);
    },
  });
}

export interface JoinOutcome {
  result: string;
  assignedPositionGroup?: string | null;
  waitlistPosition?: number | null;
  warnings?: string[];
  payment?: { required: boolean; authorizationUrl?: string; paymentIntentId?: string };
}

export function useJoinMatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, positionGroup }: { id: string; positionGroup?: string }) =>
      apiFetch<JoinOutcome>(`/matches/${id}/join`, {
        method: 'POST',
        body: positionGroup ? { positionGroup } : {},
      }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['match', vars.id] });
      qc.invalidateQueries({ queryKey: ['matches'] });
      qc.invalidateQueries({ queryKey: ['home'] });
    },
  });
}
