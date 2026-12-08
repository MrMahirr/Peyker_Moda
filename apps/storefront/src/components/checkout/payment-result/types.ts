import type { PaymentStatusInfo } from "@/lib/api";

export type PaymentResultViewState =
  | "loading"
  | "pending"
  | "pending_timeout"
  | "paid"
  | "failed"
  | "cancelled"
  | "unauthenticated"
  | "guest_lookup_required"
  | "guest_session_expired"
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
  isGuest: boolean;
  usedGuestTokenFallback: boolean;
  showGuestAccountNotice: boolean;
  recheckStatus: () => void;
}
