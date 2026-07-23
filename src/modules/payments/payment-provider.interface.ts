export type PaymentChannel = 'card' | 'mobile_money';

export interface InitializePaymentParams {
  reference: string;
  email: string;
  /** Amount in the currency's lowest denomination (KES cents). */
  amountMinor: number;
  currency: string;
  channel?: PaymentChannel;
  metadata?: Record<string, unknown>;
  /** Split payment: route the owner share to this Paystack subaccount. */
  subaccountCode?: string;
}

export interface CreateSubaccountParams {
  businessName: string;
  bankCode: string;
  accountNumber: string;
  /** Share of each split transaction the PLATFORM keeps, e.g. 10. */
  platformFeePercent: number;
  /** When set, update this existing subaccount instead of creating one. */
  existingCode?: string;
}


export interface InitializePaymentResult {
  authorizationUrl: string;
  providerReference: string;
}

export interface WebhookEvent {
  event: string; // e.g. charge.success
  reference: string;
  status: 'success' | 'failed' | 'pending';
  amountMinor: number;
  currency: string;
  channel?: string;
  raw: unknown;
}

export interface PaymentProvider {
  initialize(params: InitializePaymentParams): Promise<InitializePaymentResult>;
  verify(reference: string): Promise<{ status: 'success' | 'failed' | 'pending' }>;
  refund(reference: string, amountMinor?: number): Promise<{ accepted: boolean }>;
  /** Returns the parsed event if the signature is valid, otherwise null. */
  parseWebhook(rawBody: Buffer, signature: string | undefined): WebhookEvent | null;
  /** Creates (or updates) a settlement subaccount for split payments. */
  createSubaccount(params: CreateSubaccountParams): Promise<{ subaccountCode: string }>;
}

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');
