import {
  BadRequestException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service';
import { CustomersService } from './customers.service';
import { CreateCustomerDto, UpdateCustomerDto } from './dto';

describe('CustomersService', () => {
  let service: CustomersService;

  const mockPrismaService = {
    customer: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    customerGroup: {
      findUnique: jest.fn(),
    },
    order: {
      aggregate: jest.fn(),
      groupBy: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CustomersService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<CustomersService>(CustomersService);
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('should paginate and search customers including multi-word full names', async () => {
      mockPrismaService.customer.findMany.mockResolvedValue([
        {
          id: 'cust-1',
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          phone: '+90 555 123 45 67',
          email: 'ayse@example.com',
          group: { id: 'group-1', name: 'VIP' },
          _count: { orders: 3 },
        },
      ]);
      mockPrismaService.customer.count.mockResolvedValue(25);
      mockPrismaService.order.groupBy.mockResolvedValue([
        { customerId: 'cust-1', _sum: { totalAmount: 1500 } },
      ]);

      const result = await service.findAll({
        page: 2,
        limit: 20,
        search: 'Ayşe Yılmaz',
        groupId: 'group-1',
      });

      expect(result.meta).toEqual({
        total: 25,
        page: 2,
        limit: 20,
        totalPages: 2,
        hasNextPage: false,
        hasPreviousPage: true,
      });
      expect(result.data[0]).toEqual(
        expect.objectContaining({
          id: 'cust-1',
          totalSpent: 1500,
          orderCount: 3,
        }),
      );
      expect(mockPrismaService.customer.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 20,
          take: 20,
          where: expect.objectContaining({
            groupId: 'group-1',
            isActive: true,
            OR: expect.arrayContaining([
              expect.objectContaining({
                AND: expect.any(Array),
              }),
            ]),
          }),
        }),
      );
    });
  });

  describe('create / update groupId validation', () => {
    it('should throw NotFoundException if provided groupId does not exist on create', async () => {
      mockPrismaService.customer.findFirst.mockResolvedValue(null);
      mockPrismaService.customerGroup.findUnique.mockResolvedValue(null);

      await expect(
        service.create({
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          phone: '+905551234567',
          groupId: '550e8400-e29b-41d4-a716-446655440000',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should allow clearing email with null on update', async () => {
      mockPrismaService.customer.findUnique.mockResolvedValue({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        group: null,
        _count: { orders: 0 },
      });
      mockPrismaService.order.aggregate.mockResolvedValue({
        _sum: { totalAmount: 0 },
      });
      mockPrismaService.customer.update.mockResolvedValue({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: null,
        group: null,
      });

      const updated = await service.update('cust-1', { email: null });

      expect(mockPrismaService.customer.findFirst).not.toHaveBeenCalled();
      expect(mockPrismaService.customer.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'cust-1' },
          data: { email: null },
        }),
      );
      expect(updated.email).toBeNull();
    });

    it('should allow clearing groupId with null on update', async () => {
      mockPrismaService.customer.findUnique.mockResolvedValue({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        group: { id: 'group-1', name: 'VIP', discount: 10 },
        _count: { orders: 0 },
      });
      mockPrismaService.order.aggregate.mockResolvedValue({
        _sum: { totalAmount: 0 },
      });
      mockPrismaService.customer.update.mockResolvedValue({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        groupId: null,
        group: null,
      });

      const updated = await service.update('cust-1', { groupId: null });

      expect(mockPrismaService.customerGroup.findUnique).not.toHaveBeenCalled();
      expect(mockPrismaService.customer.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'cust-1' },
          data: { groupId: null },
        }),
      );
      expect(updated.groupId).toBeNull();
    });
  });

  describe('DTO ValidationPipe (whitelist + forbidNonWhitelisted)', () => {
    const validationPipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    });

    it('accepts valid CreateCustomerDto with groupId and rejects unknown properties', async () => {
      const valid = await validationPipe.transform(
        {
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          phone: '+905551234567',
          groupId: '550e8400-e29b-41d4-a716-446655440000',
        },
        { type: 'body', metatype: CreateCustomerDto },
      );
      expect(valid.groupId).toBe('550e8400-e29b-41d4-a716-446655440000');

      await expect(
        validationPipe.transform(
          {
            firstName: 'Ayşe',
            lastName: 'Yılmaz',
            extraField: 'not-allowed',
          },
          { type: 'body', metatype: CreateCustomerDto },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('accepts UpdateCustomerDto with email null or valid email and rejects invalid email', async () => {
      const cleared = await validationPipe.transform(
        { firstName: 'Ayşe', email: null },
        { type: 'body', metatype: UpdateCustomerDto },
      );
      expect(cleared.email).toBeNull();

      const updated = await validationPipe.transform(
        { email: 'ayse@example.com' },
        { type: 'body', metatype: UpdateCustomerDto },
      );
      expect(updated.email).toBe('ayse@example.com');

      await expect(
        validationPipe.transform(
          { email: 'not-an-email' },
          { type: 'body', metatype: UpdateCustomerDto },
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        validationPipe.transform(
          { email: '' },
          { type: 'body', metatype: UpdateCustomerDto },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('accepts UpdateCustomerDto with groupId null or UUID and rejects invalid UUID', async () => {
      const cleared = await validationPipe.transform(
        { firstName: 'Ayşe', groupId: null },
        { type: 'body', metatype: UpdateCustomerDto },
      );
      expect(cleared.groupId).toBeNull();

      const assigned = await validationPipe.transform(
        { groupId: '550e8400-e29b-41d4-a716-446655440000' },
        { type: 'body', metatype: UpdateCustomerDto },
      );
      expect(assigned.groupId).toBe('550e8400-e29b-41d4-a716-446655440000');

      await expect(
        validationPipe.transform(
          { groupId: 'not-a-uuid' },
          { type: 'body', metatype: UpdateCustomerDto },
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
