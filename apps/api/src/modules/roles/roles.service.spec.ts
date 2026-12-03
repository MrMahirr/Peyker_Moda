import { RolesService } from './roles.service';

describe('RolesService', () => {
  const prismaMock = {
    permission: {
      findMany: jest.fn(),
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    role: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
    },
  };

  let service: RolesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new RolesService(prismaMock as never);
  });

  describe('findAllPermissions', () => {
    it('returns deduplicated permissions by resource:action', async () => {
      prismaMock.permission.findMany.mockResolvedValue([
        { resource: 'orders', action: 'read' },
        { resource: 'orders', action: 'read' },
        { resource: 'products', action: 'create' },
      ]);

      const result = await service.findAllPermissions();

      expect(prismaMock.permission.findMany).toHaveBeenCalledWith({
        select: { resource: true, action: true },
        distinct: ['resource', 'action'],
        orderBy: [{ resource: 'asc' }, { action: 'asc' }],
      });
      expect(result).toEqual([
        {
          id: 'orders:read',
          name: 'orders:read',
          resource: 'orders',
          action: 'read',
        },
        {
          id: 'products:create',
          name: 'products:create',
          resource: 'products',
          action: 'create',
        },
      ]);
    });
  });

  describe('assignPermissions', () => {
    it('deduplicates incoming permissions before persisting', async () => {
      prismaMock.role.findUnique.mockResolvedValue({
        id: 'role-1',
        name: 'editor',
        permissions: [],
        _count: { users: 0 },
      });
      prismaMock.permission.deleteMany.mockResolvedValue({ count: 0 });
      prismaMock.permission.createMany.mockResolvedValue({ count: 2 });

      await service.assignPermissions('role-1', {
        permissions: [
          { resource: 'products', action: 'read' },
          { resource: 'products', action: 'read' },
          { resource: 'products', action: 'update' },
        ],
      });

      expect(prismaMock.permission.createMany).toHaveBeenCalledWith({
        data: [
          { roleId: 'role-1', resource: 'products', action: 'read' },
          { roleId: 'role-1', resource: 'products', action: 'update' },
        ],
      });
    });
  });
});
