import {
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from '@prisma/client';

/**
 * Gelir veya kasa hareketi oluşturmayan (yalnızca önceki satıştan kredi aktarımı olan)
 * ödeme yöntemleri. STORE_CREDIT değişim akışında kullanılır ve yeni ciro sayılmaz.
 */
export const NON_REVENUE_PAYMENT_METHODS: readonly PaymentMethod[] = [
  PaymentMethod.STORE_CREDIT,
];

/**
 * Tamamlanmış ve ciro/kasa toplamlarına dahil edilecek ödemeler için ortak Prisma filtresi.
 */
export const REVENUE_PAYMENT_WHERE: Prisma.PaymentWhereInput = {
  status: PaymentStatus.COMPLETED,
  method: { not: PaymentMethod.STORE_CREDIT },
};

/**
 * Ciroya dahil edilecek tamamlanmış CHARGE (tahsilat) ödemeleri için ortak Prisma filtresi.
 */
export const REVENUE_CHARGE_PAYMENT_WHERE: Prisma.PaymentWhereInput = {
  ...REVENUE_PAYMENT_WHERE,
  kind: PaymentKind.CHARGE,
};

/**
 * Cirodan düşülecek tamamlanmış REFUND (iade) ödemeleri için ortak Prisma filtresi.
 */
export const REVENUE_REFUND_PAYMENT_WHERE: Prisma.PaymentWhereInput = {
  ...REVENUE_PAYMENT_WHERE,
  kind: PaymentKind.REFUND,
};

export function isRevenuePaymentMethod(
  method?: PaymentMethod | string | null,
): boolean {
  return !NON_REVENUE_PAYMENT_METHODS.includes(method as PaymentMethod);
}

export function isRevenuePayment(payment: {
  method?: PaymentMethod | string | null;
}): boolean {
  return isRevenuePaymentMethod(payment.method);
}
