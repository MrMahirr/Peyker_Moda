import { PaymentAttemptStatus } from '@prisma/client';

/**
 * Ödenmemiş PENDING siparişi iptal eden ortak akışı tetikleyen kaynak.
 * - RESERVATION_EXPIRED: rezervasyon süresi dolduğunda zamanlanmış görev
 * - CUSTOMER_REQUEST: müşterinin storefront üzerinden bekleyen siparişi iptali
 */
export type UnpaidOrderCancelTrigger =
  | 'RESERVATION_EXPIRED'
  | 'CUSTOMER_REQUEST';

export type UnpaidOrderCancelOutcome =
  /** Sipariş bu çağrıyla iptal edildi (stok/kupon iade edildi). */
  | 'CANCELLED'
  /** Sipariş zaten iptal edilmişti (idempotent). */
  | 'ALREADY_CANCELLED'
  /** Sipariş yok ya da çağıran müşteriye ait değil. */
  | 'NOT_FOUND'
  /** Ödeme tamamlanmış ya da işlemde; iptal edilemez. */
  | 'PAYMENT_IN_PROGRESS'
  /** Sipariş bu akışla iptal edilebilir türde değil (kartlı bekleyen sipariş değil). */
  | 'NOT_CANCELLABLE'
  /** Bu turda iptal edilmedi (açık ödeme denemesi, süre dolmamış ya da yarış kaybedildi). */
  | 'SKIPPED';

export interface UnpaidOrderCancelOptions {
  trigger: UnpaidOrderCancelTrigger;
  /** Verilirse yalnızca bu müşterinin siparişi iptal edilebilir. */
  customerId?: string;
}

export interface UnpaidOrderCancelResult {
  outcome: UnpaidOrderCancelOutcome;
  orderNumber?: string;
}

export interface UnpaidOrderCancelTriggerConfig {
  noteLabel: string;
  noteText: string;
  paymentNote: string;
  auditAction: string;
  logMessage: string;
  /** Yalnızca rezervasyonu dolmuş siparişler iptal edilir. */
  requireExpiredReservation: boolean;
  /** Açık (INITIALIZED) ödeme denemesi varsa iptali atla; aksi halde denemeleri kapat. */
  skipWhenOpenAttempt: boolean;
  /** Yalnızca kartlı ödeme siparişleri iptal edilir. */
  requireCardPayment: boolean;
}

export const UNPAID_ORDER_CANCEL_CONFIG: Record<
  UnpaidOrderCancelTrigger,
  UnpaidOrderCancelTriggerConfig
> = {
  RESERVATION_EXPIRED: {
    noteLabel: 'OTOMATİK İPTAL',
    noteText: 'Ödeme süresi dolduğu için sipariş otomatik iptal edildi',
    paymentNote: 'Sipariş rezervasyon süresi dolduğu için ödeme iptal edildi',
    auditAction: 'ORDER_AUTO_CANCELLED_UNPAID',
    logMessage: 'Süresi dolan ödenmemiş sipariş otomatik iptal edildi',
    requireExpiredReservation: true,
    skipWhenOpenAttempt: true,
    requireCardPayment: false,
  },
  CUSTOMER_REQUEST: {
    noteLabel: 'MÜŞTERİ İPTALİ',
    noteText: 'Müşteri ödenmemiş bekleyen siparişi iptal etti',
    paymentNote: 'Müşteri siparişi iptal ettiği için ödeme iptal edildi',
    auditAction: 'ORDER_CUSTOMER_CANCELLED_PENDING',
    logMessage: 'Müşteri bekleyen ödenmemiş siparişi iptal etti',
    requireExpiredReservation: false,
    skipWhenOpenAttempt: false,
    requireCardPayment: true,
  },
};

/**
 * Sipariş için onaylanmış (tahsilatı kabul edilmiş) ödeme denemesi: sipariş artık "ödenmemiş" sayılmaz.
 * REFUND_REQUIRED / REFUND_IN_PROGRESS / REFUNDED denemeleri reddedilmiş/geri alınan tahsilatlara
 * aittir; siparişin ödenmemiş olarak iptal edilmesini ve stok iadesini engellemez.
 */
export const SETTLED_PAYMENT_ATTEMPT_STATUSES: ReadonlySet<PaymentAttemptStatus> =
  new Set<PaymentAttemptStatus>([PaymentAttemptStatus.SUCCEEDED]);
