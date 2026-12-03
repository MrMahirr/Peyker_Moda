import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service';
import { UploadService } from '../upload/upload.service';
import { ProductsService } from './products.service';

describe('ProductsService', () => {
  let service: ProductsService;

  const mockProduct = {
    id: 'product-id-1',
    name: 'Test Product',
    slug: 'test-product',
    description: 'Test description',
    sku: 'SKU001',
    barcode: '1234567890',
    price: 100,
    basePrice: 100,
    compareAtPrice: 150,
    stock: 50,
    images: [
      { id: 'media-id-1', url: 'https://example.com/product.jpg', alt: 'Test' },
    ],
    variants: [
      {
        id: 'variant-id-1',
        sku: 'SKU001-S',
        barcode: '9876543210',
        stock: 50,
        size: 'S',
        color: 'Black',
        price: 100,
      },
    ],
    lowStockThreshold: 10,
    isActive: true,
    deletedAt: null,
    categoryId: 'category-id-1',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockPrismaService = {
    $transaction: jest.fn(),
    product: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
    variant: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      create: jest.fn(),
    },
    media: {
      findMany: jest.fn(),
    },
  };

  const mockUploadService = {
    deleteFile: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: UploadService, useValue: mockUploadService },
      ],
    }).compile();

    service = module.get<ProductsService>(ProductsService);
    jest.clearAllMocks();
    mockPrismaService.$transaction.mockImplementation(
      async <T>(cb: (tx: typeof mockPrismaService) => Promise<T>): Promise<T> =>
        cb(mockPrismaService),
    );
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('findAll', () => {
    it('should return paginated products excluding deleted ones', async () => {
      mockPrismaService.product.findMany.mockResolvedValue([mockProduct]);
      mockPrismaService.product.count.mockResolvedValue(1);

      const result = await service.findAll({ page: 1, limit: 10 });

      expect(result.data).toEqual([
        expect.objectContaining({
          ...mockProduct,
          totalStock: 50,
          primaryImage: 'https://example.com/product.jpg',
        }),
      ]);
      expect(result.meta.total).toBe(1);
      expect(mockPrismaService.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ deletedAt: null }),
        }),
      );
    });

    it('should filter by category when provided', async () => {
      mockPrismaService.product.findMany.mockResolvedValue([]);
      mockPrismaService.product.count.mockResolvedValue(0);

      await service.findAll({ categoryId: 'category-id-1' });

      expect(mockPrismaService.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deletedAt: null,
            categoryId: 'category-id-1',
          }),
        }),
      );
    });

    it('should filter by search term when provided', async () => {
      mockPrismaService.product.findMany.mockResolvedValue([]);
      mockPrismaService.product.count.mockResolvedValue(0);

      await service.findAll({ search: 'test' });

      expect(mockPrismaService.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deletedAt: null,
            OR: expect.any(Array),
          }),
        }),
      );
    });
  });

  describe('findOne', () => {
    it('should return product when found and not deleted', async () => {
      mockPrismaService.product.findFirst.mockResolvedValue(mockProduct);

      const result = await service.findOne('product-id-1');

      expect(result).toEqual(
        expect.objectContaining({
          ...mockProduct,
          totalStock: 50,
        }),
      );
      expect(mockPrismaService.product.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'product-id-1', deletedAt: null },
        }),
      );
    });

    it('should throw when product not found or deleted', async () => {
      mockPrismaService.product.findFirst.mockResolvedValue(null);

      await expect(service.findOne('non-existent-id')).rejects.toThrow(
        'Ürün bulunamadı',
      );
    });
  });

  describe('create', () => {
    it('should create a new product', async () => {
      const createDto = {
        name: 'New Product',
        sku: 'SKU002',
        price: 200,
        categoryId: 'category-id-1',
      };
      mockPrismaService.product.findUnique.mockResolvedValue(null);
      mockPrismaService.product.create.mockResolvedValue({
        ...mockProduct,
        ...createDto,
      });

      const result = await service.create(createDto);

      expect(result.name).toBe('New Product');
      expect(mockPrismaService.product.create).toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('should update an existing product', async () => {
      const updateDto = { name: 'Updated Product' };
      mockPrismaService.product.findFirst
        .mockResolvedValueOnce(mockProduct)
        .mockResolvedValueOnce(null);
      mockPrismaService.product.update.mockResolvedValue({
        ...mockProduct,
        ...updateDto,
      });

      const result = await service.update('product-id-1', updateDto);

      expect(result.name).toBe('Updated Product');
      expect(mockPrismaService.product.findFirst).toHaveBeenNthCalledWith(1, {
        where: { id: 'product-id-1', deletedAt: null },
      });
    });

    it('should throw NotFoundException when updating a deleted product', async () => {
      mockPrismaService.product.findFirst.mockResolvedValueOnce(null);

      await expect(
        service.update('deleted-product-id', { name: 'Updated' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('should soft delete product and suffix unique fields on product and variants in a transaction', async () => {
      const fixedDate = new Date('2026-11-29T17:00:00.000Z');
      const expectedMs = fixedDate.getTime();
      jest.useFakeTimers().setSystemTime(fixedDate);

      mockPrismaService.product.findFirst.mockResolvedValue({
        ...mockProduct,
        variants: [
          { id: 'variant-id-1', sku: 'SKU001-S', barcode: '9876543210' },
          { id: 'variant-id-2', sku: 'SKU001-M', barcode: null },
        ],
      });
      mockPrismaService.product.update.mockResolvedValue({});
      mockPrismaService.variant.update.mockResolvedValue({});

      const result = await service.remove('product-id-1');

      expect(result).toEqual({ message: 'Ürün başarıyla silindi' });
      expect(mockPrismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.product.findFirst).toHaveBeenCalledWith({
        where: { id: 'product-id-1', deletedAt: null },
        include: {
          variants: {
            select: { id: true, sku: true, barcode: true },
          },
        },
      });
      expect(mockPrismaService.product.update).toHaveBeenCalledWith({
        where: { id: 'product-id-1' },
        data: {
          deletedAt: fixedDate,
          isActive: false,
          slug: `test-product__deleted_${expectedMs}`,
          sku: `SKU001__deleted_${expectedMs}`,
          barcode: `1234567890__deleted_${expectedMs}`,
        },
      });
      expect(mockPrismaService.variant.update).toHaveBeenCalledTimes(2);
      expect(mockPrismaService.variant.update).toHaveBeenNthCalledWith(1, {
        where: { id: 'variant-id-1' },
        data: {
          sku: `SKU001-S__deleted_${expectedMs}`,
          barcode: `9876543210__deleted_${expectedMs}`,
        },
      });
      expect(mockPrismaService.variant.update).toHaveBeenNthCalledWith(2, {
        where: { id: 'variant-id-2' },
        data: {
          sku: `SKU001-M__deleted_${expectedMs}`,
        },
      });
    });

    it('should omit barcode when product barcode is null', async () => {
      const fixedDate = new Date('2026-11-29T17:00:00.000Z');
      const expectedMs = fixedDate.getTime();
      jest.useFakeTimers().setSystemTime(fixedDate);

      mockPrismaService.product.findFirst.mockResolvedValue({
        ...mockProduct,
        barcode: null,
        variants: [],
      });
      mockPrismaService.product.update.mockResolvedValue({});

      await service.remove('product-id-1');

      expect(mockPrismaService.product.update).toHaveBeenCalledWith({
        where: { id: 'product-id-1' },
        data: {
          deletedAt: fixedDate,
          isActive: false,
          slug: `test-product__deleted_${expectedMs}`,
          sku: `SKU001__deleted_${expectedMs}`,
        },
      });
      expect(mockPrismaService.variant.update).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when product is already deleted or missing', async () => {
      mockPrismaService.product.findFirst.mockResolvedValue(null);

      await expect(service.remove('product-id-1')).rejects.toThrow(
        NotFoundException,
      );
      expect(mockPrismaService.product.update).not.toHaveBeenCalled();
      expect(mockPrismaService.variant.update).not.toHaveBeenCalled();
    });
  });

  describe('updateStock', () => {
    it('should throw NotFoundException when variant belongs to a deleted product', async () => {
      mockPrismaService.variant.findFirst.mockResolvedValue(null);

      await expect(service.updateStock('variant-id-1', 10)).rejects.toThrow(
        NotFoundException,
      );
      expect(mockPrismaService.variant.findFirst).toHaveBeenCalledWith({
        where: { id: 'variant-id-1', product: { deletedAt: null } },
      });
      expect(mockPrismaService.variant.update).not.toHaveBeenCalled();
    });
  });
});
