import type { StoreCustomer } from "@/lib/api/types";

export function normalizeCustomer(raw: unknown): StoreCustomer {
  const record =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  return {
    id: typeof record.id === "string" ? record.id : String(record.id ?? ""),
    firstName: typeof record.firstName === "string" ? record.firstName : "",
    lastName: typeof record.lastName === "string" ? record.lastName : "",
    email: typeof record.email === "string" ? record.email : "",
    phone:
      typeof record.phone === "string" && record.phone.trim().length > 0
        ? record.phone
        : null,
    emailVerified: Boolean(record.emailVerified),
    hasPassword: Boolean(record.hasPassword),
    marketingConsent: Boolean(record.marketingConsent),
    kvkkAcknowledgedAt:
      typeof record.kvkkAcknowledgedAt === "string"
        ? record.kvkkAcknowledgedAt
        : null,
    marketingConsentAt:
      typeof record.marketingConsentAt === "string"
        ? record.marketingConsentAt
        : null,
  };
}
