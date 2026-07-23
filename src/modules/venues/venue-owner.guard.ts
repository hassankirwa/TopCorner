import { CanActivate, ExecutionContext, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';

/** Allows only the venue's owner (or a platform admin) through. Expects :venueId or :id. */
@Injectable()
export class VenueOwnerGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user as AuthenticatedUser;
    const venueId: string | undefined = request.params.venueId ?? request.params.id;
    if (!user || !venueId) {
      return false;
    }
    if (user.roles.includes(Role.PLATFORM_ADMIN)) {
      return true;
    }
    const venue = await this.prisma.venue.findUnique({
      where: { id: venueId },
      select: { ownerId: true },
    });
    if (!venue) {
      throw new NotFoundException('Venue not found');
    }
    if (venue.ownerId !== user.id) {
      throw new ForbiddenException('You do not manage this venue');
    }
    return true;
  }
}
