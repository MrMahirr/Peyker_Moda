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

export interface PaymentInitializeParams {
  orderId: string;
  price: number;
  paidPrice: number;
  currency: string;
  callbackUrl: string;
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
  rawResponse?: any;
}

export interface PaymentCallbackParams {
  token: string;
}

export interface PaymentCallbackVerificationResult {
  status: 'SUCCESS' | 'FAILURE';
  paymentStatus?: string;
  orderId: string;
  basketId?: string;
  conversationId?: string;
  transactionId: string;
  paidPrice?: number;
  currency?: string;
  errorMessage?: string;
  rawResponse?: any;
}

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

export interface PaymentProvider {
  isConfigured(): boolean;
  initializePayment(
    params: PaymentInitializeParams,
  ): Promise<PaymentInitializeResult>;
  handleCallback(
    params: PaymentCallbackParams,
  ): Promise<PaymentCallbackVerificationResult>;
}
