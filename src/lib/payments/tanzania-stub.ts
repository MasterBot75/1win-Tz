/**
 * Future Tanzanian Payment Architecture (Modular Stub — DISABLED IN DEMO MODE)
 *
 * Supported target rails upon Gaming Board of Tanzania (GBT) licensing &
 * gambling-permitted PSP/MNO commercial onboarding:
 *  - Vodacom M-Pesa Tanzania
 *  - Airtel Money Tanzania
 *  - Tigo Pesa (Mixx by Yas)
 *  - HaloPesa
 *  - Licensed Tanzanian Commercial Bank Transfers
 *
 * IMPORTANT: Never assume a generic Tanzanian payment gateway permits
 * gambling transactions. Explicit written gambling authorization and GBT
 * licensing are mandatory prior to enabling real-money flows.
 */

export type TanzaniaPaymentRail =
  | "snippe_mobile_tz"
  | "mpesa_tz"
  | "airtel_money_tz"
  | "tigo_pesa_tz"
  | "halopesa_tz"
  | "tz_bank_transfer";

export interface PaymentInitiationRequest {
  userId: number;
  rail: TanzaniaPaymentRail;
  msisdn?: string; // e.g. +2557XXXXXXXX
  amountTzs: number;
  idempotencyKey: string;
  direction: "deposit" | "withdrawal";
}

export interface PaymentInitiationResponse {
  accepted: boolean;
  transactionRef?: string;
  status: "disabled_demo_mode" | "pending" | "verified" | "rejected";
  reason: string;
}

export interface PaymentWebhookPayload {
  rail: TanzaniaPaymentRail;
  externalRef: string;
  merchantRef: string;
  amountTzs: number;
  currency: "TZS";
  status: "SUCCESS" | "FAILED" | "CANCELLED";
  signature: string;
  rawBody: string;
}

export class RegulatoryPaymentLockError extends Error {
  readonly statusCode = 403;
  constructor(message?: string) {
    super(
      message ||
        "Real-money deposits and withdrawals are disabled in DEMO MODE pending Gaming Board of Tanzania (GBT) licensing and gambling-authorized payment provider agreements."
    );
    this.name = "RegulatoryPaymentLockError";
  }
}

export interface TanzaniaPaymentAdapter {
  readonly rail: TanzaniaPaymentRail;
  readonly displayName: string;
  readonly enabled: boolean;
  initiatePayment(req: PaymentInitiationRequest): Promise<PaymentInitiationResponse>;
  verifyWebhook(payload: PaymentWebhookPayload): Promise<{ valid: boolean; reason?: string }>;
  reconcileTransaction(transactionRef: string): Promise<{ status: string; reconciled: boolean }>;
}

export function assertRealMoneyAllowed(): never {
  throw new RegulatoryPaymentLockError();
}

export const TANZANIA_PAYMENT_RAILS_METADATA = [
  {
    rail: "snippe_mobile_tz" as const,
    displayName: "Snippe Mobile Money (M-Pesa, Airtel Money, Mixx by Yas, HaloPesa)",
    enabled: false,
    status: "Integrated — Locked in Demo Mode",
    requirements:
      "GBT License + Snippe Gambling Merchant Authorization + SNIPPE_API_KEY & SNIPPE_WEBHOOK_SECRET",
  },
  {
    rail: "mpesa_tz" as const,
    displayName: "Vodacom M-Pesa (Tanzania)",
    enabled: false,
    status: "Disabled (Demo Mode)",
    requirements: "GBT License + Vodacom M-Pesa OpenAPI / Gambling Merchant Contract + KYC MSISDN match",
  },
  {
    rail: "airtel_money_tz" as const,
    displayName: "Airtel Money (Tanzania)",
    enabled: false,
    status: "Disabled (Demo Mode)",
    requirements: "GBT License + Airtel Money Collections/Disbursements Gambling Approval",
  },
  {
    rail: "tigo_pesa_tz" as const,
    displayName: "Tigo Pesa (Tanzania)",
    enabled: false,
    status: "Disabled (Demo Mode)",
    requirements: "GBT License + Licensed MNO/PSP Gambling Merchant Onboarding",
  },
  {
    rail: "halopesa_tz" as const,
    displayName: "HaloPesa (Tanzania)",
    enabled: false,
    status: "Disabled (Demo Mode)",
    requirements: "GBT License + Halotel Merchant Settlement Agreement",
  },
  {
    rail: "tz_bank_transfer" as const,
    displayName: "Tanzania Commercial Bank Transfer",
    enabled: false,
    status: "Disabled (Demo Mode)",
    requirements: "GBT-approved local Tanzanian commercial bank operational account & AML monitoring",
  },
];
