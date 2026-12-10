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

/**
 * Ödeme formunun müşteriye nasıl sunulacağı:
 * - redirect: müşteri `url` adresine yönlendirilir (barındırılan ödeme sayfası)
 * - iframe: `url` mağaza sayfasında iframe içinde gösterilir
 * - html: sağlayıcının döndürdüğü hazır HTML parçası gömülür
 */
export type PaymentPresentation =
  | { kind: 'redirect'; url: string }
  | { kind: 'iframe'; url: string }
  | { kind: 'html'; html: string };

export interface PaymentInitializeResult {
  status: 'SUCCESS' | 'FAILURE';
  /**
   * Denemeyi sonradan bulmak için anahtar; `PaymentAttempt.token` kolonuna yazılır
   * (iyzico'da Checkout Form tokenı).
   */
  reference?: string;
  presentation?: PaymentPresentation;
  errorMessage?: string;
  rawResponse?: unknown;
}

export interface PaymentCallbackParams {
  /**
   * Güvenilmeyen geri bildirim gövdesi (yalnız string değerler, kırpılmamış).
   * Kırpma/ayrıştırma sağlayıcıya aittir; hash doğrulaması bozulmasın diye
   * çağıran taraf değeri değiştirmez.
   */
  payload: Record<string, string>;
  headers: Record<string, string | string[] | undefined>;
}

export interface PaymentQueryParams {
  /** `PaymentAttempt.token` değeri (iyzico'da Checkout Form tokenı). */
  reference: string;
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
  /** Denemeyi bulmak için kullanılan anahtar (`PaymentAttempt.token`); iyzico'da token. */
  reference?: string;
  /**
   * Geri bildirim doğrulanamayacak kadar eksik/bozuk (ör. zorunlu alan yok, imza
   * geçersiz). Sağlayıcı bu durumda exception fırlatmaz; servis isteği 400
   * (BadRequest) olarak reddeder ve `errorMessage` kullanıcıya aynen döner.
   */
  invalidRequest?: boolean;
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

/**
 * Sağlayıcı sözleşmesi.
 *
 * İade/iptal:
 * - Sağlayıcı iadeyi ödeme bazında yapıyorsa doğrulama sonucunda (`handleCallback` /
 *   `queryPayment`) `itemTransactions` içinde TEK kalem döndürür:
 *   `paymentTransactionId` = sağlayıcının ödeme referansı, `price` = `paidPrice`.
 *   Servis `refundPayment`'ı bu kalem üzerinden çağırır.
 * - İptal (`cancelPayment`) desteklenmiyorsa `{ status: 'FAILURE', errorMessage:
 *   'NOT_SUPPORTED' }` döner; servis cancel FAILURE aldığında zaten iadeye
 *   (`refundPayment`) düşer.
 * - Belirsiz sonuçlar (zaman aşımı vb.) `UNKNOWN` ile bildirilir; servis bu durumda
 *   ikinci bir çağrı yapmaz ve denemeyi REFUND_REQUIRED olarak işaretler.
 */
export interface PaymentProvider {
  readonly key: string;
  /** Yönetici arayüzünde gösterilen ad. */
  readonly label: string;
  /**
   * Geri bildirim uç noktasının yanıt biçimi:
   * - redirect: tarayıcı POST'u; müşteri mağaza sonuç sayfasına yönlendirilir (iyzico)
   * - plain-ok: sunucudan sunucuya bildirim; yanıt düz metin `OK` (ör. PayTR)
   */
  readonly callbackResponse: 'redirect' | 'plain-ok';
  /** Callback referansı ile ödeme denemesi önceden bulunmalıysa true. */
  readonly callbackRequiresAttemptLookup?: boolean;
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
