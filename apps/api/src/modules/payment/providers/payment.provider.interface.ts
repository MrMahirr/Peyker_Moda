export interface PaymentBuyerParams {
  id: string;
  name: string;
  surname: string;
  gsmNumber: string;
  email: string;
  identityNumber: string;
  registrationAddress: string;
  ip: string;
  city: string;
  country: string;
  zipCode?: string;
}

export interface PaymentAddressParams {
  contactName: string;
  city: string;
  country: string;
  address: string;
  zipCode?: string;
}

export interface PaymentBasketItemParams {
  id: string;
  name: string;
  category1: string;
  price: number;
}

export interface PaymentItemTransaction {
  itemId: string;
  paymentTransactionId: string;
  price: number;
}

export interface PaymentInitializeParams {
  orderId: string;
  conversationId: string;
  price: number;
  paidPrice: number;
  currency: string;
  callbackUrl: string;
  enabledInstallments?: number[];
  buyer: PaymentBuyerParams;
  shippingAddress: PaymentAddressParams;
  billingAddress: PaymentAddressParams;
  basketItems?: PaymentBasketItemParams[];
}

export interface PaymentInitializeResult {
  status: 'SUCCESS' | 'FAILURE';
  token?: string;
  paymentPageUrl?: string;
  checkoutFormContent?: string;
  errorMessage?: string;
  rawResponse?: unknown;
}

export interface PaymentCallbackParams {
  token: string;
  conversationId?: string;
}

export interface PaymentQueryParams {
  token: string;
  conversationId?: string;
}

export interface PaymentCancelParams {
  paymentId: string;
  conversationId: string;
  ip: string;
}

export interface PaymentRefundParams {
  paymentTransactionId: string;
  amount: number;
  conversationId: string;
  ip: string;
}

export interface PaymentRefundResult {
  status: 'SUCCESS' | 'FAILURE' | 'UNKNOWN';
  providerRefId?: string;
  errorMessage?: string;
  rawResponse?: unknown;
}

export interface PaymentCallbackVerificationResult {
  status: 'SUCCESS' | 'FAILURE';
  paymentStatus?: string;
  orderId: string;
  basketId?: string;
  conversationId?: string;
  transactionId: string;
  price?: number;
  paidPrice?: number;
  currency?: string;
  installment?: number;
  fraudStatus?: number;
  itemTransactions?: PaymentItemTransaction[];
  pending?: boolean;
  errorMessage?: string;
  rawResponse?: unknown;
}

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

export interface PaymentProvider {
  readonly key: string;
  isConfigured(): boolean;
  initializePayment(
    params: PaymentInitializeParams,
  ): Promise<PaymentInitializeResult>;
  handleCallback(
    params: PaymentCallbackParams,
  ): Promise<PaymentCallbackVerificationResult>;
  queryPayment(
    params: PaymentQueryParams,
  ): Promise<PaymentCallbackVerificationResult>;
  cancelPayment(params: PaymentCancelParams): Promise<PaymentRefundResult>;
  refundPayment(params: PaymentRefundParams): Promise<PaymentRefundResult>;
  verifyWebhookSignature(
    headers: Record<string, string | string[] | undefined>,
    body: unknown,
  ): boolean;
}
