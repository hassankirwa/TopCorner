import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiFetch } from './client';
import type { VenueStatus } from './types';

export interface AdminStats {
  users: number;
  venues: { active: number; draft: number; suspended: number };
  matches: number;
  bookings: number;
  revenue: number;
}

export interface AdminVenue {
  id: string;
  name: string;
  city: string;
  status: VenueStatus;
  createdAt: string;
  owner?: { id: string; email?: string | null; profile?: { displayName?: string } | null };
  _count?: { pitches: number };
}

export type UserStatus = 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'DELETED';

export interface AdminUser {
  id: string;
  email?: string | null;
  phone?: string | null;
  status: UserStatus;
  roles: string[];
  createdAt: string;
  profile?: { displayName?: string; city?: string } | null;
}

export function useStats() {
  return useQuery({ queryKey: ['admin', 'stats'], queryFn: () => apiFetch<AdminStats>('/admin/stats') });
}

export function useAdminVenues() {
  return useQuery({ queryKey: ['admin', 'venues'], queryFn: () => apiFetch<AdminVenue[]>('/admin/venues') });
}

export function useAdminUsers() {
  return useQuery({ queryKey: ['admin', 'users'], queryFn: () => apiFetch<AdminUser[]>('/admin/users') });
}

export function useVenueAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'suspend' }) =>
      apiFetch(`/admin/venues/${id}/${action}`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'venues'] });
      qc.invalidateQueries({ queryKey: ['admin', 'stats'] });
    },
  });
}

export function useUserStatusAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'suspend' | 'activate' }) =>
      apiFetch(`/admin/users/${id}/${action}`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });
}

export function useSetRoles() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, roles }: { id: string; roles: string[] }) =>
      apiFetch(`/admin/users/${id}/roles`, { method: 'POST', body: { roles } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });
}
