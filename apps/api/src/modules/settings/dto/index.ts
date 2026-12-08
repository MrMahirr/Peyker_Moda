import {
  IsOptional,
  IsString,
  IsNumber,
  IsInt,
  IsIn,
  Min,
  Max,
  IsBoolean,
  MaxLength,
  IsEmail,
  Matches,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  COMPANY_INFO_ADDRESS_MAX_LENGTH,
  COMPANY_INFO_ANGLE_BRACKET_ERROR,
  COMPANY_INFO_FIELD_MAX_LENGTH,
  COMPANY_INFO_NO_ANGLE_BRACKETS_REGEX,
  COMPANY_INFO_RETURN_SHIPPING_POLICY_MAX_LENGTH,
} from '../company-info.service';
import {
  ALLOWED_SHIPPING_TAX_RATES,
  MAX_SHIPPING_FREE_THRESHOLD,
  MAX_SHIPPING_STANDARD_COST,
  MIN_SHIPPING_FREE_THRESHOLD,
  MIN_SHIPPING_STANDARD_COST,
} from '../shipping-settings.service';
import {
  SUPPORTED_PAYMENT_PROVIDERS,
  type PaymentProviderKey,
} from '../payment-settings.service';

const ALLOWED_PAYMENT_PROVIDER_KEYS = SUPPORTED_PAYMENT_PROVIDERS.map(
  (provider) => provider.key,
);

const PreserveRawInput = () =>
  Transform(
    ({ obj, key }) => (obj as Record<string, unknown> | undefined)?.[key],
  );

const PreserveRawTrimmedString = () =>
  Transform(({ obj, key }) => {
    const raw = (obj as Record<string, unknown> | undefined)?.[key];
    return typeof raw === 'string' ? raw.trim() : raw;
  });

const NoAngleBrackets = () =>
  Matches(COMPANY_INFO_NO_ANGLE_BRACKETS_REGEX, {
    message: COMPANY_INFO_ANGLE_BRACKET_ERROR,
  });

export class UpdateCompanyInfoDto {
  @ApiPropertyOptional({ example: 'Peyker Moda Tekstil Ltd. Şti.' })
  @IsOptional()
  @PreserveRawTrimmedString()
  @IsString({ message: 'Ticari ünvan metin olmalıdır' })
  @NoAngleBrackets()
  @MaxLength(COMPANY_INFO_FIELD_MAX_LENGTH, {
    message: `Ticari ünvan en fazla ${COMPANY_INFO_FIELD_MAX_LENGTH} karakter olabilir`,
  })
  legalName?: string;

  @ApiPropertyOptional({ example: 'Peyker Moda' })
  @IsOptional()
  @PreserveRawTrimmedString()
  @IsString({ message: 'Marka adı metin olmalıdır' })
  @NoAngleBrackets()
  @MaxLength(COMPANY_INFO_FIELD_MAX_LENGTH, {
    message: `Marka adı en fazla ${COMPANY_INFO_FIELD_MAX_LENGTH} karakter olabilir`,
  })
  tradeName?: string;

  @ApiPropertyOptional({ example: '0123456789012345' })
  @PreserveRawTrimmedString()
  @ValidateIf((_o, value) => value !== undefined && value !== '')
  @IsString({ message: 'MERSİS numarası metin olmalıdır' })
  @NoAngleBrackets()
  @MaxLength(COMPANY_INFO_FIELD_MAX_LENGTH, {
    message: `MERSİS numarası en fazla ${COMPANY_INFO_FIELD_MAX_LENGTH} karakter olabilir`,
  })
  @Matches(/^\d{16}$/, { message: 'MERSİS numarası 16 haneli rakam olmalıdır' })
  mersisNo?: string;

  @ApiPropertyOptional({ example: 'Kadıköy Vergi Dairesi' })
  @IsOptional()
  @PreserveRawTrimmedString()
  @IsString({ message: 'Vergi dairesi metin olmalıdır' })
  @NoAngleBrackets()
  @MaxLength(COMPANY_INFO_FIELD_MAX_LENGTH, {
    message: `Vergi dairesi en fazla ${COMPANY_INFO_FIELD_MAX_LENGTH} karakter olabilir`,
  })
  taxOffice?: string;

  @ApiPropertyOptional({ example: '1234567890' })
  @PreserveRawTrimmedString()
  @ValidateIf((_o, value) => value !== undefined && value !== '')
  @IsString({ message: 'Vergi numarası metin olmalıdır' })
  @NoAngleBrackets()
  @MaxLength(COMPANY_INFO_FIELD_MAX_LENGTH, {
    message: `Vergi numarası en fazla ${COMPANY_INFO_FIELD_MAX_LENGTH} karakter olabilir`,
  })
  @Matches(/^\d{10}$/, { message: 'Vergi numarası 10 haneli rakam olmalıdır' })
  taxNumber?: string;

  @ApiPropertyOptional({ example: '123456-5' })
  @IsOptional()
  @PreserveRawTrimmedString()
  @IsString({ message: 'Ticaret sicil numarası metin olmalıdır' })
  @NoAngleBrackets()
  @MaxLength(COMPANY_INFO_FIELD_MAX_LENGTH, {
    message: `Ticaret sicil numarası en fazla ${COMPANY_INFO_FIELD_MAX_LENGTH} karakter olabilir`,
  })
  tradeRegistryNo?: string;

  @ApiPropertyOptional({ example: 'Bağdat Cad. No:123' })
  @IsOptional()
  @PreserveRawTrimmedString()
  @IsString({ message: 'Adres metin olmalıdır' })
  @NoAngleBrackets()
  @MaxLength(COMPANY_INFO_ADDRESS_MAX_LENGTH, {
    message: `Adres en fazla ${COMPANY_INFO_ADDRESS_MAX_LENGTH} karakter olabilir`,
  })
  address?: string;

  @ApiPropertyOptional({ example: 'İstanbul' })
  @IsOptional()
  @PreserveRawTrimmedString()
  @IsString({ message: 'Şehir metin olmalıdır' })
  @NoAngleBrackets()
  @MaxLength(COMPANY_INFO_FIELD_MAX_LENGTH, {
    message: `Şehir en fazla ${COMPANY_INFO_FIELD_MAX_LENGTH} karakter olabilir`,
  })
  city?: string;

  @ApiPropertyOptional({ example: 'Kadıköy' })
  @IsOptional()
  @PreserveRawTrimmedString()
  @IsString({ message: 'İlçe metin olmalıdır' })
  @NoAngleBrackets()
  @MaxLength(COMPANY_INFO_FIELD_MAX_LENGTH, {
    message: `İlçe en fazla ${COMPANY_INFO_FIELD_MAX_LENGTH} karakter olabilir`,
  })
  district?: string;

  @ApiPropertyOptional({ example: '34710' })
  @IsOptional()
  @PreserveRawTrimmedString()
  @IsString({ message: 'Posta kodu metin olmalıdır' })
  @NoAngleBrackets()
  @MaxLength(COMPANY_INFO_FIELD_MAX_LENGTH, {
    message: `Posta kodu en fazla ${COMPANY_INFO_FIELD_MAX_LENGTH} karakter olabilir`,
  })
  postalCode?: string;

  @ApiPropertyOptional({ example: '+90 216 555 00 00' })
  @IsOptional()
  @PreserveRawTrimmedString()
  @IsString({ message: 'Telefon metin olmalıdır' })
  @NoAngleBrackets()
  @MaxLength(COMPANY_INFO_FIELD_MAX_LENGTH, {
    message: `Telefon en fazla ${COMPANY_INFO_FIELD_MAX_LENGTH} karakter olabilir`,
  })
  phone?: string;

  @ApiPropertyOptional({ example: 'info@peykermoda.com' })
  @PreserveRawTrimmedString()
  @ValidateIf((_o, value) => value !== undefined && value !== '')
  @IsString({ message: 'E-posta adresi metin olmalıdır' })
  @NoAngleBrackets()
  @MaxLength(COMPANY_INFO_FIELD_MAX_LENGTH, {
    message: `E-posta adresi en fazla ${COMPANY_INFO_FIELD_MAX_LENGTH} karakter olabilir`,
  })
  @IsEmail({}, { message: 'Geçerli bir e-posta adresi giriniz' })
  email?: string;

  @ApiPropertyOptional({ example: 'peykermoda@hs01.kep.tr' })
  @PreserveRawTrimmedString()
  @ValidateIf((_o, value) => value !== undefined && value !== '')
  @IsString({ message: 'KEP adresi metin olmalıdır' })
  @NoAngleBrackets()
  @MaxLength(COMPANY_INFO_FIELD_MAX_LENGTH, {
    message: `KEP adresi en fazla ${COMPANY_INFO_FIELD_MAX_LENGTH} karakter olabilir`,
  })
  @IsEmail({}, { message: 'Geçerli bir KEP adresi giriniz' })
  kepAddress?: string;

  @ApiPropertyOptional({
    example: 'İade Deposu: Bağdat Cad. No:123 Kadıköy/İstanbul',
  })
  @IsOptional()
  @PreserveRawTrimmedString()
  @IsString({ message: 'İade adresi metin olmalıdır' })
  @NoAngleBrackets()
  @MaxLength(COMPANY_INFO_ADDRESS_MAX_LENGTH, {
    message: `İade adresi en fazla ${COMPANY_INFO_ADDRESS_MAX_LENGTH} karakter olabilir`,
  })
  returnAddress?: string;

  @ApiPropertyOptional({ example: 'Hafta içi 09:00–18:00' })
  @IsOptional()
  @PreserveRawTrimmedString()
  @IsString({ message: 'Müşteri hizmetleri saatleri metin olmalıdır' })
  @NoAngleBrackets()
  @MaxLength(COMPANY_INFO_FIELD_MAX_LENGTH, {
    message: `Müşteri hizmetleri saatleri en fazla ${COMPANY_INFO_FIELD_MAX_LENGTH} karakter olabilir`,
  })
  customerServiceHours?: string;

  @ApiPropertyOptional({ example: 'https://peykermoda.com' })
  @IsOptional()
  @PreserveRawTrimmedString()
  @IsString({ message: 'Web sitesi metin olmalıdır' })
  @NoAngleBrackets()
  @MaxLength(COMPANY_INFO_FIELD_MAX_LENGTH, {
    message: `Web sitesi en fazla ${COMPANY_INFO_FIELD_MAX_LENGTH} karakter olabilir`,
  })
  websiteUrl?: string;

  @ApiPropertyOptional({ example: 'Yurtiçi Kargo' })
  @IsOptional()
  @PreserveRawTrimmedString()
  @IsString({ message: 'Anlaşmalı kargo firması metin olmalıdır' })
  @NoAngleBrackets()
  @MaxLength(COMPANY_INFO_FIELD_MAX_LENGTH, {
    message: `Anlaşmalı kargo firması en fazla ${COMPANY_INFO_FIELD_MAX_LENGTH} karakter olabilir`,
  })
  cargoCompany?: string;

  @ApiPropertyOptional({
    example:
      'Cayma hakkı kapsamındaki iadelerde anlaşmalı kargo firmamız ile gönderim ücretsizdir.',
  })
  @IsOptional()
  @PreserveRawTrimmedString()
  @IsString({ message: 'İade kargo koşulu metin olmalıdır' })
  @NoAngleBrackets()
  @MaxLength(COMPANY_INFO_RETURN_SHIPPING_POLICY_MAX_LENGTH, {
    message: `İade kargo koşulu en fazla ${COMPANY_INFO_RETURN_SHIPPING_POLICY_MAX_LENGTH} karakter olabilir`,
  })
  returnShippingPolicy?: string;
}

export class UpdateShippingSettingsDto {
  @ApiPropertyOptional({
    example: 29.99,
    minimum: MIN_SHIPPING_STANDARD_COST,
    maximum: MAX_SHIPPING_STANDARD_COST,
    description: 'Standart kargo ücreti (TL)',
  })
  @IsOptional()
  @PreserveRawInput()
  @IsNumber({}, { message: 'Standart kargo ücreti geçerli bir sayı olmalıdır' })
  @Min(MIN_SHIPPING_STANDARD_COST, {
    message: `Standart kargo ücreti en az ${MIN_SHIPPING_STANDARD_COST} olmalıdır`,
  })
  @Max(MAX_SHIPPING_STANDARD_COST, {
    message: `Standart kargo ücreti en fazla ${MAX_SHIPPING_STANDARD_COST} olmalıdır`,
  })
  standardCost?: number;

  @ApiPropertyOptional({
    example: 500,
    minimum: MIN_SHIPPING_FREE_THRESHOLD,
    maximum: MAX_SHIPPING_FREE_THRESHOLD,
    description: 'Ücretsiz kargo alt limiti (TL)',
  })
  @IsOptional()
  @PreserveRawInput()
  @IsNumber({}, { message: 'Ücretsiz kargo eşiği geçerli bir sayı olmalıdır' })
  @Min(MIN_SHIPPING_FREE_THRESHOLD, {
    message: `Ücretsiz kargo eşiği en az ${MIN_SHIPPING_FREE_THRESHOLD} olmalıdır`,
  })
  @Max(MAX_SHIPPING_FREE_THRESHOLD, {
    message: `Ücretsiz kargo eşiği en fazla ${MAX_SHIPPING_FREE_THRESHOLD} olmalıdır`,
  })
  freeThreshold?: number;

  @ApiPropertyOptional({
    example: 20,
    enum: ALLOWED_SHIPPING_TAX_RATES,
    description: 'Kargo KDV oranı (%)',
  })
  @IsOptional()
  @PreserveRawInput()
  @IsNumber({}, { message: 'Kargo KDV oranı geçerli bir sayı olmalıdır' })
  @IsIn(ALLOWED_SHIPPING_TAX_RATES, {
    message: `Kargo KDV oranı ${ALLOWED_SHIPPING_TAX_RATES.join(', ')} değerlerinden biri olmalıdır`,
  })
  taxRate?: number;
}

export class UpdatePaymentSettingsDto {
  @ApiPropertyOptional({
    example: true,
    description: 'Kartla ödeme etkin mi?',
  })
  @IsOptional()
  @PreserveRawInput()
  @IsBoolean({
    message: 'Kartla ödeme durumu geçerli bir boolean değer olmalıdır',
  })
  cardEnabled?: boolean;

  @ApiPropertyOptional({
    example: 'iyzico',
    enum: ALLOWED_PAYMENT_PROVIDER_KEYS,
    description: 'Aktif ödeme sağlayıcısı',
  })
  @IsOptional()
  @PreserveRawInput()
  @IsString({ message: 'Ödeme sağlayıcısı metin olmalıdır' })
  @IsIn(ALLOWED_PAYMENT_PROVIDER_KEYS, {
    message: `Geçersiz ödeme sağlayıcısı. Desteklenenler: ${ALLOWED_PAYMENT_PROVIDER_KEYS.join(', ')}`,
  })
  activeProvider?: PaymentProviderKey;
}

export class UpdateTaxRateDto {
  @ApiProperty({
    example: 20,
    minimum: 0,
    maximum: 100,
    description: 'KDV oranı (%)',
  })
  @IsInt({ message: 'KDV oranı tam sayı olmalıdır' })
  @Min(0, { message: 'KDV oranı en az 0 olmalıdır' })
  @Max(100, { message: 'KDV oranı en fazla 100 olmalıdır' })
  taxRate: number;
}

export class UpdateSettingsDto {
  @ApiPropertyOptional({ example: 'Peyker Moda' })
  @IsString()
  @IsOptional()
  storeName?: string;

  @ApiPropertyOptional({ example: 'Istanbul, Turkiye' })
  @IsString()
  @IsOptional()
  storeAddress?: string;

  @ApiPropertyOptional({ example: '+90 555 123 4567' })
  @IsString()
  @IsOptional()
  storePhone?: string;

  @ApiPropertyOptional({ example: 'info@peykermoda.com' })
  @IsString()
  @IsOptional()
  storeEmail?: string;

  @ApiPropertyOptional({ example: 'TRY' })
  @IsString()
  @IsOptional()
  currency?: string;

  @ApiPropertyOptional({ example: 10 })
  @IsNumber()
  @Min(0)
  @IsOptional()
  lowStockThreshold?: number;

  @ApiPropertyOptional({ example: 'Peyker Moda' })
  @IsString()
  @IsOptional()
  receiptHeader?: string;

  @ApiPropertyOptional({ example: 'Tesekkur ederiz' })
  @IsString()
  @IsOptional()
  receiptFooter?: string;

  @ApiPropertyOptional({ example: 'Istanbul, Turkiye' })
  @IsString()
  @IsOptional()
  receiptAddress?: string;

  @ApiPropertyOptional({ example: '+90 555 123 4567' })
  @IsString()
  @IsOptional()
  receiptPhone?: string;

  @ApiPropertyOptional({ example: true })
  @IsBoolean()
  @IsOptional()
  receiptShowLogo?: boolean;

  @ApiPropertyOptional({ example: 'logo.png' })
  @IsString()
  @IsOptional()
  storeLogo?: string;

  @ApiPropertyOptional({ example: 'cover.png' })
  @IsString()
  @IsOptional()
  storeCoverPhoto?: string;
}
