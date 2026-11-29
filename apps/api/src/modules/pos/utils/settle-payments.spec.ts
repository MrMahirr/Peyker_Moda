import { BadRequestException } from '@nestjs/common';
import { PaymentMethod } from '@prisma/client';
import { settlePayments } from './settle-payments';

describe('settlePayments', () => {
  it('tam nakit ödemede net tutarı notsuz döndürür', () => {
    const result = settlePayments(
      [{ method: PaymentMethod.CASH, amount: 250 }],
      250,
    );

    expect(result).toEqual({
      settled: [{ method: PaymentMethod.CASH, amount: 250 }],
      change: 0,
      tendered: 250,
    });
    expect(result.settled[0].notes).toBeUndefined();
  });

  it('tam kart ödemede net tutarı notsuz döndürür', () => {
    const result = settlePayments(
      [{ method: PaymentMethod.CREDIT_CARD, amount: 250 }],
      250,
    );

    expect(result).toEqual({
      settled: [{ method: PaymentMethod.CREDIT_CARD, amount: 250 }],
      change: 0,
      tendered: 250,
    });
  });

  it('nakit fazla ödemede para üstünü düşer ve not ekler', () => {
    const result = settlePayments(
      [{ method: PaymentMethod.CASH, amount: 300 }],
      250,
    );

    expect(result).toEqual({
      settled: [
        {
          method: PaymentMethod.CASH,
          amount: 250,
          notes: 'Alınan: 300,00 TL · Para üstü: 50,00 TL',
        },
      ],
      change: 50,
      tendered: 300,
    });
  });

  it('bölünmüş kart + nakit ödemede para üstünü yalnızca nakitten düşer', () => {
    const result = settlePayments(
      [
        { method: PaymentMethod.CREDIT_CARD, amount: 150 },
        { method: PaymentMethod.CASH, amount: 200 },
      ],
      250,
    );

    expect(result).toEqual({
      settled: [
        { method: PaymentMethod.CREDIT_CARD, amount: 150 },
        {
          method: PaymentMethod.CASH,
          amount: 100,
          notes: 'Alınan: 200,00 TL · Para üstü: 100,00 TL',
        },
      ],
      change: 100,
      tendered: 350,
    });
  });

  it('birden fazla nakit ödemede sondan başa düşer ve sıfıra düşen ödemeyi kaydetmez', () => {
    const result = settlePayments(
      [
        { method: PaymentMethod.CASH, amount: 200 },
        { method: PaymentMethod.CASH, amount: 100 },
      ],
      150,
    );

    expect(result).toEqual({
      settled: [
        {
          method: PaymentMethod.CASH,
          amount: 150,
          notes: 'Alınan: 200,00 TL · Para üstü: 50,00 TL',
        },
      ],
      change: 150,
      tendered: 300,
    });
  });

  it('sadece kart ile toplamdan fazla ödeme yapıldığında BadRequestException fırlatır', () => {
    expect(() =>
      settlePayments([{ method: PaymentMethod.CREDIT_CARD, amount: 300 }], 250),
    ).toThrow(BadRequestException);
    expect(() =>
      settlePayments([{ method: PaymentMethod.CREDIT_CARD, amount: 300 }], 250),
    ).toThrow('Kart/havale ile toplamdan fazla ödeme alınamaz');
  });

  it('havale ile toplamdan fazla ödeme yapıldığında BadRequestException fırlatır', () => {
    expect(() =>
      settlePayments(
        [{ method: PaymentMethod.BANK_TRANSFER, amount: 260 }],
        250,
      ),
    ).toThrow('Kart/havale ile toplamdan fazla ödeme alınamaz');
  });

  it('bölünmüş ödemede nakit para üstünü karşılamıyorsa BadRequestException fırlatır', () => {
    expect(() =>
      settlePayments(
        [
          { method: PaymentMethod.CREDIT_CARD, amount: 260 },
          { method: PaymentMethod.CASH, amount: 40 },
        ],
        250,
      ),
    ).toThrow('Kart/havale ile toplamdan fazla ödeme alınamaz');
  });

  it('yetersiz ödemede BadRequestException fırlatır', () => {
    expect(() =>
      settlePayments([{ method: PaymentMethod.CASH, amount: 200 }], 250),
    ).toThrow(BadRequestException);
    expect(() =>
      settlePayments([{ method: PaymentMethod.CASH, amount: 200 }], 250),
    ).toThrow('Yetersiz ödeme. Toplam: 250.00 TL, Ödenen: 200.00 TL');
  });

  it('kuruş yuvarlamasını doğru yapar ve kayan nokta hatalarını engeller', () => {
    const exactFloatResult = settlePayments(
      [
        { method: PaymentMethod.CREDIT_CARD, amount: 0.1 },
        { method: PaymentMethod.CASH, amount: 0.2 },
      ],
      0.3,
    );

    expect(exactFloatResult).toEqual({
      settled: [
        { method: PaymentMethod.CREDIT_CARD, amount: 0.1 },
        { method: PaymentMethod.CASH, amount: 0.2 },
      ],
      change: 0,
      tendered: 0.3,
    });

    const cashChangeResult = settlePayments(
      [{ method: PaymentMethod.CASH, amount: 100 }],
      19.99 * 3,
    );

    expect(cashChangeResult).toEqual({
      settled: [
        {
          method: PaymentMethod.CASH,
          amount: 59.97,
          notes: 'Alınan: 100,00 TL · Para üstü: 40,03 TL',
        },
      ],
      change: 40.03,
      tendered: 100,
    });
  });
});
