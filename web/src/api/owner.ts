import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiFetch } from './client';
import type {
  AvailabilityRule,
  AvailabilityRulePayload,
  Blackout,
  BlackoutPayload,
  Pitch,
  PitchPayload,
  Venue,
  VenuePayload,
} from './types';

export interface VenueSummary {
  monthToDate: {
    bookings: number;
    grossRevenue: number;
    estimatedOwnerShare: number | null;
    payoutConfigured: boolean;
  };
  upcomingMatches: number;
  upcomingBookings: { id: string; pitch: string; startAt: string; endAt: string; status: string; total: number | string }[];
}

export interface VenueBooking {
  id: string;
  bookingReference: string;
  pitch: string;
  player: string;
  playerPhone?: string | null;
  startAt: string;
  endAt: string;
  status: string;
  total: number | string;
}
interface Paginated<T> {
  items: T[];
  total: number;
}

const KEY = ['owner', 'venues'];

export function useMyVenues() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => apiFetch<Venue[]>('/venues/mine'),
  });
}

export function useVenue(id: string | undefined) {
  return useQuery({
    queryKey: ['venue', id],
    queryFn: () => apiFetch<Venue>(`/venues/${id}`),
    enabled: !!id,
  });
}

export function useCreateVenue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: VenuePayload) => apiFetch<Venue>('/venues', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUpdateVenue(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<VenuePayload>) => apiFetch<Venue>(`/venues/${id}`, { method: 'PATCH', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      qc.invalidateQueries({ queryKey: ['venue', id] });
    },
  });
}

export function useVenueSummary(venueId: string | undefined) {
  return useQuery({
    queryKey: ['venue', venueId, 'summary'],
    queryFn: () => apiFetch<VenueSummary>(`/venues/${venueId}/dashboard`),
    enabled: !!venueId,
  });
}

export function useVenueBookings(venueId: string | undefined) {
  return useQuery({
    queryKey: ['venue', venueId, 'bookings'],
    queryFn: () => apiFetch<Paginated<VenueBooking>>(`/venues/${venueId}/bookings?pageSize=50`),
    enabled: !!venueId,
  });
}

export function useCreatePitch(venueId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: PitchPayload) =>
      apiFetch<Pitch>(`/venues/${venueId}/pitches`, { method: 'POST', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      qc.invalidateQueries({ queryKey: ['venue', venueId] });
    },
  });
}

/** One of the owner's venues, resolved from the (blackout-inclusive) `/venues/mine` list. */
export function useMyVenue(id: string | undefined) {
  const query = useMyVenues();
  return { ...query, data: query.data?.find((v) => v.id === id) };
}

export function useAddRule(venueId: string, pitchId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: AvailabilityRulePayload) =>
      apiFetch<AvailabilityRule>(`/venues/${venueId}/pitches/${pitchId}/availability-rules`, { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useRemoveRule(venueId: string, pitchId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ruleId: string) =>
      apiFetch(`/venues/${venueId}/pitches/${pitchId}/availability-rules/${ruleId}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useAddBlackout(venueId: string, pitchId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: BlackoutPayload) =>
      apiFetch<Blackout>(`/venues/${venueId}/pitches/${pitchId}/blackouts`, { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useRemoveBlackout(venueId: string, pitchId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (blackoutId: string) =>
      apiFetch(`/venues/${venueId}/pitches/${pitchId}/blackouts/${blackoutId}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
