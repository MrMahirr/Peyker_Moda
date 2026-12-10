import { createPaytrPaymentProvider } from './payment.module';
import type { ConfigService } from '@nestjs/config';

describe('createPaytrPaymentProvider', () => {
  it('uses the storefront payment return route for both PayTR outcomes', () => {
    const values: Record<string, string> = {
      STOREFRONT_URL: 'https://shop.example.test/',
    };
    const config = {
      get: (key: string) => values[key],
    } as unknown as ConfigService;

    const provider = createPaytrPaymentProvider(config) as unknown as {
      okUrl: string;
      failUrl: string;
    };

    expect(provider.okUrl).toBe('https://shop.example.test/odeme/donus');
    expect(provider.failUrl).toBe('https://shop.example.test/odeme/donus');
  });
});
