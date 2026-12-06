import { GUARDS_METADATA } from '@nestjs/common/constants';
import { ROLES_KEY } from '../../common/decorators';
import { JwtAuthGuard, RolesGuard } from '../../common/guards';
import { CollectionsController } from './collections.controller';

describe('CollectionsController guards & roles', () => {
  it.each(['findAll', 'findOne'] as const)(
    'protects %s with JwtAuthGuard, RolesGuard and staff read roles',
    (methodName) => {
      const handler = CollectionsController.prototype[methodName];
      const guards = Reflect.getMetadata(GUARDS_METADATA, handler);
      const roles = Reflect.getMetadata(ROLES_KEY, handler);

      expect(guards).toEqual([JwtAuthGuard, RolesGuard]);
      expect(roles).toEqual(['admin', 'manager', 'staff']);
    },
  );
});
