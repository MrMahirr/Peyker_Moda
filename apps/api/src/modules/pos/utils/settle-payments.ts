import { BadRequestException } from '@nestjs/common';
import { PaymentMethod } from '@prisma/client';

export interface PaymentInput {
  method: PaymentMethod;
  amount: number;
}

export interface SettledPayment {
  method: PaymentMethod;
  amount: number;
  notes?: string;
}

export interface SettlePaymentsResult {
  settled: SettledPayment[];
  change: number;
  tendered: number;
}

const trAmountFormatter = new Intl.NumberFormat('tr-TR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function toCents(amount: number): number {
  return Math.round(Number((amount * 100).toFixed(6)));
}

function fromCents(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

function formatTrAmount(amount: number): string {
  return trAmountFormatter.format(amount);
}

export function settlePayments(
  payments: ReadonlyArray<PaymentInput>,
  totalAmount: number,
): SettlePaymentsResult {
  const totalCents = toCents(totalAmount);
  const working = payments.map((payment) => {
    const cents = toCents(payment.amount);
    return {
      method: payment.method,
      tenderedCents: cents,
      netCents: cents,
      deductedCents: 0,
    };
  });

  const tenderedCents = working.reduce(
    (sum, entry) => sum + entry.tenderedCents,
    0,
  );

  if (tenderedCents < totalCents) {
    throw new BadRequestException(
      `Yetersiz ödeme. Toplam: ${fromCents(totalCents).toFixed(2)} TL, Ödenen: ${fromCents(tenderedCents).toFixed(2)} TL`,
    );
  }

  const changeCents = tenderedCents - totalCents;
  let remainingChangeCents = changeCents;

  for (
    let index = working.length - 1;
    index >= 0 && remainingChangeCents > 0;
    index -= 1
  ) {
    const entry = working[index];
    if (entry.method !== PaymentMethod.CASH) {
      continue;
    }

    const deduction = Math.min(entry.netCents, remainingChangeCents);
    entry.netCents -= deduction;
    entry.deductedCents = deduction;
    remainingChangeCents -= deduction;
  }

  if (remainingChangeCents > 0) {
    throw new BadRequestException(
      'Kart/havale ile toplamdan fazla ödeme alınamaz',
    );
  }

  const settled: SettledPayment[] = [];
  for (const entry of working) {
    if (entry.netCents <= 0) {
      continue;
    }

    const item: SettledPayment = {
      method: entry.method,
      amount: fromCents(entry.netCents),
    };

    if (entry.method === PaymentMethod.CASH && entry.deductedCents > 0) {
      const tenderedText = formatTrAmount(fromCents(entry.tenderedCents));
      const changeText = formatTrAmount(fromCents(entry.deductedCents));
      item.notes = `Alınan: ${tenderedText} TL · Para üstü: ${changeText} TL`;
    }

    settled.push(item);
  }

  return {
    settled,
    change: fromCents(changeCents),
    tendered: fromCents(tenderedCents),
  };
}
