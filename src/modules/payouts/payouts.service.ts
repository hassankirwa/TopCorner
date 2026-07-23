import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { TokenService } from '../auth/token.service';
import { PAYMENT_PROVIDER, PaymentProvider } from '../payments/payment-provider.interface';

const PLATFORM_FEE_PERCENT = 10;

export interface UpsertPayoutProfileParams {
  businessName: string;
  bankCode: string;
  accountNumber: string;
}

@Injectable()
export class PayoutsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly tokens: TokenService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
  ) {}

  /** Self-serve owner upgrade (MVP auto-approve). Returns fresh tokens carrying the role. */
  async becomeOwner(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.roles.includes(Role.VENUE_OWNER)) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { roles: [...user.roles, Role.VENUE_OWNER] },
      });
      await this.audit.log({
        actorId: userId,
        action: 'user.become_owner',
        entityType: 'User',
        entityId: userId,
      });
    }
    const refreshed = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const pair = await this.tokens.issuePair(refreshed);
    return { roles: refreshed.roles, ...pair };
  }

  /** Creates/updates the owner's Paystack subaccount (90/10 split, spec: payouts MVP). */
  async upsertProfile(userId: string, params: UpsertPayoutProfileParams) {
    const existing = await this.prisma.payoutProfile.findUnique({ where: { userId } });
    const { subaccountCode } = await this.provider.createSubaccount({
      businessName: params.businessName,
      bankCode: params.bankCode,
      accountNumber: params.accountNumber,
      platformFeePercent: PLATFORM_FEE_PERCENT,
      existingCode: existing?.subaccountCode ?? undefined,
    });

    const profile = await this.prisma.payoutProfile.upsert({
      where: { userId },
      create: {
        userId,
        businessName: params.businessName,
        bankCode: params.bankCode,
        accountNumber: params.accountNumber,
        subaccountCode,
        platformFeePercent: PLATFORM_FEE_PERCENT,
      },
      update: {
        businessName: params.businessName,
        bankCode: params.bankCode,
        accountNumber: params.accountNumber,
        subaccountCode,
        active: true,
      },
    });
    await this.audit.log({
      actorId: userId,
      action: 'payout_profile.upsert',
      entityType: 'PayoutProfile',
      entityId: profile.id,
      after: { subaccountCode, businessName: params.businessName },
    });
    return profile;
  }

  async getProfile(userId: string) {
    const profile = await this.prisma.payoutProfile.findUnique({ where: { userId } });
    if (!profile) {
      throw new NotFoundException('No payout profile yet');
    }
    return profile;
  }

  /** The split target for payments toward a venue: its owner's active profile, if any. */
  async splitForVenue(venueId: string): Promise<{ subaccountCode: string; platformFeePercent: number } | null> {
    const venue = await this.prisma.venue.findUnique({
      where: { id: venueId },
      select: { ownerId: true },
    });
    if (!venue) {
      return null;
    }
    const profile = await this.prisma.payoutProfile.findUnique({
      where: { userId: venue.ownerId },
    });
    if (!profile?.active || !profile.subaccountCode) {
      return null;
    }
    return { subaccountCode: profile.subaccountCode, platformFeePercent: profile.platformFeePercent };
  }
}
