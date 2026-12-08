import { fromCents } from './pricing.util';

export interface OrderVatLineInput {
  /** Satır toplamı (satır indirimi sonrası, kuruş) */
  lineTotalCents: number;
}

export interface AllocatedOrderLineVat {
  /** Satır için kaydedilen KDV oranı (0..100) */
  taxRate: number;
  /** Satıra dağıtılan sipariş indirimi sonrası net ürün tutarı (kuruş) */
  netLineGrossCents: number;
  /** Satır KDV tutarı (kuruş) */
  taxAmountCents: number;
  /** Satır KDV tutarı (TL) */
  taxAmount: number;
}

export interface OrderVatAllocation {
  /** Sipariş satırları için kaydedilen KDV oranı (0..100) */
  taxRate: number;
  /** Ürün satırları KDV toplamı (kuruş); tüm satır KDV toplamına eşittir. Kargo KDV'si ayrı hesaplanır. */
  orderTaxCents: number;
  /** Ürün satırları KDV toplamı (TL); tüm satır KDV toplamına eşittir. Kargo KDV'si ayrı hesaplanır. */
  orderTaxAmount: number;
  /** Satır bazlı KDV kırılımı */
  lines: AllocatedOrderLineVat[];
}

/**
 * KDV dahil brüt tutardan (kuruş) KDV tutarını (kuruş) ayrıştırır.
 * Formül: round(grossCents * rate / (100 + rate))
 */
export function extractIncludedVat(grossCents: number, rate: number): number {
  if (
    !Number.isFinite(grossCents) ||
    grossCents <= 0 ||
    !Number.isFinite(rate) ||
    rate <= 0
  ) {
    return 0;
  }

  return Math.round(Number(((grossCents * rate) / (100 + rate)).toFixed(6)));
}

/**
 * KDV dahil brüt tutardan (kuruş) KDV tutarını (kuruş) hesaplar.
 * `extractIncludedVat` ile aynı formülü kullanır (alias).
 */
export function computeInclusiveVat(amountCents: number, rate: number): number {
  return extractIncludedVat(amountCents, rate);
}

/**
 * Belirli bir tamsayı toplamını (kuruş) ağırlıklara göre orantılı dağıtır (en büyük kalan yöntemi).
 * Dağıtılan tutarların toplamı her zaman `totalToAllocateCents` değerine birebir eşittir.
 */
export function allocateProportionally(
  weights: readonly number[],
  totalToAllocateCents: number,
): number[] {
  if (weights.length === 0) {
    return [];
  }

  const sanitizedWeights = weights.map((w) =>
    Number.isFinite(w) && w > 0 ? w : 0,
  );
  const weightSum = sanitizedWeights.reduce((sum, w) => sum + w, 0);

  if (
    !Number.isFinite(totalToAllocateCents) ||
    totalToAllocateCents <= 0 ||
    weightSum <= 0
  ) {
    return weights.map(() => 0);
  }

  const target = Math.round(totalToAllocateCents);
  const exactShares = sanitizedWeights.map((w) => (target * w) / weightSum);
  const floored = exactShares.map((share) => Math.floor(share));
  let remainder = target - floored.reduce((sum, v) => sum + v, 0);

  const rankedIndices = exactShares
    .map((share, index) => ({
      index,
      fraction: share - floored[index],
      weight: sanitizedWeights[index],
    }))
    .sort((a, b) => {
      if (Math.abs(b.fraction - a.fraction) > 1e-9) {
        return b.fraction - a.fraction;
      }
      return b.weight - a.weight || a.index - b.index;
    });

  for (let i = 0; i < rankedIndices.length && remainder > 0; i += 1) {
    floored[rankedIndices[i].index] += 1;
    remainder -= 1;
  }

  return floored;
}

/**
 * Sipariş satırları (mal bedeli) için KDV anlık görüntüsünü (snapshot) hesaplar.
 *
 * Kurallar:
 * - Fiyatlar KDV dahil kabul edilir.
 * - Bu fonksiyon yalnızca ürün satırlarını dağıtır (`sum(line.taxAmount) === orderTaxAmount`).
 * - Kargo KDV'si `computeInclusiveVat(shippingCostCents, shippingTaxRate)` ile ayrı hesaplanır
 *   ve sipariş toplam KDV'sine eklenir: `sum(line.taxAmount) + shippingTaxAmount === order.taxAmount`.
 * - Sipariş seviyesi indirim / kupon, satır toplamlarına (satır indirimi sonrası) orantılı
 *   dağıtılır ve satır KDV'leri en büyük kalan yöntemiyle yuvarlanır.
 */
export function allocateOrderVat(
  lines: readonly OrderVatLineInput[],
  orderDiscountCents: number,
  taxRate: number,
): OrderVatAllocation {
  const safeRate =
    Number.isFinite(taxRate) && taxRate > 0 ? Math.round(taxRate) : 0;

  if (lines.length === 0) {
    return {
      taxRate: safeRate,
      orderTaxCents: 0,
      orderTaxAmount: 0,
      lines: [],
    };
  }

  const lineGrossCents = lines.map((line) =>
    Math.max(0, Math.round(line.lineTotalCents)),
  );
  const subtotalCents = lineGrossCents.reduce((sum, c) => sum + c, 0);
  const clampedDiscountCents = Math.max(
    0,
    Math.min(Math.round(orderDiscountCents || 0), subtotalCents),
  );

  // Sipariş indirimi satırlara orantılı dağıtılır
  const allocatedDiscounts = allocateProportionally(
    lineGrossCents,
    clampedDiscountCents,
  );
  const netLineGrossList = lineGrossCents.map((gross, idx) =>
    Math.max(0, gross - allocatedDiscounts[idx]),
  );

  const goodsNetGrossCents = netLineGrossList.reduce((sum, c) => sum + c, 0);
  const orderTaxCents = extractIncludedVat(goodsNetGrossCents, safeRate);

  // Satır KDV'leri, toplamı kesin olarak `orderTaxCents` olacak şekilde orantılı dağıtılır
  const lineTaxCentsList = allocateProportionally(
    netLineGrossList,
    orderTaxCents,
  );

  return {
    taxRate: safeRate,
    orderTaxCents,
    orderTaxAmount: fromCents(orderTaxCents),
    lines: netLineGrossList.map((netLineGrossCents, idx) => ({
      taxRate: safeRate,
      netLineGrossCents,
      taxAmountCents: lineTaxCentsList[idx],
      taxAmount: fromCents(lineTaxCentsList[idx]),
    })),
  };
}
