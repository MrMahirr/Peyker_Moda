import { NotFoundException } from '@nestjs/common';
import type { PaymentProvider } from './payment.provider.interface';
import { PaymentProviderRegistry } from './payment-provider.registry';

function createProvider(
  key: string,
  configured = true,
): jest.Mocked<Pick<PaymentProvider, 'key' | 'isConfigured'>> {
  return {
    key,
    isConfigured: jest.fn().mockReturnValue(configured),
  };
}

describe('PaymentProviderRegistry', () => {
  const asProvider = (
    provider: Pick<PaymentProvider, 'key' | 'isConfigured'>,
  ): PaymentProvider => provider as unknown as PaymentProvider;

  it('resolves registered providers via get/require/has/list', () => {
    const iyzico = asProvider(createProvider('iyzico'));
    const paytr = asProvider(createProvider('paytr'));
    const registry = new PaymentProviderRegistry([iyzico, paytr]);

    expect(registry.get('iyzico')).toBe(iyzico);
    expect(registry.get('paytr')).toBe(paytr);
    expect(registry.get('stripe')).toBeUndefined();
    expect(registry.require('paytr')).toBe(paytr);
    expect(registry.has('iyzico')).toBe(true);
    expect(registry.has('stripe')).toBe(false);
    expect(registry.list()).toEqual([iyzico, paytr]);
  });

  it('require() throws NotFoundException with a Turkish message for unknown keys', () => {
    const registry = new PaymentProviderRegistry([
      asProvider(createProvider('iyzico')),
    ]);

    expect(() => registry.require('stripe')).toThrow(NotFoundException);
    expect(() => registry.require('stripe')).toThrow(
      'Bilinmeyen ödeme sağlayıcısı',
    );
  });

  it('isConfigured() is true only for registered AND configured providers', () => {
    const registry = new PaymentProviderRegistry([
      asProvider(createProvider('iyzico', true)),
      asProvider(createProvider('paytr', false)),
    ]);

    expect(registry.isConfigured('iyzico')).toBe(true);
    expect(registry.isConfigured('paytr')).toBe(false);
    expect(registry.isConfigured('stripe')).toBe(false);
  });

  it('throws when the same key is registered twice', () => {
    expect(
      () =>
        new PaymentProviderRegistry([
          asProvider(createProvider('iyzico')),
          asProvider(createProvider('iyzico')),
        ]),
    ).toThrow(/iyzico/);
  });

  it('supports an empty registry', () => {
    const registry = new PaymentProviderRegistry([]);

    expect(registry.list()).toEqual([]);
    expect(registry.has('iyzico')).toBe(false);
    expect(registry.isConfigured('iyzico')).toBe(false);
  });

  it('list() returns a copy that cannot mutate the registry', () => {
    const registry = new PaymentProviderRegistry([
      asProvider(createProvider('iyzico')),
    ]);

    registry.list().pop();

    expect(registry.has('iyzico')).toBe(true);
  });
});
