import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service';
import { UploadService } from '../upload/upload.service';
import { ProductStockStatus } from './dto';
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
    $queryRaw: jest.fn(),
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
      updateMany: jest.fn(),
      delete: jest.fn(),
      create: jest.fn(),
      groupBy: jest.fn(),
      aggregate: jest.fn(),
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

    it('should filter by basePrice when minPrice and maxPrice are provided without stockStatus', async () => {
      mockPrismaService.product.findMany.mockResolvedValue([]);
      mockPrismaService.product.count.mockResolvedValue(0);

      await service.findAll({ minPrice: 100, maxPrice: 500 });

      const findManyArg = mockPrismaService.product.findMany.mock.calls[0][0];
      expect(findManyArg.where).toEqual(
        expect.objectContaining({
          deletedAt: null,
          basePrice: { gte: 100, lte: 500 },
        }),
      );
      expect(findManyArg.where).not.toHaveProperty('price');
      expect(mockPrismaService.product.count).toHaveBeenCalledWith({
        where: findManyArg.where,
      });
    });

    it('should filter by OUT_OF_STOCK status via shared stock CTE', async () => {
      mockPrismaService.$queryRaw
        .mockResolvedValueOnce([{ id: 'product-out-1' }])
        .mockResolvedValueOnce([{ total: 1 }]);
      mockPrismaService.product.findMany.mockResolvedValue([
        {
          ...mockProduct,
          id: 'product-out-1',
          variants: [],
        },
      ]);

      const result = await service.findAll({
        stockStatus: ProductStockStatus.OUT_OF_STOCK,
        page: 1,
        limit: 10,
      });

      expect(mockPrismaService.$queryRaw).toHaveBeenCalledTimes(2);
      const idQuery = mockPrismaService.$queryRaw.mock
        .calls[0][0] as Prisma.Sql;
      expect(idQuery.sql).toContain('WITH product_stock AS');
      expect(idQuery.sql).toContain('COALESCE(SUM(GREATEST(v.stock, 0)), 0)');
      expect(idQuery.sql).toContain('LEFT JOIN variants v');
      expect(idQuery.sql).toContain('p."deletedAt" IS NULL');
      expect(idQuery.sql).toContain('ps.total_stock <= 0');
      expect(idQuery.sql).toContain('LIMIT');
      expect(idQuery.sql).toContain('OFFSET');
      expect(idQuery.values).toEqual([10, 0]);

      expect(mockPrismaService.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: { in: ['product-out-1'] }, deletedAt: null },
        }),
      );
      expect(result.data).toHaveLength(1);
      expect(result.data[0].totalStock).toBe(0);
      expect(result.meta.total).toBe(1);
    });

    it('should filter by LOW_STOCK via parameterized CTE, push down sort/pagination, and preserve SQL order', async () => {
      mockPrismaService.$queryRaw
        .mockResolvedValueOnce([{ id: 'product-id-2' }, { id: 'product-id-1' }])
        .mockResolvedValueOnce([{ total: 12 }]);
      mockPrismaService.product.findMany.mockResolvedValue([
        {
          ...mockProduct,
          id: 'product-id-1',
          name: 'First Returned From DB',
          variants: [
            { ...mockProduct.variants[0], stock: 3 },
            { ...mockProduct.variants[0], id: 'variant-id-neg', stock: -5 },
          ],
        },
        {
          ...mockProduct,
          id: 'product-id-2',
          name: 'Second Returned From DB',
          variants: [{ ...mockProduct.variants[0], stock: 2 }],
        },
      ]);

      const result = await service.findAll({
        stockStatus: ProductStockStatus.LOW_STOCK,
        search: 'blazer',
        categoryId: 'category-id-1',
        isActive: true,
        sortBy: 'basePrice',
        sortOrder: 'asc',
        page: 2,
        limit: 10,
      });

      expect(mockPrismaService.variant.groupBy).not.toHaveBeenCalled();
      expect(mockPrismaService.$queryRaw).toHaveBeenCalledTimes(2);

      const idQuery = mockPrismaService.$queryRaw.mock
        .calls[0][0] as Prisma.Sql;
      expect(idQuery.sql).toContain('WITH product_stock AS');
      expect(idQuery.sql).toContain('p."categoryId" =');
      expect(idQuery.sql).toContain('p."isActive" =');
      expect(idQuery.sql).toContain('ps.total_stock > 0 AND ps.total_stock <=');
      expect(idQuery.sql).toContain('ORDER BY ps."basePrice" ASC, ps.id ASC');
      expect(idQuery.values).toEqual([
        '%blazer%',
        '%blazer%',
        '%blazer%',
        '%blazer%',
        'category-id-1',
        true,
        5,
        10,
        10,
      ]);

      expect(mockPrismaService.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: { in: ['product-id-2', 'product-id-1'] },
            deletedAt: null,
          },
        }),
      );
      expect(result.data.map((p) => p.id)).toEqual([
        'product-id-2',
        'product-id-1',
      ]);
      expect(result.data[1].totalStock).toBe(3);
      expect(result.meta.total).toBe(12);
      expect(result.meta.page).toBe(2);
    });

    it('should return empty page when IN_STOCK CTE matches no products', async () => {
      mockPrismaService.$queryRaw
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ total: 0 }]);

      const result = await service.findAll({
        stockStatus: ProductStockStatus.IN_STOCK,
        page: 1,
        limit: 10,
      });

      expect(result.data).toEqual([]);
      expect(result.meta.total).toBe(0);
      expect(mockPrismaService.product.findMany).not.toHaveBeenCalled();
    });
  });

  describe('getInventoryStats', () => {
    it('should compute all inventory buckets, units, and value in one CTE query', async () => {
      mockPrismaService.$queryRaw.mockResolvedValue([
        {
          totalProducts: 120,
          inStockCount: 83,
          lowStockCount: 22,
          outOfStockCount: 15,
          totalStockUnits: 1850,
          totalStockValue: 245000.5,
        },
      ]);

      const result = await service.getInventoryStats(7);

      expect(mockPrismaService.$queryRaw).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.product.count).not.toHaveBeenCalled();
      expect(mockPrismaService.variant.groupBy).not.toHaveBeenCalled();
      expect(mockPrismaService.variant.aggregate).not.toHaveBeenCalled();

      const statsQuery = mockPrismaService.$queryRaw.mock
        .calls[0][0] as Prisma.Sql;
      expect(statsQuery.sql).toContain('WITH product_stock AS');
      expect(statsQuery.sql).toContain(
        'COALESCE(SUM(GREATEST(v.stock, 0)), 0)',
      );
      expect(statsQuery.sql).toContain('p."deletedAt" IS NULL');
      expect(statsQuery.sql).toContain(
        'COUNT(*) FILTER (WHERE ps.total_stock >',
      );
      expect(statsQuery.sql).toContain(
        'COUNT(*) FILTER (WHERE ps.total_stock > 0 AND ps.total_stock <=',
      );
      expect(statsQuery.sql).toContain(
        'COUNT(*) FILTER (WHERE ps.total_stock <= 0)',
      );
      expect(statsQuery.values).toEqual([7, 7]);

      expect(result).toEqual({
        totalProducts: 120,
        inStockCount: 83,
        lowStockCount: 22,
        outOfStockCount: 15,
        totalStockUnits: 1850,
        totalStockValue: 245000.5,
        threshold: 7,
      });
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

    it('should preserve requested mediaIds order even when prisma returns media in reverse order', async () => {
      const oldMedia = {
        id: 'media-eski',
        url: 'https://example.com/eski.jpg',
        alt: 'Eski',
      };
      const newMedia = {
        id: 'media-yeni',
        url: 'https://example.com/yeni.jpg',
        alt: 'Yeni',
      };

      mockPrismaService.product.findUnique.mockResolvedValue(null);
      mockPrismaService.media.findMany.mockResolvedValueOnce([
        oldMedia,
        newMedia,
      ]);
      mockPrismaService.product.create.mockImplementationOnce(
        async ({ data }) => ({
          ...mockProduct,
          ...data,
        }),
      );

      const result = await service.create({
        name: 'Vitrin Ürünü',
        sku: 'SKU-VITRIN',
        price: 250,
        categoryId: 'category-id-1',
        mediaIds: ['media-yeni', 'media-eski'],
      });

      expect(mockPrismaService.product.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            images: [newMedia, oldMedia],
          }),
        }),
      );
      expect(result.images).toEqual([newMedia, oldMedia]);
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

    it('should sync variants matching old basePrice to new basePrice in same transaction when variants are not sent (D6)', async () => {
      mockPrismaService.product.findFirst.mockResolvedValueOnce({
        ...mockProduct,
        basePrice: 100,
      });
      mockPrismaService.product.update.mockResolvedValueOnce({
        ...mockProduct,
        basePrice: 150,
      });
      mockPrismaService.variant.updateMany.mockResolvedValueOnce({ count: 2 });

      const result = await service.update('product-id-1', { price: 150 });

      expect(result.basePrice).toBe(150);
      expect(mockPrismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.variant.updateMany).toHaveBeenCalledWith({
        where: {
          productId: 'product-id-1',
          price: 100,
        },
        data: {
          price: 150,
        },
      });
    });

    it('should update non-override variants to new basePrice while preserving overrides when variants are sent (D6)', async () => {
      mockPrismaService.product.findFirst.mockResolvedValueOnce({
        ...mockProduct,
        basePrice: 100,
      });
      mockPrismaService.product.update.mockResolvedValueOnce({
        ...mockProduct,
        basePrice: 150,
      });
      mockPrismaService.variant.findMany.mockResolvedValueOnce([
        { id: 'v-std', sku: 'SKU-STD', price: 100, stock: 10 },
        { id: 'v-ovr', sku: 'SKU-OVR', price: 120, stock: 5 },
        { id: 'v-explicit', sku: 'SKU-EXP', price: 100, stock: 8 },
      ]);
      mockPrismaService.variant.update.mockResolvedValue({});

      await service.update('product-id-1', {
        price: 150,
        variants: [
          { sku: 'SKU-STD', price: 100, stock: 10, size: 'M', color: 'Siyah' },
          { sku: 'SKU-OVR', price: 120, stock: 5, size: 'XL', color: 'Siyah' },
          { sku: 'SKU-EXP', price: 135, stock: 8, size: 'L', color: 'Siyah' },
        ],
      });

      expect(mockPrismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.variant.update).toHaveBeenNthCalledWith(1, {
        where: { id: 'v-std' },
        data: expect.objectContaining({ price: 150 }),
      });
      expect(mockPrismaService.variant.update).toHaveBeenNthCalledWith(2, {
        where: { id: 'v-ovr' },
        data: expect.objectContaining({ price: 120 }),
      });
      expect(mockPrismaService.variant.update).toHaveBeenNthCalledWith(3, {
        where: { id: 'v-explicit' },
        data: expect.objectContaining({ price: 135 }),
      });
    });

    it('should preserve mediaIds order when prisma returns media in reverse order and not delete files on reorder only', async () => {
      const oldMedia = {
        id: 'media-eski',
        url: 'https://example.com/eski.jpg',
        alt: 'Eski',
      };
      const newMedia = {
        id: 'media-yeni',
        url: 'https://example.com/yeni.jpg',
        alt: 'Yeni',
      };

      mockPrismaService.product.findFirst.mockResolvedValueOnce({
        ...mockProduct,
        images: [oldMedia, newMedia],
      });
      // DB ters sırada (eski, yeni) döndürüyor
      mockPrismaService.media.findMany.mockResolvedValueOnce([
        oldMedia,
        newMedia,
      ]);
      mockPrismaService.product.update.mockImplementationOnce(
        async ({ data }) => ({
          ...mockProduct,
          images: data.images,
        }),
      );

      const updated = await service.update('product-id-1', {
        mediaIds: ['media-yeni', 'media-eski'],
      });

      expect(mockPrismaService.product.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'product-id-1' },
          data: expect.objectContaining({
            images: [newMedia, oldMedia],
          }),
        }),
      );
      expect(updated.images).toEqual([newMedia, oldMedia]);
      expect(mockUploadService.deleteFile).not.toHaveBeenCalled();

      // mapProductWithStock üzerinden primaryImage yeni vitrin görseli olmalı
      mockPrismaService.product.findMany.mockResolvedValueOnce([
        {
          ...mockProduct,
          images: updated.images,
        },
      ]);
      mockPrismaService.product.count.mockResolvedValueOnce(1);

      const listResult = await service.findAll({ page: 1, limit: 10 });
      expect(listResult.data[0].primaryImage).toBe(newMedia.url);
    });

    it('should delete only removed media files when updating product images', async () => {
      const media1 = {
        id: 'media-1',
        url: 'https://example.com/1.jpg',
        alt: '1',
      };
      const media2 = {
        id: 'media-2',
        url: 'https://example.com/2.jpg',
        alt: '2',
      };
      const media3 = {
        id: 'media-3',
        url: 'https://example.com/3.jpg',
        alt: '3',
      };

      mockPrismaService.product.findFirst.mockResolvedValueOnce({
        ...mockProduct,
        images: [media1, media2],
      });
      mockPrismaService.media.findMany.mockResolvedValueOnce([media2, media3]);
      mockPrismaService.product.update.mockImplementationOnce(
        async ({ data }) => ({
          ...mockProduct,
          images: data.images,
        }),
      );

      await service.update('product-id-1', {
        mediaIds: ['media-3', 'media-2'],
      });

      expect(mockPrismaService.product.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            images: [media3, media2],
          }),
        }),
      );
      expect(mockUploadService.deleteFile).toHaveBeenCalledTimes(1);
      expect(mockUploadService.deleteFile).toHaveBeenCalledWith('media-1');
    });

    it('should warn and skip missing mediaIds during update', async () => {
      const warnSpy = jest
        .spyOn((service as any).logger, 'warn')
        .mockImplementation(() => undefined);
      const existingMedia = {
        id: 'media-1',
        url: 'https://example.com/1.jpg',
        alt: '1',
      };

      mockPrismaService.product.findFirst.mockResolvedValueOnce({
        ...mockProduct,
        images: [existingMedia],
      });
      mockPrismaService.media.findMany.mockResolvedValueOnce([existingMedia]);
      mockPrismaService.product.update.mockImplementationOnce(
        async ({ data }) => ({
          ...mockProduct,
          images: data.images,
        }),
      );

      await service.update('product-id-1', {
        mediaIds: ['media-missing', 'media-1'],
      });

      expect(mockPrismaService.product.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            images: [existingMedia],
          }),
        }),
      );
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('media-missing'),
      );
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('product-id-1'),
      );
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
