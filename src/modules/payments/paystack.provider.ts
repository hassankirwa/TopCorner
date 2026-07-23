import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';
import {
  CreateSubaccountParams,
  InitializePaymentParams,
  InitializePaymentResult,
  PaymentProvider,
  WebhookEvent,
} from './payment-provider.interface';

/**
 * Paystack test-mode provider. Card payments use the standard checkout page;
 * M-Pesa uses the mobile_money channel (Paystack Kenya).
 */
@Injectable()
export class PaystackProvider implements PaymentProvider {
  private readonly logger = new Logger(PaystackProvider.name);
  private readonly baseUrl: string;
  private readonly secretKey: string;

  constructor(config: ConfigService) {
    this.baseUrl = config.get<string>('PAYSTACK_BASE_URL')!;
    this.secretKey = config.get<string>('PAYSTACK_SECRET_KEY')!;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    });
    const body = (await response.json()) as { status: boolean; message: string; data: T };
    if (!response.ok || !body.status) {
      this.logger.error(`Paystack ${path} failed: ${body.message}`);
      throw new BadGatewayException(`Payment provider error: ${body.message}`);
    }
    return body.data;
  }

  async initialize(params: InitializePaymentParams): Promise<InitializePaymentResult> {
    const data = await this.request<{ authorization_url: string; reference: string }>(
      '/transaction/initialize',
      {
        method: 'POST',
        body: JSON.stringify({
          reference: params.reference,
          email: params.email,
          amount: params.amountMinor,
          currency: params.currency,
          ...(params.channel ? { channels: [params.channel] } : {}),
          ...(params.subaccountCode ? { subaccount: params.subaccountCode } : {}),
          metadata: params.metadata,
        }),
      },
    );
    return { authorizationUrl: data.authorization_url, providerReference: data.reference };
  }

  async verify(reference: string): Promise<{ status: 'success' | 'failed' | 'pending' }> {
    const data = await this.request<{ status: string }>(
      `/transaction/verify/${encodeURIComponent(reference)}`,
    );
    if (data.status === 'success') return { status: 'success' };
    if (data.status === 'failed' || data.status === 'abandoned') return { status: 'failed' };
    return { status: 'pending' };
  }

  async refund(reference: string, amountMinor?: number): Promise<{ accepted: boolean }> {
    await this.request('/refund', {
      method: 'POST',
      body: JSON.stringify({ transaction: reference, ...(amountMinor ? { amount: amountMinor } : {}) }),
    });
    return { accepted: true };
  }

  async createSubaccount(params: CreateSubaccountParams): Promise<{ subaccountCode: string }> {
    const body = {
      business_name: params.businessName,
      settlement_bank: params.bankCode,
      account_number: params.accountNumber,
      percentage_charge: params.platformFeePercent,
    };
    if (params.existingCode) {
      await this.request(`/subaccount/${encodeURIComponent(params.existingCode)}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      return { subaccountCode: params.existingCode };
    }
    const data = await this.request<{ subaccount_code: string }>('/subaccount', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return { subaccountCode: data.subaccount_code };
  }

  parseWebhook(rawBody: Buffer, signature: string | undefined): WebhookEvent | null {
    if (!signature) {
      return null;
    }
    const expected = createHmac('sha512', this.secretKey).update(rawBody).digest('hex');
    const given = Buffer.from(signature);
    const computed = Buffer.from(expected);
    if (given.length !== computed.length || !timingSafeEqual(given, computed)) {
      return null;
    }
    const body = JSON.parse(rawBody.toString('utf8'));
    const data = body.data ?? {};
    return {
      event: body.event,
      reference: data.reference,
      status: body.event === 'charge.success' ? 'success' : data.status === 'failed' ? 'failed' : 'pending',
      amountMinor: data.amount ?? 0,
      currency: data.currency ?? 'KES',
      channel: data.channel,
      raw: body,
    };
  }
}
