import {
  allocateOrderVat,
  allocateProportionally,
  computeInclusiveVat,
  extractIncludedVat,
} from './vat.util';

describe('vat.util', () => {
  describe('extractIncludedVat', () => {
    it('extracts included VAT in cents accurately for standard TR rates', () => {
      expect(extractIncludedVat(12000, 20)).toBe(2000);
      expect(extractIncludedVat(11000, 10)).toBe(1000);
      expect(extractIncludedVat(10100, 1)).toBe(100);
      expect(extractIncludedVat(11800, 18)).toBe(1800);
      expect(extractIncludedVat(10000, 20)).toBe(1667);
    });

    it('returns 0 for zero/negative/non-finite gross or rate', () => {
      expect(extractIncludedVat(12000, 0)).toBe(0);
      expect(extractIncludedVat(12000, -5)).toBe(0);
      expect(extractIncludedVat(0, 20)).toBe(0);
      expect(extractIncludedVat(-1000, 20)).toBe(0);
      expect(extractIncludedVat(Number.NaN, 20)).toBe(0);
      expect(extractIncludedVat(12000, Number.NaN)).toBe(0);
    });
  });

  describe('computeInclusiveVat', () => {
    it('computes inclusive VAT in cents accurately (including shipping amounts)', () => {
      // 29.99 TL @ 20%: 2999 - 2999 / 1.2 = 499.833... -> 500 cents (5.00 TL)
      expect(computeInclusiveVat(2999, 20)).toBe(500);
      // 30.00 TL @ 20%: 3000 - 2500 = 500 cents
      expect(computeInclusiveVat(3000, 20)).toBe(500);
      // 55.00 TL @ 10%: 5500 - 5000 = 500 cents
      expect(computeInclusiveVat(5500, 10)).toBe(500);
      // 101.00 TL @ 1%: 10100 - 10000 = 100 cents
      expect(computeInclusiveVat(10100, 1)).toBe(100);
      // 0% VAT
      expect(computeInclusiveVat(2999, 0)).toBe(0);
    });

    it('returns 0 for zero, negative, or non-finite inputs', () => {
      expect(computeInclusiveVat(0, 20)).toBe(0);
      expect(computeInclusiveVat(-2999, 20)).toBe(0);
      expect(computeInclusiveVat(2999, -10)).toBe(0);
      expect(computeInclusiveVat(Number.NaN, 20)).toBe(0);
      expect(computeInclusiveVat(2999, Number.POSITIVE_INFINITY)).toBe(0);
    });
  });

  describe('allocateProportionally', () => {
    it('distributes remainder using largest remainder so sum matches target exactly', () => {
      const shares = allocateProportionally([10000, 10000, 10000], 5000);
      expect(shares).toEqual([1667, 1667, 1666]);
      expect(shares.reduce((s, v) => s + v, 0)).toBe(5000);
    });

    it('handles zero total or empty weights gracefully', () => {
      expect(allocateProportionally([], 100)).toEqual([]);
      expect(allocateProportionally([100, 200], 0)).toEqual([0, 0]);
    });
  });

  describe('allocateOrderVat', () => {
    it('allocates order-level discount proportionally so sum(line.taxAmount) == order.taxAmount', () => {
      // 2 lines: 120 TL and 60 TL (subtotal 180 TL), order discount 60 TL -> goods net 120 TL, VAT @20% = 20.00 TL
      const allocation = allocateOrderVat(
        [{ lineTotalCents: 12000 }, { lineTotalCents: 6000 }],
        6000,
        20,
      );

      expect(allocation.taxRate).toBe(20);
      expect(allocation.orderTaxCents).toBe(2000);
      expect(allocation.orderTaxAmount).toBe(20);
      expect(allocation.lines[0].netLineGrossCents).toBe(8000);
      expect(allocation.lines[1].netLineGrossCents).toBe(4000);
      expect(allocation.lines[0].taxAmountCents).toBe(1333);
      expect(allocation.lines[1].taxAmountCents).toBe(667);
      const sumLineTaxCents = allocation.lines.reduce(
        (sum, l) => sum + l.taxAmountCents,
        0,
      );
      expect(sumLineTaxCents).toBe(allocation.orderTaxCents);
    });

    it('reconciles 1-cent rounding across 3 identical lines without order discount', () => {
      // 3 x 100.00 TL = 300.00 TL, VAT @20% = 50.00 TL (5000 cents)
      const allocation = allocateOrderVat(
        [
          { lineTotalCents: 10000 },
          { lineTotalCents: 10000 },
          { lineTotalCents: 10000 },
        ],
        0,
        20,
      );

      expect(allocation.orderTaxCents).toBe(5000);
      expect(allocation.orderTaxAmount).toBe(50);
      expect(allocation.lines.map((l) => l.taxAmountCents)).toEqual([
        1667, 1667, 1666,
      ]);
      expect(
        allocation.lines.reduce((sum, l) => sum + l.taxAmountCents, 0),
      ).toBe(5000);
    });

    it('returns 0 VAT when taxRate is 0', () => {
      const allocation = allocateOrderVat([{ lineTotalCents: 15000 }], 0, 0);
      expect(allocation.taxRate).toBe(0);
      expect(allocation.orderTaxAmount).toBe(0);
      expect(allocation.lines[0].taxRate).toBe(0);
      expect(allocation.lines[0].taxAmount).toBe(0);
    });
  });
});
