export type OrderTrackingStep = "request" | "verify";

export type OrderTrackingFieldErrors = Partial<
  Record<"orderNumber" | "email" | "code" | "turnstile", string>
>;
