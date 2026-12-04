import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import {
  CustomerJwtAuthGuard,
  JwtAuthGuard,
} from '../../../common/guards';

/**
 * Hem mağaza müşterilerinin (jwt-customer) hem de yetkili personelin (jwt)
 * ödeme başlatma uç noktasını kullanmasına izin verir.
 */
@Injectable()
export class PaymentAuthGuard implements CanActivate {
  private readonly staffGuard = new JwtAuthGuard();
  private readonly customerGuard = new CustomerJwtAuthGuard();

  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      const staffAuthorized = await this.staffGuard.canActivate(context);
      if (staffAuthorized) {
        return true;
      }
    } catch {
      // Müşteri JWT stratejisi ile devam et
    }

    return (await this.customerGuard.canActivate(context)) as boolean;
  }
}
