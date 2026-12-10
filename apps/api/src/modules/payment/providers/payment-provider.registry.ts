import { Injectable, NotFoundException } from '@nestjs/common';
import type { PaymentProvider } from './payment.provider.interface';

/**
 * Kayıtlı ödeme sağlayıcılarını key ile çözen basit kayıt defteri.
 * Ayarlara veya veritabanına bağımlı değildir (döngüsel bağımlılık yaratmaz);
 * hangi sağlayıcının aktif olduğu kararı çağıran serviste verilir.
 */
@Injectable()
export class PaymentProviderRegistry {
  private readonly providers = new Map<string, PaymentProvider>();

  constructor(providers: PaymentProvider[]) {
    for (const provider of providers) {
      if (this.providers.has(provider.key)) {
        throw new Error(
          `Ödeme sağlayıcısı birden fazla kez kaydedildi: ${provider.key}`,
        );
      }
      this.providers.set(provider.key, provider);
    }
  }

  get(key: string): PaymentProvider | undefined {
    return this.providers.get(key);
  }

  require(key: string): PaymentProvider {
    const provider = this.providers.get(key);
    if (!provider) {
      throw new NotFoundException('Bilinmeyen ödeme sağlayıcısı');
    }
    return provider;
  }

  has(key: string): boolean {
    return this.providers.has(key);
  }

  list(): PaymentProvider[] {
    return [...this.providers.values()];
  }

  /** Kayıtlı ve yapılandırılmış mı? Kayıtsız key için `false` döner. */
  isConfigured(key: string): boolean {
    return this.providers.get(key)?.isConfigured() ?? false;
  }
}
