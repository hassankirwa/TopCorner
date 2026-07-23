import { Injectable } from '@nestjs/common';
import { BookingStatus, MatchStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { PaginationDto, paginated } from '../../common/dto/pagination.dto';

const LIVE_STATUSES: BookingStatus[] = [
  BookingStatus.CONFIRMED,
  BookingStatus.COMPLETED,
  BookingStatus.PAYMENT_PENDING,
  BookingStatus.HELD,
];

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async bookings(
    venueId: string,
    dto: PaginationDto,
    filters: { from?: Date; to?: Date; status?: BookingStatus },
  ) {
    const where: Prisma.BookingWhereInput = {
      venueId,
      ...(filters.status ? { status: filters.status } : {}),
      startAt: {
        ...(filters.from ? { gte: filters.from } : {}),
        ...(filters.to ? { lt: filters.to } : {}),
      },
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.booking.findMany({
        where,
        include: {
          pitch: { select: { name: true } },
          user: { select: { profile: { select: { displayName: true } }, phone: true } },
        },
        orderBy: { startAt: 'asc' },
        skip: dto.skip,
        take: dto.pageSize,
      }),
      this.prisma.booking.count({ where }),
    ]);
    return paginated(
      items.map((b) => ({
        id: b.id,
        bookingReference: b.bookingReference,
        pitch: b.pitch.name,
        player: b.user.profile?.displayName ?? 'Player',
        playerPhone: b.user.phone,
        startAt: b.startAt,
        endAt: b.endAt,
        status: b.status,
        subtotal: b.subtotal,
        serviceFee: b.serviceFee,
        total: b.total,
      })),
      total,
      dto,
    );
  }

  async summary(venueId: string) {
    const now = new Date();
    const weekAhead = new Date(now.getTime() + 7 * 24 * 3_600_000);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [upcoming, monthBookings, owner] = await Promise.all([
      this.prisma.booking.findMany({
        where: {
          venueId,
          status: { in: [BookingStatus.CONFIRMED, BookingStatus.PAYMENT_PENDING] },
          startAt: { gte: now, lt: weekAhead },
        },
        include: { pitch: { select: { name: true } } },
        orderBy: { startAt: 'asc' },
        take: 20,
      }),
      this.prisma.booking.findMany({
        where: {
          venueId,
          status: { in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
          startAt: { gte: monthStart },
        },
        select: { subtotal: true, serviceFee: true, total: true },
      }),
      this.prisma.venue.findUniqueOrThrow({
        where: { id: venueId },
        select: { owner: { select: { payoutProfile: { select: { platformFeePercent: true, subaccountCode: true } } } } },
      }),
    ]);

    // Owner receives the pitch price minus the platform split; service fee is platform's
    const feePercent = owner.owner.payoutProfile?.platformFeePercent ?? null;
    let gross = new Prisma.Decimal(0);
    let ownerShare = new Prisma.Decimal(0);
    for (const b of monthBookings) {
      gross = gross.add(b.total);
      const base = b.subtotal;
      ownerShare = ownerShare.add(
        feePercent === null ? new Prisma.Decimal(0) : base.mul(100 - feePercent).div(100),
      );
    }

    const upcomingMatches = await this.prisma.match.count({
      where: {
        venueId,
        startAt: { gte: now, lt: weekAhead },
        status: { in: [MatchStatus.PUBLISHED, MatchStatus.FILLING, MatchStatus.FULL, MatchStatus.CONFIRMED] },
      },
    });

    return {
      upcomingBookings: upcoming.map((b) => ({
        id: b.id,
        pitch: b.pitch.name,
        startAt: b.startAt,
        endAt: b.endAt,
        status: b.status,
        total: b.total,
      })),
      monthToDate: {
        bookings: monthBookings.length,
        grossRevenue: gross.toNumber(),
        estimatedOwnerShare: feePercent === null ? null : Number(ownerShare.toFixed(2)),
        payoutConfigured: owner.owner.payoutProfile?.subaccountCode != null,
      },
      upcomingMatches,
    };
  }
}

export { LIVE_STATUSES };
