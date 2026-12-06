import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export const COMPANY_INFO_CACHE_TTL_MS = 60_000;
export const COMPANY_INFO_INCOMPLETE_LOG_INTERVAL_MS = 60_000;
export const STORE_LEGAL_INFO_INCOMPLETE_CODE = 'STORE_LEGAL_INFO_INCOMPLETE';
export const STORE_LEGAL_INFO_INCOMPLETE_MESSAGE =
  'Mağazamız şu anda sipariş kabul edemiyor. Lütfen daha sonra tekrar deneyin.';
export const COMPANY_INFO_FIELD_MAX_LENGTH = 200;
export const COMPANY_INFO_RETURN_SHIPPING_POLICY_MAX_LENGTH = 300;
export const COMPANY_INFO_ADDRESS_MAX_LENGTH = 500;
export const COMPANY_INFO_ANGLE_BRACKET_ERROR =
  'Künye alanlarında < ve > karakterleri kullanılamaz.';
export const COMPANY_INFO_NO_ANGLE_BRACKETS_REGEX = /^[^<>]*$/;

export const COMPANY_INFO_FIELDS = [
  'legalName',
  'tradeName',
  'mersisNo',
  'taxOffice',
  'taxNumber',
  'tradeRegistryNo',
  'address',
  'city',
  'district',
  'postalCode',
  'phone',
  'email',
  'kepAddress',
  'returnAddress',
  'customerServiceHours',
  'websiteUrl',
  'cargoCompany',
  'returnShippingPolicy',
] as const;

export type CompanyInfoFieldKey = (typeof COMPANY_INFO_FIELDS)[number];

export type CompanyInfoFields = Record<CompanyInfoFieldKey, string>;

export interface CompanyInfo extends CompanyInfoFields {
  isComplete: boolean;
  missingFields: CompanyInfoFieldKey[];
}

export type UpdateCompanyInfoInput = Partial<CompanyInfoFields>;

export const COMPANY_INFO_SETTING_KEYS: Record<CompanyInfoFieldKey, string> = {
  legalName: 'company.legalName',
  tradeName: 'company.tradeName',
  mersisNo: 'company.mersisNo',
  taxOffice: 'company.taxOffice',
  taxNumber: 'company.taxNumber',
  tradeRegistryNo: 'company.tradeRegistryNo',
  address: 'company.address',
  city: 'company.city',
  district: 'company.district',
  postalCode: 'company.postalCode',
  phone: 'company.phone',
  email: 'company.email',
  kepAddress: 'company.kepAddress',
  returnAddress: 'company.returnAddress',
  customerServiceHours: 'company.customerServiceHours',
  websiteUrl: 'company.websiteUrl',
  cargoCompany: 'company.cargoCompany',
  returnShippingPolicy: 'company.returnShippingPolicy',
};

const ALL_COMPANY_SETTING_KEYS = Object.values(COMPANY_INFO_SETTING_KEYS);

export const DEFAULT_COMPANY_INFO_FIELDS: Readonly<CompanyInfoFields> = {
  legalName: '',
  tradeName: 'Peyker Moda',
  mersisNo: '',
  taxOffice: '',
  taxNumber: '',
  tradeRegistryNo: '',
  address: '',
  city: '',
  district: '',
  postalCode: '',
  phone: '',
  email: '',
  kepAddress: '',
  returnAddress: '',
  customerServiceHours: 'Hafta içi 09:00–18:00',
  websiteUrl: 'https://peykermoda.com',
  cargoCompany: '',
  returnShippingPolicy: '',
};

export const REQUIRED_COMPANY_INFO_FIELDS: readonly CompanyInfoFieldKey[] = [
  'legalName',
  'taxOffice',
  'taxNumber',
  'address',
  'city',
  'phone',
  'email',
  'cargoCompany',
  'returnShippingPolicy',
];

const ADDRESS_LENGTH_FIELDS = new Set<CompanyInfoFieldKey>([
  'address',
  'returnAddress',
]);

const EMAIL_FIELDS = new Set<CompanyInfoFieldKey>(['email', 'kepAddress']);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TAX_NUMBER_REGEX = /^\d{10}$/;
const MERSIS_NO_REGEX = /^\d{16}$/;

interface CachedCompanyInfo {
  value: CompanyInfo;
  expiresAt: number;
}

export function isValidCompanyEmail(value: string): boolean {
  return value === '' || EMAIL_REGEX.test(value);
}

export function isValidCompanyTaxNumber(value: string): boolean {
  return value === '' || TAX_NUMBER_REGEX.test(value);
}

export function isValidCompanyMersisNo(value: string): boolean {
  return value === '' || MERSIS_NO_REGEX.test(value);
}

export function hasCompanyInfoAngleBrackets(value: string): boolean {
  return !COMPANY_INFO_NO_ANGLE_BRACKETS_REGEX.test(value);
}

export function getCompanyInfoFieldMaxLength(
  field: CompanyInfoFieldKey,
): number {
  if (ADDRESS_LENGTH_FIELDS.has(field)) {
    return COMPANY_INFO_ADDRESS_MAX_LENGTH;
  }
  if (field === 'returnShippingPolicy') {
    return COMPANY_INFO_RETURN_SHIPPING_POLICY_MAX_LENGTH;
  }
  return COMPANY_INFO_FIELD_MAX_LENGTH;
}

export function computeCompanyInfoCompleteness(fields: CompanyInfoFields): {
  isComplete: boolean;
  missingFields: CompanyInfoFieldKey[];
} {
  const missingFields = REQUIRED_COMPANY_INFO_FIELDS.filter(
    (field) => fields[field].trim().length === 0,
  );
  const hasTaxOrMersis =
    fields.taxNumber.trim().length > 0 || fields.mersisNo.trim().length > 0;
  return {
    isComplete: missingFields.length === 0 && hasTaxOrMersis,
    missingFields,
  };
}

export function buildCompanyInfo(fields: CompanyInfoFields): CompanyInfo {
  const { isComplete, missingFields } = computeCompanyInfoCompleteness(fields);
  return {
    ...fields,
    isComplete,
    missingFields,
  };
}

export function toCompanyInfoSellerSnapshot(
  info: CompanyInfoFields,
): CompanyInfoFields {
  return {
    legalName: info.legalName,
    tradeName: info.tradeName,
    mersisNo: info.mersisNo,
    taxOffice: info.taxOffice,
    taxNumber: info.taxNumber,
    tradeRegistryNo: info.tradeRegistryNo,
    address: info.address,
    city: info.city,
    district: info.district,
    postalCode: info.postalCode,
    phone: info.phone,
    email: info.email,
    kepAddress: info.kepAddress,
    returnAddress: info.returnAddress,
    customerServiceHours: info.customerServiceHours,
    websiteUrl: info.websiteUrl,
    cargoCompany: info.cargoCompany,
    returnShippingPolicy: info.returnShippingPolicy,
  };
}

export function assertCompanyInfoCompleteForOrders(
  companyInfo: CompanyInfo,
  logger: Logger,
  lastLogTimestamps: Map<string, number>,
): void {
  if (companyInfo.isComplete) {
    return;
  }

  const missingKey = [...companyInfo.missingFields].sort().join(',');
  const now = Date.now();
  const lastLoggedAt = lastLogTimestamps.get(missingKey);

  if (
    lastLoggedAt === undefined ||
    now - lastLoggedAt >= COMPANY_INFO_INCOMPLETE_LOG_INTERVAL_MS
  ) {
    lastLogTimestamps.set(missingKey, now);
    logger.error(
      `Sipariş kabul edilemedi: şirket künyesi eksik alanlar=[${missingKey || 'unknown'}]`,
    );
  }

  throw new ServiceUnavailableException({
    code: STORE_LEGAL_INFO_INCOMPLETE_CODE,
    message: STORE_LEGAL_INFO_INCOMPLETE_MESSAGE,
  });
}

@Injectable()
export class CompanyInfoService {
  private readonly logger = new Logger(CompanyInfoService.name);
  private readonly lastIncompleteLogAt = new Map<string, number>();
  private cache: CachedCompanyInfo | null = null;

  constructor(private readonly prisma: PrismaService) {}

  assertCompleteForOrders(companyInfo: CompanyInfo): void {
    assertCompanyInfoCompleteForOrders(
      companyInfo,
      this.logger,
      this.lastIncompleteLogAt,
    );
  }

  async getCompanyInfo(): Promise<CompanyInfo> {
    if (this.cache && this.cache.expiresAt > Date.now()) {
      return {
        ...this.cache.value,
        missingFields: [...this.cache.value.missingFields],
      };
    }

    const rows = await this.prisma.setting.findMany({
      where: {
        key: { in: ALL_COMPANY_SETTING_KEYS },
      },
      select: { key: true, value: true },
    });

    const rowMap = new Map(rows.map((row) => [row.key, row.value]));

    const fields = {} as CompanyInfoFields;
    for (const field of COMPANY_INFO_FIELDS) {
      const settingKey = COMPANY_INFO_SETTING_KEYS[field];
      const raw = rowMap.get(settingKey);
      fields[field] =
        typeof raw === 'string'
          ? raw.trim()
          : DEFAULT_COMPANY_INFO_FIELDS[field];
    }

    const companyInfo = buildCompanyInfo(fields);
    this.cache = {
      value: companyInfo,
      expiresAt: Date.now() + COMPANY_INFO_CACHE_TTL_MS,
    };

    return {
      ...companyInfo,
      missingFields: [...companyInfo.missingFields],
    };
  }

  async updateCompanyInfo(input: UpdateCompanyInfoInput): Promise<CompanyInfo> {
    const entries: Array<[string, string]> = [];

    for (const field of COMPANY_INFO_FIELDS) {
      const rawValue = input[field];
      if (rawValue === undefined) {
        continue;
      }

      if (typeof rawValue !== 'string') {
        throw new BadRequestException(
          `${field} alanı geçerli bir metin olmalıdır`,
        );
      }

      const trimmed = rawValue.trim();

      if (hasCompanyInfoAngleBrackets(trimmed)) {
        throw new BadRequestException(COMPANY_INFO_ANGLE_BRACKET_ERROR);
      }

      const maxLength = getCompanyInfoFieldMaxLength(field);

      if (trimmed.length > maxLength) {
        throw new BadRequestException(
          `${field} alanı en fazla ${maxLength} karakter olabilir`,
        );
      }

      if (EMAIL_FIELDS.has(field) && !isValidCompanyEmail(trimmed)) {
        const label = field === 'kepAddress' ? 'KEP adresi' : 'E-posta adresi';
        throw new BadRequestException(`Geçerli bir ${label} giriniz`);
      }

      if (field === 'taxNumber' && !isValidCompanyTaxNumber(trimmed)) {
        throw new BadRequestException(
          'Vergi numarası 10 haneli rakam olmalıdır',
        );
      }

      if (field === 'mersisNo' && !isValidCompanyMersisNo(trimmed)) {
        throw new BadRequestException(
          'MERSİS numarası 16 haneli rakam olmalıdır',
        );
      }

      entries.push([COMPANY_INFO_SETTING_KEYS[field], trimmed]);
    }

    if (entries.length > 0) {
      await this.prisma.$transaction(
        entries.map(([key, value]) =>
          this.prisma.setting.upsert({
            where: { key },
            create: { key, value },
            update: { value },
          }),
        ),
      );
      this.invalidateCache();
    }

    return this.getCompanyInfo();
  }

  invalidateCache(): void {
    this.cache = null;
  }
}
