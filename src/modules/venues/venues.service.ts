import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, VenueStatus } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { paginated } from '../../common/dto/pagination.dto';
import {
  CreateAvailabilityRuleDto,
  CreateBlackoutDto,
  CreatePitchDto,
  CreateVenueDto,
  ListVenuesDto,
  UpdatePitchDto,
  UpdateVenueDto,
} from './dto/venue.dto';

function slugify(name: string): string {
  return `${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Haversine distance in km between two lat/lng points. */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

@Injectable()
export class VenuesService {
  constructor(private readonly prisma: PrismaService) {}

  // ── Public directory

  async list(dto: ListVenuesDto, userId?: string) {
    const where: Prisma.VenueWhereInput = {
      status: VenueStatus.ACTIVE,
      ...(dto.city ? { city: { equals: dto.city, mode: 'insensitive' } } : {}),
      ...(dto.q ? { name: { contains: dto.q, mode: 'insensitive' } } : {}),
      ...(dto.floodlights !== undefined ? { floodlights: dto.floodlights } : {}),
      ...(dto.showers !== undefined ? { showers: dto.showers } : {}),
      ...(dto.parkingAvailable !== undefined ? { parkingAvailable: dto.parkingAvailable } : {}),
    };

    // Geo radius: pre-filter with a bounding box, refine with haversine.
    if (dto.lat !== undefined && dto.lng !== undefined) {
      const radius = dto.radiusKm ?? 15;
      const latDelta = radius / 111;
      const lngDelta = radius / (111 * Math.cos((dto.lat * Math.PI) / 180));
      where.latitude = { gte: dto.lat - latDelta, lte: dto.lat + latDelta };
      where.longitude = { gte: dto.lng - lngDelta, lte: dto.lng + lngDelta };
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.venue.findMany({
        where,
        include: { pitches: { where: { status: 'ACTIVE' }, select: { id: true, name: true, formatSupported: true, basePrice: true } } },
        orderBy: { ratingAverage: 'desc' },
        skip: dto.skip,
        take: dto.pageSize,
      }),
      this.prisma.venue.count({ where }),
    ]);

    let items = rows.map((v) => ({
      ...v,
      distanceKm:
        dto.lat !== undefined && dto.lng !== undefined
          ? Number(distanceKm(dto.lat, dto.lng, v.latitude, v.longitude).toFixed(2))
          : undefined,
    }));
    if (dto.lat !== undefined && dto.lng !== undefined) {
      const radius = dto.radiusKm ?? 15;
      items = items
        .filter((v) => (v.distanceKm ?? 0) <= radius)
        .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
    }

    if (userId) {
      const favorites = await this.prisma.venueFavorite.findMany({
        where: { userId, venueId: { in: items.map((v) => v.id) } },
        select: { venueId: true },
      });
      const favSet = new Set(favorites.map((f) => f.venueId));
      items = items.map((v) => ({ ...v, isFavorite: favSet.has(v.id) }));
    }

    return paginated(items, total, dto);
  }

  async getById(id: string) {
    const venue = await this.prisma.venue.findUnique({
      where: { id },
      include: {
        pitches: { include: { availabilityRules: { where: { active: true } } } },
      },
    });
    if (!venue) {
      throw new NotFoundException('Venue not found');
    }
    return venue;
  }

  async favorite(userId: string, venueId: string) {
    await this.getById(venueId);
    await this.prisma.venueFavorite.upsert({
      where: { userId_venueId: { userId, venueId } },
      create: { userId, venueId },
      update: {},
    });
    return { favorited: true };
  }

  async unfavorite(userId: string, venueId: string) {
    await this.prisma.venueFavorite.deleteMany({ where: { userId, venueId } });
    return { favorited: false };
  }

  // ── Owner operations

  /** All venues owned by this user, any status (DRAFT/ACTIVE/SUSPENDED/CLOSED). */
  async listMine(ownerId: string) {
    return this.prisma.venue.findMany({
      where: { ownerId },
      include: {
        pitches: {
          orderBy: { createdAt: 'asc' },
          include: {
            availabilityRules: { where: { active: true }, orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
            // Upcoming closures only — past blackouts aren't actionable.
            blackouts: { where: { endAt: { gte: new Date() } }, orderBy: { startAt: 'asc' } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(ownerId: string, dto: CreateVenueDto) {
    const { openingHours, ...rest } = dto;
    return this.prisma.venue.create({
      data: {
        ...rest,
        openingHours: openingHours as Prisma.InputJsonValue,
        ownerId,
        slug: slugify(dto.name),
        // New turfs await platform-admin approval before going live.
        status: VenueStatus.DRAFT,
      },
    });
  }

  async update(venueId: string, dto: UpdateVenueDto) {
    const { openingHours, ...rest } = dto;
    return this.prisma.venue.update({
      where: { id: venueId },
      data: { ...rest, openingHours: openingHours as Prisma.InputJsonValue },
    });
  }

  async createPitch(venueId: string, dto: CreatePitchDto) {
    return this.prisma.pitch.create({ data: { ...dto, venueId } });
  }

  async updatePitch(venueId: string, pitchId: string, dto: UpdatePitchDto) {
    await this.assertPitchInVenue(venueId, pitchId);
    return this.prisma.pitch.update({ where: { id: pitchId }, data: dto });
  }

  async addAvailabilityRule(venueId: string, pitchId: string, dto: CreateAvailabilityRuleDto) {
    await this.assertPitchInVenue(venueId, pitchId);
    return this.prisma.pitchAvailabilityRule.create({ data: { ...dto, pitchId } });
  }

  async removeAvailabilityRule(venueId: string, pitchId: string, ruleId: string) {
    await this.assertPitchInVenue(venueId, pitchId);
    await this.prisma.pitchAvailabilityRule.deleteMany({ where: { id: ruleId, pitchId } });
    return { deleted: true };
  }

  async addBlackout(venueId: string, pitchId: string, dto: CreateBlackoutDto) {
    await this.assertPitchInVenue(venueId, pitchId);
    return this.prisma.pitchBlackout.create({ data: { ...dto, pitchId } });
  }

  async removeBlackout(venueId: string, pitchId: string, blackoutId: string) {
    await this.assertPitchInVenue(venueId, pitchId);
    await this.prisma.pitchBlackout.deleteMany({ where: { id: blackoutId, pitchId } });
    return { deleted: true };
  }

  private async assertPitchInVenue(venueId: string, pitchId: string): Promise<void> {
    const pitch = await this.prisma.pitch.findFirst({ where: { id: pitchId, venueId } });
    if (!pitch) {
      throw new NotFoundException('Pitch not found in this venue');
    }
  }
}
