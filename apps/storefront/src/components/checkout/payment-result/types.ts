import type { PaymentStatusInfo } from "@/lib/api";

export type PaymentResultViewState =
  | "loading"
  | "pending"
  | "pending_timeout"
  | "paid"
  | "failed"
  | "cancelled"
  | "unauthenticated"
  | "missing_order"
  | "error";

export interface PaymentResultCopy {
  title: string;
  description: string;
  badgeLabel: string;
}

export interface PaymentResultHookState {
  viewState: PaymentResultViewState;
  paymentStatus: PaymentStatusInfo | null;
  pollAttempt: number;
  maxPollAttempts: number;
  isNotFound: boolean;
  recheckStatus: () => void;
}
