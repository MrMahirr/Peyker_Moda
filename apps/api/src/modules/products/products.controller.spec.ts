import { GUARDS_METADATA } from '@nestjs/common/constants';
import { ROLES_KEY } from '../../common/decorators';
import { JwtAuthGuard, RolesGuard } from '../../common/guards';
import { ProductsController } from './products.controller';

describe('ProductsController guards & roles', () => {
  it.each(['findAll', 'search', 'findByBarcode', 'findOne'] as const)(
    'protects %s with JwtAuthGuard, RolesGuard and staff read roles',
    (methodName) => {
      const handler = ProductsController.prototype[methodName];
      const guards = Reflect.getMetadata(GUARDS_METADATA, handler);
      const roles = Reflect.getMetadata(ROLES_KEY, handler);

      expect(guards).toEqual([JwtAuthGuard, RolesGuard]);
      expect(roles).toEqual(['admin', 'manager', 'staff']);
    },
  );
});
