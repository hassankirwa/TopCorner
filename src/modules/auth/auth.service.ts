import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { OtpPurpose, SkillLevel, UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OutboxService } from '../../infra/outbox/outbox.service';
import { LoginDto, RegisterDto, VerifyOtpDto } from './dto/auth.dto';
import { OtpService } from './otp.service';
import { TokenPair, TokenService } from './token.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly otpService: OtpService,
    private readonly tokenService: TokenService,
    private readonly outbox: OutboxService,
  ) {}

  private findByIdentifier(identifier: string) {
    return this.prisma.user.findFirst({
      where: { OR: [{ phone: identifier }, { email: identifier.toLowerCase() }] },
    });
  }

  async register(dto: RegisterDto) {
    if (!dto.phone && !dto.email) {
      throw new BadRequestException('Provide a phone number or an email address');
    }
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [
          ...(dto.phone ? [{ phone: dto.phone }] : []),
          ...(dto.email ? [{ email: dto.email.toLowerCase() }] : []),
        ],
      },
    });
    if (existing) {
      throw new ConflictException('An account with this phone or email already exists');
    }

    const passwordHash = await argon2.hash(dto.password);
    const user = await this.prisma.user.create({
      data: {
        phone: dto.phone,
        email: dto.email?.toLowerCase(),
        passwordHash,
        profile: { create: { displayName: dto.displayName } },
      },
    });

    await this.outbox.writeNow({
      eventType: 'UserRegistered',
      aggregateType: 'User',
      aggregateId: user.id,
      payload: { userId: user.id },
    });

    const purpose = dto.phone ? OtpPurpose.PHONE_VERIFICATION : OtpPurpose.EMAIL_VERIFICATION;
    const { devCode } = await this.otpService.issue(user, purpose);

    return {
      userId: user.id,
      status: user.status,
      verification: { purpose, ...(devCode ? { devCode } : {}) },
    };
  }

  async verifyOtp(dto: VerifyOtpDto): Promise<TokenPair & { userId: string }> {
    const user = await this.findByIdentifier(dto.identifier);
    if (!user) {
      throw new UnauthorizedException('Account not found');
    }
    const purpose =
      dto.purpose ?? (user.phone === dto.identifier ? OtpPurpose.PHONE_VERIFICATION : OtpPurpose.EMAIL_VERIFICATION);

    await this.otpService.verify(user.id, purpose, dto.code);

    const now = new Date();
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        status: user.status === UserStatus.PENDING_VERIFICATION ? UserStatus.ACTIVE : user.status,
        ...(purpose === OtpPurpose.PHONE_VERIFICATION ? { phoneVerifiedAt: now } : {}),
        ...(purpose === OtpPurpose.EMAIL_VERIFICATION ? { emailVerifiedAt: now } : {}),
        lastLoginAt: now,
      },
    });

    const pair = await this.tokenService.issuePair(updated);
    return { userId: updated.id, ...pair };
  }

  async login(dto: LoginDto): Promise<TokenPair & { userId: string }> {
    const user = await this.findByIdentifier(dto.identifier);
    if (!user || !(await argon2.verify(user.passwordHash, dto.password))) {
      throw new UnauthorizedException('Invalid credentials');
    }
    if (user.status === UserStatus.SUSPENDED) {
      throw new ForbiddenException('Account suspended');
    }
    if (user.status === UserStatus.PENDING_VERIFICATION) {
      const purpose = user.phone ? OtpPurpose.PHONE_VERIFICATION : OtpPurpose.EMAIL_VERIFICATION;
      const { devCode } = await this.otpService.issue(user, purpose);
      throw new ForbiddenException({
        message: 'Account not verified — a new OTP has been sent',
        code: 'VERIFICATION_REQUIRED',
        ...(devCode ? { devCode } : {}),
      });
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    const pair = await this.tokenService.issuePair(user);
    return { userId: user.id, ...pair };
  }

  refresh(refreshToken: string): Promise<TokenPair> {
    return this.tokenService.rotate(refreshToken);
  }
}

/** Numeric band midpoints for self-declared levels (spec §4). */
export const LEVEL_BAND_MIDPOINT: Record<SkillLevel, number> = {
  BEGINNER: 1.5,
  RECREATIONAL: 2.5,
  INTERMEDIATE: 3.5,
  ADVANCED: 4.5,
  COMPETITIVE: 5.5,
  ELITE: 6.0,
};
