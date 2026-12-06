import {
  Injectable,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { UploadService } from '../upload/upload.service';
import {
  CreateProductDto,
  UpdateProductDto,
  ProductQueryDto,
  ProductStockStatus,
} from './dto';
import {
  slugify,
  getPaginationParams,
  createPaginatedResult,
  generateBarcode,
  toCents,
  orderMediaByIds,
} from '../../common/utils';
import { LOW_STOCK_THRESHOLD, NOT_DELETED } from './products.constants';

export { NOT_DELETED };

const PRODUCT_LIST_INCLUDE = {
  category: { select: { id: true, name: true, slug: true } },
  variants: {
    select: {
      id: true,
      sku: true,
      stock: true,
      size: true,
      color: true,
      price: true,
    },
  },
} as const;

const ALLOWED_SORT_FIELDS: Record<string, string> = {
  name: 'name',
  sku: 'sku',
  price: 'basePrice',
  basePrice: 'basePrice',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
};

const STOCK_SORT_ORDER_SQL: Record<
  string,
  { asc: Prisma.Sql; desc: Prisma.Sql }
> = {
  name: {
    asc: Prisma.sql`ps.name ASC, ps.id ASC`,
    desc: Prisma.sql`ps.name DESC, ps.id DESC`,
  },
  sku: {
    asc: Prisma.sql`ps.sku ASC, ps.id ASC`,
    desc: Prisma.sql`ps.sku DESC, ps.id DESC`,
  },
  basePrice: {
    asc: Prisma.sql`ps."basePrice" ASC, ps.id ASC`,
    desc: Prisma.sql`ps."basePrice" DESC, ps.id DESC`,
  },
  createdAt: {
    asc: Prisma.sql`ps."createdAt" ASC, ps.id ASC`,
    desc: Prisma.sql`ps."createdAt" DESC, ps.id DESC`,
  },
  updatedAt: {
    asc: Prisma.sql`ps."updatedAt" ASC, ps.id ASC`,
    desc: Prisma.sql`ps."updatedAt" DESC, ps.id DESC`,
  },
};

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    private prisma: PrismaService,
    private uploadService: UploadService,
  ) {}

  private withDeletedSuffix(value: string, deletedAtMs: number): string {
    return `${value}__deleted_${deletedAtMs}`;
  }

  private escapeLikePattern(value: string): string {
    return value.replace(/[\\%_]/g, '\\$&');
  }

  private calculatePositiveTotalStock(
    variants: Array<{ stock: number }>,
  ): number {
    return variants.reduce((sum, v) => sum + Math.max(v.stock, 0), 0);
  }

  private async resolveOrderedProductMedia(
    mediaIds: string[],
    context: { productId?: string; productName?: string },
  ): Promise<Array<{ id: string; url: string; alt: string | null }>> {
    if (mediaIds.length === 0) {
      return [];
    }

    const uniqueIds = Array.from(new Set(mediaIds));
    const mediaRows = await this.prisma.media.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true, url: true, alt: true },
    });

    const { ordered, missingIds } = orderMediaByIds(mediaIds, mediaRows);

    if (missingIds.length > 0) {
      const productLabel = [
        context.productId ? `id=${context.productId}` : null,
        context.productName ? `ad="${context.productName}"` : null,
      ]
        .filter(Boolean)
        .join(', ');
      this.logger.warn(
        `Ürün görselleri çözümlenirken bulunamayan medya kayıtları atlandı (${productLabel || 'yeni ürün'}): ${missingIds.join(', ')}`,
      );
    }

    return ordered;
  }

  private mapProductWithStock<
    T extends {
      variants: Array<{ stock: number }>;
      images: unknown;
    },
  >(product: T) {
    return {
      ...product,
      totalStock: this.calculatePositiveTotalStock(product.variants),
      primaryImage:
        Array.isArray(product.images) && product.images.length > 0
          ? product.images[0].url || null
          : null,
    };
  }

  /**
   * Tek doğruluk kaynağı: silinmemiş ürünler için varyant bazlı pozitif toplam stok ve değer CTE'si.
   * total_stock = SUM(GREATEST(stock, 0)), varyantsız ürünler için 0.
   */
  private buildProductStockCte(
    productConditions: Prisma.Sql[] = [],
  ): Prisma.Sql {
    const whereConditions: Prisma.Sql[] = [
      Prisma.sql`p."deletedAt" IS NULL`,
      ...productConditions,
    ];
    const whereClause = Prisma.join(whereConditions, ' AND ');

    return Prisma.sql`
      WITH product_stock AS (
        SELECT
          p.id,
          p.name,
          p.sku,
          p."basePrice",
          p."createdAt",
          p."updatedAt",
          COALESCE(SUM(GREATEST(v.stock, 0)), 0)::int AS total_stock,
          COALESCE(SUM(GREATEST(v.stock, 0) * COALESCE(v.price, p."basePrice")), 0)::float AS stock_value
        FROM products p
        LEFT JOIN variants v ON v."productId" = p.id
        WHERE ${whereClause}
        GROUP BY p.id, p.name, p.sku, p."basePrice", p."createdAt", p."updatedAt"
      )
    `;
  }

  private buildStockStatusCondition(
    stockStatus: ProductStockStatus,
    threshold = LOW_STOCK_THRESHOLD,
  ): Prisma.Sql {
    switch (stockStatus) {
      case ProductStockStatus.OUT_OF_STOCK:
        return Prisma.sql`ps.total_stock <= 0`;
      case ProductStockStatus.LOW_STOCK:
        return Prisma.sql`ps.total_stock > 0 AND ps.total_stock <= ${threshold}`;
      case ProductStockStatus.IN_STOCK:
        return Prisma.sql`ps.total_stock > ${threshold}`;
    }
  }

  private buildProductFilterSqlConditions(
    query: ProductQueryDto,
  ): Prisma.Sql[] {
    const conditions: Prisma.Sql[] = [];

    if (query.search) {
      const pattern = `%${this.escapeLikePattern(query.search)}%`;
      conditions.push(
        Prisma.sql`(
          p.name ILIKE ${pattern} ESCAPE '\\'
          OR p.sku ILIKE ${pattern} ESCAPE '\\'
          OR p.barcode ILIKE ${pattern} ESCAPE '\\'
          OR p.brand ILIKE ${pattern} ESCAPE '\\'
        )`,
      );
    }

    if (query.categoryId) {
      conditions.push(Prisma.sql`p."categoryId" = ${query.categoryId}`);
    }

    if (query.brand) {
      const brandPattern = `%${this.escapeLikePattern(query.brand)}%`;
      conditions.push(Prisma.sql`p.brand ILIKE ${brandPattern} ESCAPE '\\'`);
    }

    if (query.minPrice !== undefined) {
      conditions.push(Prisma.sql`p."basePrice" >= ${query.minPrice}`);
    }

    if (query.maxPrice !== undefined) {
      conditions.push(Prisma.sql`p."basePrice" <= ${query.maxPrice}`);
    }

    if (query.inStock !== undefined) {
      conditions.push(
        query.inStock
          ? Prisma.sql`EXISTS (SELECT 1 FROM variants v_in WHERE v_in."productId" = p.id AND v_in.stock > 0)`
          : Prisma.sql`NOT EXISTS (SELECT 1 FROM variants v_in WHERE v_in."productId" = p.id AND v_in.stock <> 0)`,
      );
    }

    if (query.isFeatured !== undefined) {
      conditions.push(Prisma.sql`p."isFeatured" = ${query.isFeatured}`);
    }

    if (query.isActive !== undefined) {
      conditions.push(Prisma.sql`p."isActive" = ${query.isActive}`);
    }

    return conditions;
  }

  /**
   * Ürün listesi (filtreleme ve sayfalama ile)
   */
  async findAll(query: ProductQueryDto) {
    const { page, limit, skip } = getPaginationParams(query);

    const hasAllowedSort = Boolean(
      query.sortBy && ALLOWED_SORT_FIELDS[query.sortBy],
    );
    const sortField = hasAllowedSort
      ? ALLOWED_SORT_FIELDS[query.sortBy as string]
      : 'createdAt';
    const sortDirection: 'asc' | 'desc' = hasAllowedSort
      ? query.sortOrder === 'desc'
        ? 'desc'
        : 'asc'
      : 'desc';

    if (query.stockStatus) {
      const productConditions = this.buildProductFilterSqlConditions(query);
      const stockCte = this.buildProductStockCte(productConditions);
      const statusCondition = this.buildStockStatusCondition(
        query.stockStatus,
        LOW_STOCK_THRESHOLD,
      );
      const orderBySql = STOCK_SORT_ORDER_SQL[sortField][sortDirection];

      const [pageIdRows, countRows] = await Promise.all([
        this.prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
          ${stockCte}
          SELECT ps.id
          FROM product_stock ps
          WHERE ${statusCondition}
          ORDER BY ${orderBySql}
          LIMIT ${limit}
          OFFSET ${skip}
        `),
        this.prisma.$queryRaw<Array<{ total: number | bigint | string }>>(
          Prisma.sql`
            ${stockCte}
            SELECT COUNT(*)::int AS total
            FROM product_stock ps
            WHERE ${statusCondition}
          `,
        ),
      ]);

      const total = Number(countRows[0]?.total ?? 0);
      const pageIds = pageIdRows.map((row) => row.id);
      if (pageIds.length === 0) {
        return createPaginatedResult([], total, page, limit);
      }

      const products = await this.prisma.product.findMany({
        where: { id: { in: pageIds }, ...NOT_DELETED },
        include: PRODUCT_LIST_INCLUDE,
      });

      const productById = new Map(
        products.map((product) => [product.id, product]),
      );
      const orderedProducts = pageIds
        .map((id) => productById.get(id))
        .filter((product): product is (typeof products)[number] =>
          Boolean(product),
        );

      return createPaginatedResult(
        orderedProducts.map((product) => this.mapProductWithStock(product)),
        total,
        page,
        limit,
      );
    }

    const where: any = { ...NOT_DELETED };

    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { sku: { contains: query.search, mode: 'insensitive' } },
        { barcode: { contains: query.search, mode: 'insensitive' } },
        { brand: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }

    if (query.brand) {
      where.brand = { contains: query.brand, mode: 'insensitive' };
    }

    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      where.basePrice = {};
      if (query.minPrice !== undefined) {
        where.basePrice.gte = query.minPrice;
      }
      if (query.maxPrice !== undefined) {
        where.basePrice.lte = query.maxPrice;
      }
    }

    if (query.inStock !== undefined) {
      where.variants = query.inStock
        ? { some: { stock: { gt: 0 } } }
        : { every: { stock: 0 } };
    }

    if (query.isFeatured !== undefined) {
      where.isFeatured = query.isFeatured;
    }

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    const orderBy: Record<string, 'asc' | 'desc'> = {
      [sortField]: sortDirection,
    };

    const [products, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: PRODUCT_LIST_INCLUDE,
      }),
      this.prisma.product.count({ where }),
    ]);

    const productsWithStock = products.map((product) =>
      this.mapProductWithStock(product),
    );

    return createPaginatedResult(productsWithStock, total, page, limit);
  }

  /**
   * Envanter özet istatistikleri (tek CTE sorgusu ile COUNT FILTER + toplam adet/değer)
   */
  async getInventoryStats(threshold = LOW_STOCK_THRESHOLD) {
    const stockCte = this.buildProductStockCte();
    const inCondition = this.buildStockStatusCondition(
      ProductStockStatus.IN_STOCK,
      threshold,
    );
    const lowCondition = this.buildStockStatusCondition(
      ProductStockStatus.LOW_STOCK,
      threshold,
    );
    const outCondition = this.buildStockStatusCondition(
      ProductStockStatus.OUT_OF_STOCK,
      threshold,
    );

    const rows = await this.prisma.$queryRaw<
      Array<{
        totalProducts: number | bigint | string;
        inStockCount: number | bigint | string;
        lowStockCount: number | bigint | string;
        outOfStockCount: number | bigint | string;
        totalStockUnits: number | bigint | string;
        totalStockValue: number | string | null;
      }>
    >(Prisma.sql`
      ${stockCte}
      SELECT
        COUNT(*)::int AS "totalProducts",
        COUNT(*) FILTER (WHERE ${inCondition})::int AS "inStockCount",
        COUNT(*) FILTER (WHERE ${lowCondition})::int AS "lowStockCount",
        COUNT(*) FILTER (WHERE ${outCondition})::int AS "outOfStockCount",
        COALESCE(SUM(ps.total_stock), 0)::int AS "totalStockUnits",
        COALESCE(SUM(ps.stock_value), 0)::float AS "totalStockValue"
      FROM product_stock ps
    `);

    const row = rows[0];

    return {
      totalProducts: Number(row?.totalProducts ?? 0),
      inStockCount: Number(row?.inStockCount ?? 0),
      lowStockCount: Number(row?.lowStockCount ?? 0),
      outOfStockCount: Number(row?.outOfStockCount ?? 0),
      totalStockUnits: Number(row?.totalStockUnits ?? 0),
      totalStockValue: Number(row?.totalStockValue ?? 0),
      threshold,
    };
  }

  /**
   * Tekil ürün getir
   */
  async findOne(id: string) {
    const product = await this.prisma.product.findFirst({
      where: { id, ...NOT_DELETED },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        variants: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!product) {
      throw new NotFoundException('Ürün bulunamadı');
    }

    return {
      ...product,
      totalStock: this.calculatePositiveTotalStock(product.variants),
    };
  }

  /**
   * Barkod ile ürün ara (POS için)
   */
  async findByBarcode(barcode: string) {
    const product = await this.prisma.product.findFirst({
      where: { barcode, ...NOT_DELETED },
      include: { variants: true },
    });

    if (!product) {
      const variant = await this.prisma.variant.findFirst({
        where: { barcode, product: NOT_DELETED },
        include: {
          product: { include: { variants: true } },
        },
      });

      if (variant) {
        return {
          ...variant.product,
          selectedVariant: variant,
        };
      }
    }

    if (!product) {
      throw new NotFoundException('Ürün bulunamadı');
    }

    return product;
  }

  /**
   * Ürün arama
   */
  async search(term: string, limit = 10) {
    const products = await this.prisma.product.findMany({
      where: {
        ...NOT_DELETED,
        isActive: true,
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { sku: { contains: term, mode: 'insensitive' } },
          { barcode: { contains: term, mode: 'insensitive' } },
        ],
      },
      take: limit,
      include: { variants: { select: { stock: true } } },
    });

    return products.map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      price: p.basePrice,
      image:
        Array.isArray(p.images) && p.images.length > 0
          ? (p.images[0] as any).url || null
          : null,
      totalStock: this.calculatePositiveTotalStock(p.variants),
    }));
  }

  /**
   * Yeni ürün oluştur
   */
  async create(createProductDto: CreateProductDto) {
    const slug = slugify(createProductDto.name);

    let uniqueSlug = slug;
    let counter = 1;
    while (
      await this.prisma.product.findUnique({ where: { slug: uniqueSlug } })
    ) {
      uniqueSlug = `${slug}-${counter}`;
      counter++;
    }

    const { price, comparePrice, variants, mediaIds, ...rest } =
      createProductDto;

    const mediaData = mediaIds?.length
      ? await this.resolveOrderedProductMedia(mediaIds, {
          productName: createProductDto.name,
        })
      : [];

    const processedVariants: any[] = [];
    if (variants?.length) {
      for (const v of variants) {
        let barcode = v.barcode;
        if (!barcode) {
          barcode = generateBarcode();
          // Çakışma kontrolü
          for (let i = 0; i < 5; i++) {
            const existingBarcode = await this.prisma.variant.findUnique({
              where: { barcode },
            });
            if (!existingBarcode) break;
            barcode = generateBarcode();
          }
        }
        processedVariants.push({
          ...v,
          barcode,
          price: v.price ?? price,
          stock: v.stock ?? 0,
        });
      }
    }

    const product = await this.prisma.product.create({
      data: {
        ...rest,
        basePrice: price,
        salePrice: comparePrice,
        slug: uniqueSlug,
        images: mediaData as any, // Cast to any to bypass Prisma Json strict typing
        variants: processedVariants.length
          ? {
              create: processedVariants,
            }
          : undefined,
      },
      include: {
        category: { select: { id: true, name: true } },
        variants: true,
      },
    });

    this.logger.log(`Yeni ürün oluşturuldu: ${product.name}`);
    return product;
  }

  /**
   * Ürün güncelle
   */
  async update(id: string, updateProductDto: UpdateProductDto) {
    const existingProduct = await this.prisma.product.findFirst({
      where: { id, ...NOT_DELETED },
    });

    if (!existingProduct) {
      throw new NotFoundException('Ürün bulunamadı');
    }

    const { mediaIds, variants, price, comparePrice, ...rest } =
      updateProductDto;
    const data: any = { ...rest };

    if (price !== undefined) {
      data.basePrice = price;
    }
    if (comparePrice !== undefined) {
      data.salePrice = comparePrice;
    }

    if (updateProductDto.name) {
      const slug = slugify(updateProductDto.name);
      let uniqueSlug = slug;
      let counter = 1;

      while (true) {
        const existing = await this.prisma.product.findFirst({
          where: { slug: uniqueSlug, NOT: { id } },
        });
        if (!existing) break;
        uniqueSlug = `${slug}-${counter}`;
        counter++;
      }
      data.slug = uniqueSlug;
    }

    // Medya güncellemesi varsa (Orphaned file cleanup)
    if (mediaIds !== undefined) {
      let oldMediaIds: string[] = [];
      if (Array.isArray(existingProduct.images)) {
        oldMediaIds = existingProduct.images
          .map((m: any) => m.id)
          .filter(Boolean);
      }

      // Yeni media datalarını istenen sırayla çek
      const newMediaData = await this.resolveOrderedProductMedia(mediaIds, {
        productId: id,
        productName: updateProductDto.name ?? existingProduct.name,
      });
      data.images = newMediaData as any; // Cast to any to bypass Prisma Json strict typing

      // Artık kullanılmayan (silinen) resimleri S3'ten uçur
      const incomingMediaIdSet = new Set(mediaIds);
      const removedMediaIds = Array.from(new Set(oldMediaIds)).filter(
        (oldId) => !incomingMediaIdSet.has(oldId),
      );
      for (const removedId of removedMediaIds) {
        // UploadService hatayı yutmayabilir, DB transaction vs için senkron bekle ya da fire and forget yap
        try {
          await this.uploadService.deleteFile(removedId);
        } catch (err) {
          this.logger.warn(
            `Ürün resmi tamamen silinemedi (S3 Orphaned): ${removedId} - ${err.message}`,
          );
        }
      }
    }

    const oldBasePriceCents = toCents(Number(existingProduct.basePrice));
    const basePriceChanged =
      data.basePrice !== undefined &&
      toCents(Number(data.basePrice)) !== oldBasePriceCents;

    const product = await this.prisma.$transaction(async (tx) => {
      const updatedProduct = await tx.product.update({
        where: { id },
        data,
        include: {
          category: { select: { id: true, name: true } },
        },
      });

      // Varyant güncelleme işlemleri (Upsert / Soft Delete)
      if (variants) {
        const currentVariants = await tx.variant.findMany({
          where: { productId: id },
        });
        const incomingSkus = variants.map((v) => v.sku);

        // Gelen listede olmayanları silmeyi dene, hata alırsan (ilişki varsa) pasif yapıp stoğunu sıfırla
        const variantsToDelete = currentVariants.filter(
          (v) => !incomingSkus.includes(v.sku),
        );
        for (const v of variantsToDelete) {
          try {
            await tx.variant.delete({ where: { id: v.id } });
          } catch (e) {
            await tx.variant.update({
              where: { id: v.id },
              data: { isActive: false, stock: 0 },
            });
          }
        }

        // Yeni gelenleri ekle veya mevcut olanları güncelle
        for (const v of variants) {
          const existing = currentVariants.find((cv) => cv.sku === v.sku);
          if (existing) {
            const existingMatchesOldBase =
              basePriceChanged &&
              existing.price !== null &&
              existing.price !== undefined &&
              toCents(Number(existing.price)) === oldBasePriceCents;
            const incomingMatchesOldBase =
              basePriceChanged &&
              v.price !== undefined &&
              toCents(Number(v.price)) === oldBasePriceCents;
            const resolvedPrice =
              v.price === undefined
                ? existingMatchesOldBase
                  ? data.basePrice
                  : existing.price
                : existingMatchesOldBase && incomingMatchesOldBase
                  ? data.basePrice
                  : v.price;

            await tx.variant.update({
              where: { id: existing.id },
              data: {
                price: resolvedPrice,
                stock: v.stock ?? existing.stock,
                size: v.size,
                color: v.color,
                colorCode: v.colorCode,
                barcode: v.barcode,
                isActive: true,
              },
            });
          } else {
            let barcode = v.barcode;
            if (!barcode) {
              barcode = generateBarcode();
              for (let i = 0; i < 5; i++) {
                const existingBarcode = await tx.variant.findUnique({
                  where: { barcode },
                });
                if (!existingBarcode) break;
                barcode = generateBarcode();
              }
            }

            await tx.variant.create({
              data: {
                ...v,
                barcode,
                productId: id,
                price: v.price ?? data.basePrice ?? existingProduct.basePrice,
                stock: v.stock ?? 0,
                isActive: true,
              },
            });
          }
        }
      } else if (basePriceChanged) {
        // Ürün baz fiyatı değiştiğinde eski baz fiyata eşit olan varyantları yeni baz fiyata senkronize et
        // (aksi halde sessizce override'a dönüşürler)
        await tx.variant.updateMany({
          where: {
            productId: id,
            price: existingProduct.basePrice,
          },
          data: {
            price: data.basePrice,
          },
        });
      }

      return updatedProduct;
    });

    this.logger.log(`Ürün güncellendi: ${product.name}`);
    return product;
  }

  /**
   * Ürün sil (soft delete)
   */
  async remove(id: string) {
    const deletedAt = new Date();
    const deletedAtMs = deletedAt.getTime();

    const productName = await this.prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id, ...NOT_DELETED },
        include: {
          variants: {
            select: { id: true, sku: true, barcode: true },
          },
        },
      });

      if (!product) {
        throw new NotFoundException('Ürün bulunamadı');
      }

      await tx.product.update({
        where: { id: product.id },
        data: {
          deletedAt,
          isActive: false,
          slug: this.withDeletedSuffix(product.slug, deletedAtMs),
          sku: this.withDeletedSuffix(product.sku, deletedAtMs),
          ...(product.barcode != null && {
            barcode: this.withDeletedSuffix(product.barcode, deletedAtMs),
          }),
        },
      });

      for (const variant of product.variants) {
        await tx.variant.update({
          where: { id: variant.id },
          data: {
            sku: this.withDeletedSuffix(variant.sku, deletedAtMs),
            ...(variant.barcode != null && {
              barcode: this.withDeletedSuffix(variant.barcode, deletedAtMs),
            }),
          },
        });
      }

      return product.name;
    });

    this.logger.log(`Ürün silindi: ${productName}`);
    return { message: 'Ürün başarıyla silindi' };
  }

  /**
   * Varyant stoğunu güncelle
   */
  async updateStock(variantId: string, stock: number) {
    const variant = await this.prisma.variant.findFirst({
      where: { id: variantId, product: NOT_DELETED },
    });

    if (!variant) {
      throw new NotFoundException('Varyant bulunamadı');
    }

    await this.prisma.variant.update({
      where: { id: variantId },
      data: { stock },
    });

    this.logger.log(`Stok güncellendi: ${variantId} -> ${stock}`);
    return { message: 'Stok güncellendi', variantId, stock };
  }
}
