import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OtpPurpose, User } from '@prisma/client';
import { createHash, randomInt } from 'crypto';
import { PrismaService } from '../../infra/prisma/prisma.service';

const OTP_TTL_MINUTES = 10;
const MAX_ATTEMPTS = 5;

/**
 * OTP delivery is abstracted: in development the code is logged (and echoed in
 * the API response when OTP_DEV_ECHO=true); a real SMS/email provider plugs in
 * behind sendOtp later.
 */
@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private hash(code: string): string {
    return createHash('sha256').update(code).digest('hex');
  }

  async issue(user: User, purpose: OtpPurpose): Promise<{ devCode?: string }> {
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    await this.prisma.otpCode.updateMany({
      where: { userId: user.id, purpose, usedAt: null },
      data: { usedAt: new Date() }, // invalidate previous codes
    });
    await this.prisma.otpCode.create({
      data: {
        userId: user.id,
        purpose,
        codeHash: this.hash(code),
        expiresAt: new Date(Date.now() + OTP_TTL_MINUTES * 60_000),
      },
    });

    this.logger.log(`OTP for ${user.phone ?? user.email} (${purpose}): ${code}`);
    const echo = this.config.get<boolean>('OTP_DEV_ECHO');
    return echo ? { devCode: code } : {};
  }

  async verify(userId: string, purpose: OtpPurpose, code: string): Promise<void> {
    const otp = await this.prisma.otpCode.findFirst({
      where: { userId, purpose, usedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!otp || otp.expiresAt < new Date()) {
      throw new BadRequestException('OTP expired or not found — request a new code');
    }
    if (otp.attempts >= MAX_ATTEMPTS) {
      throw new BadRequestException('Too many attempts — request a new code');
    }
    if (otp.codeHash !== this.hash(code)) {
      await this.prisma.otpCode.update({
        where: { id: otp.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Invalid code');
    }
    await this.prisma.otpCode.update({
      where: { id: otp.id },
      data: { usedAt: new Date() },
    });
  }
}
