import {
  Injectable,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateCustomerDto, UpdateCustomerDto, CustomerQueryDto } from './dto';
import {
  getPaginationParams,
  createPaginatedResult,
  normalizeEmail,
  buildPhoneMatchCandidates,
  resolvePhoneStorageValue,
} from '../../common/utils';

@Injectable()
export class CustomersService {
  private readonly logger = new Logger(CustomersService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Telefon alanı için arama koşulları: biçimden bağımsız eşleşme (0532…, +90532…, 532…)
   * için `in` adayları + ham değerle kısmi (contains) eşleşme.
   */
  private buildPhoneSearchConditions(term: string): any[] {
    const candidates = buildPhoneMatchCandidates(term);
    return [
      { phone: { contains: term, mode: 'insensitive' } },
      ...(candidates.length > 0 ? [{ phone: { in: candidates } }] : []),
    ];
  }

  /**
   * Müşteri listesi (filtreleme ve sayfalama ile)
   */
  async findAll(query: CustomerQueryDto) {
    const { page, limit, skip } = getPaginationParams(query);

    const where: any = {};

    // Arama
    const trimmedSearch = query.search?.trim();
    if (trimmedSearch) {
      const searchOr: any[] = [
        { firstName: { contains: trimmedSearch, mode: 'insensitive' } },
        { lastName: { contains: trimmedSearch, mode: 'insensitive' } },
        { email: { contains: trimmedSearch, mode: 'insensitive' } },
        ...this.buildPhoneSearchConditions(trimmedSearch),
      ];

      const terms = trimmedSearch.split(/\s+/).filter(Boolean);
      if (terms.length > 1) {
        searchOr.push({
          AND: terms.map((term) => ({
            OR: [
              { firstName: { contains: term, mode: 'insensitive' } },
              { lastName: { contains: term, mode: 'insensitive' } },
            ],
          })),
        });
      }

      where.OR = searchOr;
    }

    // Grup filtresi
    if (query.groupId) {
      where.groupId = query.groupId;
    }

    // Cinsiyet filtresi
    if (query.gender) {
      where.gender = query.gender;
    }

    // Aktif durumu
    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    } else {
      where.isActive = true; // Varsayılan olarak silinmemiş (aktif) müşterileri getir
    }

    // Sıralama
    const allowedSortFields = new Set([
      'firstName',
      'lastName',
      'createdAt',
      'updatedAt',
      'totalSpent',
      'orderCount',
    ]);
    const orderBy: any = {};
    if (query.sortBy && allowedSortFields.has(query.sortBy)) {
      orderBy[query.sortBy] = query.sortOrder === 'desc' ? 'desc' : 'asc';
    } else {
      orderBy.createdAt = 'desc';
    }

    const [customers, total] = await Promise.all([
      this.prisma.customer.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          group: {
            select: { id: true, name: true },
          },
          _count: {
            select: { orders: true },
          },
        },
      }),
      this.prisma.customer.count({ where }),
    ]);

    const customerIds = customers.map((c) => c.id);
    const spentByCustomerId = new Map<string, number>();

    if (customerIds.length > 0) {
      const orderTotals = await this.prisma.order.groupBy({
        by: ['customerId'],
        where: { customerId: { in: customerIds } },
        _sum: { totalAmount: true },
      });

      for (const row of orderTotals) {
        if (row.customerId) {
          spentByCustomerId.set(
            row.customerId,
            Number(row._sum.totalAmount || 0),
          );
        }
      }
    }

    const mappedCustomers = customers.map((c) => ({
      ...c,
      marketingConsent: Boolean(c.marketingConsent),
      marketingConsentAt: c.marketingConsentAt ?? null,
      marketingConsentChannel: c.marketingConsentChannel ?? null,
      kvkkAcknowledgedAt: c.kvkkAcknowledgedAt ?? null,
      totalSpent: spentByCustomerId.get(c.id) ?? 0,
      orderCount: c._count?.orders || 0,
    }));

    return createPaginatedResult(mappedCustomers, total, page, limit);
  }

  /**
   * Tekil müşteri getir
   */
  async findOne(id: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id },
      include: {
        group: {
          select: { id: true, name: true, discount: true },
        },
        _count: {
          select: { orders: true },
        },
      },
    });

    if (!customer) {
      throw new NotFoundException('Müşteri bulunamadı');
    }

    // Toplam harcamayı dinamik olarak siparişlerden hesapla
    const orderStats = await this.prisma.order.aggregate({
      where: { customerId: id },
      _sum: { totalAmount: true },
    });

    return {
      ...customer,
      marketingConsent: Boolean(customer.marketingConsent),
      marketingConsentAt: customer.marketingConsentAt ?? null,
      marketingConsentChannel: customer.marketingConsentChannel ?? null,
      kvkkAcknowledgedAt: customer.kvkkAcknowledgedAt ?? null,
      totalSpent: Number(orderStats._sum.totalAmount || 0),
      orderCount: customer._count?.orders || 0,
    };
  }

  /**
   * Müşteri siparişleri
   */
  async findOrders(id: string, page = 1, limit = 10) {
    await this.findOne(id);

    const skip = (page - 1) * limit;

    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where: { customerId: id },
        skip,
        take: Number(limit),
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          totalAmount: true,
          createdAt: true,
          _count: {
            select: { items: true },
          },
        },
      }),
      this.prisma.order.count({ where: { customerId: id } }),
    ]);

    return createPaginatedResult(orders, total, page, limit);
  }

  /**
   * Sipariş fişi getir (örnek implementasyon, gerçekte PDF generate edilebilir veya order data dönülüp FE'de generate edilebilir)
   */
  async getOrderReceipt(customerId: string, orderId: string) {
    // Müşteri ve siparişin doğruluğunu kontrol et
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, customerId: customerId },
    });

    if (!order) {
      throw new NotFoundException('Sipariş bulunamadı');
    }

    // Fiş yazdırma için gerekli PDF veya belge oluşturma işlemleri
    // Şimdilik string veya buffer döndüreceğiz
    return `Receipt for Order ${order.orderNumber}`;
  }

  /**
   * Müşteri istatistikleri
   */
  async getStats(id: string) {
    await this.findOne(id);

    const [orderStats, lastOrder] = await Promise.all([
      this.prisma.order.aggregate({
        where: { customerId: id },
        _sum: { totalAmount: true },
        _count: true,
        _avg: { totalAmount: true },
      }),
      this.prisma.order.findFirst({
        where: { customerId: id },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true, orderNumber: true },
      }),
    ]);

    return {
      totalOrders: orderStats._count,
      totalSpent: orderStats._sum.totalAmount || 0,
      averageOrderValue: orderStats._avg.totalAmount || 0,
      lastOrderDate: lastOrder?.createdAt || null,
      lastOrderNumber: lastOrder?.orderNumber || null,
    };
  }

  /**
   * Yeni müşteri oluştur
   */
  async create(createCustomerDto: CreateCustomerDto) {
    const normalizedEmail = normalizeEmail(createCustomerDto.email);

    // Email benzersiz mi kontrol et (büyük/küçük harf duyarsız)
    if (normalizedEmail) {
      const existingEmail = await this.prisma.customer.findFirst({
        where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
      });

      if (existingEmail) {
        throw new ConflictException('Bu email adresi zaten kullanılıyor');
      }
    }

    // Telefon benzersiz mi kontrol et (biçimden bağımsız)
    if (createCustomerDto.phone) {
      const existingPhone = await this.prisma.customer.findFirst({
        where: {
          phone: { in: buildPhoneMatchCandidates(createCustomerDto.phone) },
        },
      });

      if (existingPhone) {
        throw new ConflictException('Bu telefon numarası zaten kullanılıyor');
      }
    }

    // Grup varlığını kontrol et
    if (createCustomerDto.groupId) {
      const group = await this.prisma.customerGroup.findUnique({
        where: { id: createCustomerDto.groupId },
        select: { id: true },
      });

      if (!group) {
        throw new NotFoundException('Müşteri grubu bulunamadı');
      }
    }

    const customer = await this.prisma.customer.create({
      data: {
        ...createCustomerDto,
        ...(createCustomerDto.phone
          ? { phone: resolvePhoneStorageValue(createCustomerDto.phone) }
          : {}),
        ...(createCustomerDto.email !== undefined
          ? { email: normalizedEmail }
          : {}),
        birthDate: createCustomerDto.birthDate
          ? new Date(createCustomerDto.birthDate)
          : undefined,
      },
      include: {
        group: { select: { id: true, name: true } },
      },
    });

    this.logger.log(
      `Yeni müşteri oluşturuldu: ${customer.firstName} ${customer.lastName}`,
    );

    return customer;
  }

  /**
   * Müşteri güncelle
   */
  async update(id: string, updateCustomerDto: UpdateCustomerDto) {
    await this.findOne(id);

    const normalizedEmail =
      updateCustomerDto.email !== undefined
        ? normalizeEmail(updateCustomerDto.email)
        : undefined;

    // Email değişiyorsa benzersizlik kontrol et (büyük/küçük harf duyarsız)
    if (normalizedEmail) {
      const existingEmail = await this.prisma.customer.findFirst({
        where: {
          email: { equals: normalizedEmail, mode: 'insensitive' },
          NOT: { id },
        },
      });

      if (existingEmail) {
        throw new ConflictException('Bu email adresi zaten kullanılıyor');
      }
    }

    // Telefon değişiyorsa benzersizlik kontrol et (biçimden bağımsız)
    if (updateCustomerDto.phone) {
      const existingPhone = await this.prisma.customer.findFirst({
        where: {
          phone: { in: buildPhoneMatchCandidates(updateCustomerDto.phone) },
          NOT: { id },
        },
      });

      if (existingPhone) {
        throw new ConflictException('Bu telefon numarası zaten kullanılıyor');
      }
    }

    // Grup değişiyorsa varlığını kontrol et
    if (updateCustomerDto.groupId) {
      const group = await this.prisma.customerGroup.findUnique({
        where: { id: updateCustomerDto.groupId },
        select: { id: true },
      });

      if (!group) {
        throw new NotFoundException('Müşteri grubu bulunamadı');
      }
    }

    const data: any = { ...updateCustomerDto };
    if (normalizedEmail !== undefined) {
      data.email = normalizedEmail;
    }
    if (updateCustomerDto.phone) {
      data.phone = resolvePhoneStorageValue(updateCustomerDto.phone);
    }
    if (updateCustomerDto.birthDate) {
      data.birthDate = new Date(updateCustomerDto.birthDate);
    }

    const customer = await this.prisma.customer.update({
      where: { id },
      data,
      include: {
        group: { select: { id: true, name: true } },
      },
    });

    this.logger.log(
      `Müşteri güncellendi: ${customer.firstName} ${customer.lastName}`,
    );

    return customer;
  }

  /**
   * Müşteri sil (soft delete)
   */
  async remove(id: string) {
    const customer = await this.findOne(id);

    await this.prisma.customer.update({
      where: { id },
      data: { isActive: false },
    });

    this.logger.log(
      `Müşteri silindi: ${customer.firstName} ${customer.lastName}`,
    );

    return { message: 'Müşteri başarıyla silindi' };
  }

  /**
   * Telefon ile müşteri ara (POS için hızlı arama)
   */
  async findByPhone(phone: string) {
    const candidates = buildPhoneMatchCandidates(phone);
    const customer = await this.prisma.customer.findFirst({
      where: { phone: { in: candidates.length > 0 ? candidates : [phone] } },
      include: {
        group: { select: { id: true, name: true, discount: true } },
      },
    });

    if (!customer) {
      throw new NotFoundException('Müşteri bulunamadı');
    }

    return customer;
  }

  /**
   * Hızlı müşteri arama (autocomplete için)
   */
  async quickSearch(term: string, limit = 5) {
    const customers = await this.prisma.customer.findMany({
      where: {
        isActive: true,
        OR: [
          { firstName: { contains: term, mode: 'insensitive' } },
          { lastName: { contains: term, mode: 'insensitive' } },
          ...this.buildPhoneSearchConditions(term),
        ],
      },
      take: limit,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phone: true,
        email: true,
      },
    });

    return customers.map((c) => ({
      id: c.id,
      name: `${c.firstName} ${c.lastName}`,
      phone: c.phone,
      email: c.email,
    }));
  }
}
