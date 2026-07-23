import { Injectable } from '@nestjs/common';
import { Role, UserStatus, VenueStatus } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';

const USER_SELECT = {
  id: true,
  email: true,
  phone: true,
  status: true,
  roles: true,
  createdAt: true,
  profile: { select: { displayName: true, city: true } },
} as const;

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async stats() {
    const [users, active, draft, suspended, matches, bookings, revenue] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.venue.count({ where: { status: VenueStatus.ACTIVE } }),
      this.prisma.venue.count({ where: { status: VenueStatus.DRAFT } }),
      this.prisma.venue.count({ where: { status: VenueStatus.SUSPENDED } }),
      this.prisma.match.count(),
      this.prisma.booking.count(),
      this.prisma.booking.aggregate({
        _sum: { total: true },
        where: { status: 'CONFIRMED' },
      }),
    ]);
    return {
      users,
      venues: { active, draft, suspended },
      matches,
      bookings,
      revenue: Number(revenue._sum.total ?? 0),
    };
  }

  listVenues() {
    return this.prisma.venue.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        owner: { select: { id: true, email: true, profile: { select: { displayName: true } } } },
        _count: { select: { pitches: true } },
      },
    });
  }

  setVenueStatus(id: string, status: VenueStatus) {
    return this.prisma.venue.update({ where: { id }, data: { status } });
  }

  listUsers() {
    return this.prisma.user.findMany({ orderBy: { createdAt: 'desc' }, select: USER_SELECT });
  }

  setUserStatus(id: string, status: UserStatus) {
    return this.prisma.user.update({ where: { id }, data: { status }, select: USER_SELECT });
  }

  setRoles(id: string, roles: Role[]) {
    return this.prisma.user.update({ where: { id }, data: { roles }, select: USER_SELECT });
  }
}
