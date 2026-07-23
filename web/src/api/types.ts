export type VenueStatus = 'DRAFT' | 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
export type PitchStatus = 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE';
export type SurfaceType = 'NATURAL_GRASS' | 'ARTIFICIAL_TURF' | 'HYBRID' | 'INDOOR_COURT' | 'CONCRETE';

export interface Pitch {
  id: string;
  name: string;
  surfaceType: SurfaceType;
  formatSupported: string[];
  capacity: number;
  basePrice: number | string;
  indoor?: boolean;
  floodlit?: boolean;
  status: PitchStatus;
  availabilityRules?: AvailabilityRule[];
  blackouts?: Blackout[];
}

export interface AvailabilityRule {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  priceOverride?: number | string | null;
}

export interface Blackout {
  id: string;
  startAt: string;
  endAt: string;
  reason?: string | null;
}

export interface AvailabilityRulePayload {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  priceOverride?: number;
}

export interface BlackoutPayload {
  startAt: string;
  endAt: string;
  reason?: string;
}

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface Venue {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  status: VenueStatus;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  instagram?: string | null;
  address?: string | null;
  city: string;
  latitude: number;
  longitude: number;
  openingHours?: Record<string, { open: string; close: string }> | null;
  parkingAvailable?: boolean;
  securityAvailable?: boolean;
  changingRooms?: boolean;
  showers?: boolean;
  toilets?: boolean;
  cafe?: boolean;
  wifi?: boolean;
  floodlights?: boolean;
  pitches?: Pitch[];
  owner?: { id: string; profile?: { displayName?: string } | null; email?: string | null };
  createdAt?: string;
}

export interface VenuePayload {
  name: string;
  description?: string;
  phone?: string;
  email?: string;
  website?: string;
  instagram?: string;
  address?: string;
  city: string;
  latitude: number;
  longitude: number;
  parkingAvailable?: boolean;
  securityAvailable?: boolean;
  changingRooms?: boolean;
  showers?: boolean;
  toilets?: boolean;
  cafe?: boolean;
  wifi?: boolean;
  floodlights?: boolean;
}

export interface PitchPayload {
  name: string;
  surfaceType: SurfaceType;
  formatSupported: string[];
  capacity: number;
  basePrice: number;
  indoor?: boolean;
  floodlit?: boolean;
}

export const AMENITIES: { key: keyof VenuePayload; label: string }[] = [
  { key: 'floodlights', label: 'Floodlights' },
  { key: 'parkingAvailable', label: 'Parking' },
  { key: 'securityAvailable', label: 'Security' },
  { key: 'changingRooms', label: 'Changing rooms' },
  { key: 'showers', label: 'Showers' },
  { key: 'toilets', label: 'Toilets' },
  { key: 'cafe', label: 'Café' },
  { key: 'wifi', label: 'Wi-Fi' },
];

export const SURFACES: { value: SurfaceType; label: string }[] = [
  { value: 'ARTIFICIAL_TURF', label: 'Artificial turf' },
  { value: 'NATURAL_GRASS', label: 'Natural grass' },
  { value: 'HYBRID', label: 'Hybrid' },
  { value: 'INDOOR_COURT', label: 'Indoor court' },
  { value: 'CONCRETE', label: 'Concrete' },
];

export const FORMATS = ['5v5', '7v7', '9v9', '11v11'];
