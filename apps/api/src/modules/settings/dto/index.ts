import {
  IsOptional,
  IsString,
  IsNumber,
  IsInt,
  IsIn,
  Min,
  Max,
  IsBoolean,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
