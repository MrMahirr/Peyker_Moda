export interface PendingCardOrderState {
  id: string;
  orderNumber: string;
  reservationExpiresAt: string | null;
  canRetryPayment: boolean;
  recoveredFromSession: boolean;
  cartSignature: string | null;
  checkError?: string | null;
  sessionExpired?: boolean;
  accountExists?: boolean;
}

export interface PaidPreviousOrderNotice {
  orderId: string;
  orderNumber: string;
}
