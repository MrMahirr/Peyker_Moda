import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsNumber,
  IsInt,
  Min,
  Max,
  MinLength,
  MaxLength,
  Matches,
  IsUUID,
  IsArray,
  ArrayNotEmpty,
  ArrayMaxSize,
  ValidateNested,
  IsEmail,
  IsIn,
  IsBoolean,
  IsBooleanString,
  IsDefined,
  IsObject,
  Equals,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { PaymentMethod } from '@prisma/client';
import { LEGAL_CONTRACTS_VERSION } from '../../../common/constants/legal.constants';
import {
  CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS,
  CUSTOMER_ADDRESS_MAX_LENGTHS,
  MAX_CART_LINE_QUANTITY,
  MAX_CART_LINES,
  ORDER_NUMBER_REGEX,
} from '../storefront.constants';
import {
  CUSTOMER_DELETE_CONFIRMATION,
  CUSTOMER_DELETE_CONFIRMATION_INVALID_MESSAGE,
} from '../auth/customer-auth.constants';
import { normalizeCustomerDeleteConfirmation } from '../auth/customer-auth-cookie.util';

const PreserveRawInput = () =>
  Transform(
    ({ obj, key }) => (obj as Record<string, unknown> | undefined)?.[key],
  );

const TrimString = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export const ALLOWED_CHECKOUT_PAYMENT_METHODS = [
  PaymentMethod.CASH,
  PaymentMethod.CREDIT_CARD,
  PaymentMethod.BANK_TRANSFER,
] as const;

// ========== CART ==========

export class CartItemDto {
  @ApiProperty({ example: 'variant-uuid' })
  @IsUUID(undefined, { message: 'Geçersiz ürün varyantı' })
  variantId: string;

  @ApiProperty({ example: 1, minimum: 1, maximum: MAX_CART_LINE_QUANTITY })
  @IsInt({ message: 'Adet tam sayı olmalıdır' })
  @Min(1, { message: 'Adet en az 1 olmalıdır' })
  @Max(MAX_CART_LINE_QUANTITY, {
    message: `Adet en fazla ${MAX_CART_LINE_QUANTITY} olabilir`,
  })
  quantity: number;
}

export class UpdateCartDto {
  @ApiProperty({ type: [CartItemDto] })
  @IsArray({ message: 'Sepet kalemleri liste olmalıdır' })
  @ArrayNotEmpty({ message: 'Sepet boş olamaz' })
  @ArrayMaxSize(MAX_CART_LINES, {
    message: `Sepette en fazla ${MAX_CART_LINES} farklı ürün olabilir`,
  })
  @ValidateNested({ each: true })
  @Type(() => CartItemDto)
  items: CartItemDto[];

  @ApiPropertyOptional({ example: 'SUMMER20' })
  @IsString({ message: 'Kupon kodu metin olmalıdır' })
  @MaxLength(64, { message: 'Kupon kodu en fazla 64 karakter olabilir' })
  @IsOptional()
  couponCode?: string;
}

// ========== CHECKOUT ==========

export class ShippingAddressDto {
  @ApiProperty({ example: 'Ahmet Yılmaz' })
  @TrimString()
  @IsString({ message: 'Ad soyad metin olmalıdır' })
  @IsNotEmpty({ message: 'Ad soyad zorunludur' })
  @MaxLength(CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.fullName, {
    message: `Ad soyad en fazla ${CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.fullName} karakter olabilir`,
  })
  fullName: string;

  @ApiProperty({ example: '05551234567' })
  @TrimString()
  @IsString({ message: 'Telefon numarası metin olmalıdır' })
  @IsNotEmpty({ message: 'Telefon numarası zorunludur' })
  @MaxLength(CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.phone, {
    message: `Telefon numarası en fazla ${CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.phone} karakter olabilir`,
  })
  phone: string;

  @ApiPropertyOptional({ example: 'ahmet@email.com' })
  @TrimString()
  @IsEmail({}, { message: 'Geçerli bir e-posta adresi giriniz' })
  @MaxLength(CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.email, {
    message: `E-posta en fazla ${CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.email} karakter olabilir`,
  })
  @IsOptional()
  email?: string;

  @ApiProperty({ example: 'Atatürk Mah. Cumhuriyet Cad. No:123' })
  @TrimString()
  @IsString({ message: 'Açık adres metin olmalıdır' })
  @IsNotEmpty({ message: 'Açık adres zorunludur' })
  @MaxLength(CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.address, {
    message: `Açık adres en fazla ${CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.address} karakter olabilir`,
  })
  address: string;

  @ApiProperty({ example: 'İstanbul' })
  @TrimString()
  @IsString({ message: 'Şehir metin olmalıdır' })
  @IsNotEmpty({ message: 'Şehir zorunludur' })
  @MaxLength(CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.city, {
    message: `Şehir en fazla ${CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.city} karakter olabilir`,
  })
  city: string;

  @ApiPropertyOptional({ example: 'Kadıköy' })
  @TrimString()
  @IsString({ message: 'İlçe metin olmalıdır' })
  @MaxLength(CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.district, {
    message: `İlçe en fazla ${CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.district} karakter olabilir`,
  })
  @IsOptional()
  district?: string;

  @ApiPropertyOptional({ example: '34000' })
  @TrimString()
  @IsString({ message: 'Posta kodu metin olmalıdır' })
  @MaxLength(CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.postalCode, {
    message: `Posta kodu en fazla ${CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.postalCode} karakter olabilir`,
  })
  @IsOptional()
  postalCode?: string;
}

export class LegalConsentDto {
  @ApiProperty({ example: LEGAL_CONTRACTS_VERSION })
  @PreserveRawInput()
  @IsString({ message: 'Sözleşme sürümü metin olmalıdır.' })
  @IsNotEmpty({ message: 'Sözleşme sürümü zorunludur.' })
  version: string;

  @ApiProperty({ example: true })
  @PreserveRawInput()
  @IsBoolean({ message: 'Ön bilgilendirme formunu onaylamalısınız.' })
  @Equals(true, { message: 'Ön bilgilendirme formunu onaylamalısınız.' })
  preInformationAccepted: boolean;

  @ApiProperty({ example: true })
  @PreserveRawInput()
  @IsBoolean({ message: 'Mesafeli satış sözleşmesini onaylamalısınız.' })
  @Equals(true, { message: 'Mesafeli satış sözleşmesini onaylamalısınız.' })
  distanceSalesAccepted: boolean;
}

export class CheckoutDto {
  @ApiProperty({ type: [CartItemDto] })
  @IsArray({ message: 'Sepet kalemleri liste olmalıdır' })
  @ArrayNotEmpty({ message: 'Sepet boş olamaz' })
  @ArrayMaxSize(MAX_CART_LINES, {
    message: `Sepette en fazla ${MAX_CART_LINES} farklı ürün olabilir`,
  })
  @ValidateNested({ each: true })
  @Type(() => CartItemDto)
  items: CartItemDto[];

  @ApiProperty({ type: ShippingAddressDto })
  @ValidateNested()
  @Type(() => ShippingAddressDto)
  shippingAddress: ShippingAddressDto;

  @ApiProperty({
    enum: ALLOWED_CHECKOUT_PAYMENT_METHODS,
    example: 'CREDIT_CARD',
  })
  @IsIn(ALLOWED_CHECKOUT_PAYMENT_METHODS, {
    message: 'Geçersiz ödeme yöntemi',
  })
  paymentMethod: PaymentMethod;

  @ApiPropertyOptional({ example: 'SUMMER20' })
  @IsString()
  @MaxLength(64, { message: 'Kupon kodu en fazla 64 karakter olabilir' })
  @IsOptional()
  couponCode?: string;

  @ApiPropertyOptional({ example: 'Lütfen kapıya bırakın' })
  @IsString()
  @MaxLength(1000, { message: 'Sipariş notu en fazla 1000 karakter olabilir' })
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({
    example: 529.99,
    description:
      'İstemcinin beklediği toplam tutar (fiyat değişikliği kontrolü için)',
  })
  @IsOptional()
  @IsNumber({}, { message: 'Beklenen toplam tutar sayısal olmalıdır' })
  @Min(0, { message: 'Beklenen toplam tutar negatif olamaz' })
  expectedTotal?: number;

  @ApiProperty({ type: LegalConsentDto })
  @IsDefined({
    message:
      'Ön bilgilendirme formu ve mesafeli satış sözleşmesini onaylamalısınız.',
  })
  @IsObject({ message: 'Yasal onay bilgileri geçersiz.' })
  @ValidateNested()
  @Type(() => LegalConsentDto)
  legalConsent: LegalConsentDto;

  @ApiPropertyOptional({
    example: '0.turnstile-token...',
    description:
      'Cloudflare Turnstile doğrulama belirteci (yalnızca misafir siparişlerde zorunludur)',
  })
  @IsOptional()
  @TrimString()
  @IsString({ message: 'Güvenlik doğrulama kodu metin olmalıdır' })
  @MaxLength(2048, { message: 'Güvenlik doğrulama kodu geçersiz' })
  turnstileToken?: string;
}

// ========== PRODUCT QUERY ==========

export class StoreProductQueryDto {
  @ApiPropertyOptional({ example: 1 })
  @IsInt()
  @Min(1)
  @IsOptional()
  page?: number;

  @ApiPropertyOptional({ example: 12 })
  @IsInt()
  @Min(1)
  @IsOptional()
  limit?: number;

  @ApiPropertyOptional({ example: 'category-uuid' })
  @IsUUID()
  @IsOptional()
  categoryId?: string;

  @ApiPropertyOptional({ example: 'aksesuar' })
  @IsString()
  @IsOptional()
  categorySlug?: string;

  @ApiPropertyOptional({ example: 'elbise' })
  @IsString()
  @IsOptional()
  search?: string;

  @ApiPropertyOptional({ example: 100 })
  @IsNumber()
  @Min(0)
  @IsOptional()
  minPrice?: number;

  @ApiPropertyOptional({ example: 500 })
  @IsNumber()
  @Min(0)
  @IsOptional()
  maxPrice?: number;

  @ApiPropertyOptional({
    example: 'price_asc',
    description:
      'Sıralama: price_asc, price_desc, newest, popular, bestseller, discount',
  })
  @IsString()
  @IsOptional()
  sort?: string;

  @ApiPropertyOptional({
    example: 'true',
    description: 'Sadece indirimli urunler',
  })
  @IsBooleanString()
  @IsOptional()
  onSale?: string;

  @ApiPropertyOptional({
    example: 'M,L',
    description: 'Bedenler (virgül ile ayrılmış)',
  })
  @IsString()
  @IsOptional()
  sizes?: string;

  @ApiPropertyOptional({
    example: 'black,red',
    description: 'Renkler (virgül ile ayrılmış)',
  })
  @IsString()
  @IsOptional()
  colors?: string;
}

// ========== CUSTOMER AUTH ==========

export class CustomerLoginDto {
  @ApiProperty({ example: 'musteri@example.com' })
  @TrimString()
  @IsEmail({}, { message: 'Geçerli bir e-posta adresi giriniz' })
  @MaxLength(254, { message: 'E-posta en fazla 254 karakter olabilir' })
  email: string;

  @ApiProperty({ example: 'Sifre123!' })
  @IsString({ message: 'Şifre metin olmalıdır' })
  @MaxLength(128, { message: 'Şifre en fazla 128 karakter olabilir' })
  password: string;
}

export class CustomerRegisterDto {
  @ApiProperty({ example: 'Ahmet' })
  @TrimString()
  @IsString({ message: 'Ad metin olmalıdır' })
  @IsNotEmpty({ message: 'Ad zorunludur' })
  @MaxLength(60, { message: 'Ad en fazla 60 karakter olabilir' })
  firstName: string;

  @ApiProperty({ example: 'Yılmaz' })
  @TrimString()
  @IsString({ message: 'Soyad metin olmalıdır' })
  @IsNotEmpty({ message: 'Soyad zorunludur' })
  @MaxLength(60, { message: 'Soyad en fazla 60 karakter olabilir' })
  lastName: string;

  @ApiProperty({ example: 'ahmet@example.com' })
  @TrimString()
  @IsEmail({}, { message: 'Geçerli bir e-posta adresi giriniz' })
  @MaxLength(254, { message: 'E-posta en fazla 254 karakter olabilir' })
  email: string;

  @ApiPropertyOptional({ example: '05551234567' })
  @TrimString()
  @IsString({ message: 'Telefon numarası metin olmalıdır' })
  @MaxLength(20, { message: 'Telefon numarası en fazla 20 karakter olabilir' })
  @IsOptional()
  phone?: string;

  @ApiProperty({ example: 'Sifre123!' })
  @IsString({ message: 'Şifre metin olmalıdır' })
  @MinLength(8, { message: 'Şifre en az 8 karakter olmalıdır' })
  @MaxLength(128, { message: 'Şifre en fazla 128 karakter olabilir' })
  password: string;

  @ApiProperty({ example: true })
  @PreserveRawInput()
  @IsBoolean({
    message:
      'Kişisel verilerin işlenmesine ilişkin aydınlatma metnini okuduğunuzu onaylamalısınız.',
  })
  @Equals(true, {
    message:
      'Kişisel verilerin işlenmesine ilişkin aydınlatma metnini okuduğunuzu onaylamalısınız.',
  })
  kvkkAcknowledged: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @PreserveRawInput()
  @IsBoolean({
    message:
      'Ticari elektronik ileti izni geçerli bir boolean değer olmalıdır.',
  })
  marketingConsent?: boolean;
}

export class GoogleLoginDto {
  @ApiProperty({ example: 'eyJhbGciOi...' })
  @IsString()
  idToken: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @PreserveRawInput()
  @IsBoolean({
    message: 'Aydınlatma metni onayı geçerli bir boolean değer olmalıdır.',
  })
  kvkkAcknowledged?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @PreserveRawInput()
  @IsBoolean({
    message:
      'Ticari elektronik ileti izni geçerli bir boolean değer olmalıdır.',
  })
  marketingConsent?: boolean;
}

export class CustomerForgotPasswordDto {
  @ApiProperty({ example: 'musteri@example.com' })
  @TrimString()
  @IsEmail({}, { message: 'Geçerli bir e-posta adresi giriniz' })
  @MaxLength(254, { message: 'E-posta en fazla 254 karakter olabilir' })
  email: string;
}

export class CustomerResetPasswordDto {
  @ApiProperty({ example: 'raw-reset-token' })
  @TrimString()
  @IsString({ message: 'Sıfırlama bağlantısı geçersiz' })
  @IsNotEmpty({ message: 'Sıfırlama bağlantısı zorunludur' })
  @MaxLength(256, { message: 'Sıfırlama bağlantısı geçersiz' })
  token: string;

  @ApiProperty({ example: 'YeniSifre123!' })
  @IsString({ message: 'Şifre metin olmalıdır' })
  @MinLength(8, { message: 'Şifre en az 8 karakter olmalıdır' })
  @MaxLength(128, { message: 'Şifre en fazla 128 karakter olabilir' })
  password: string;
}

export class CustomerVerifyEmailDto {
  @ApiProperty({ example: 'raw-verify-token' })
  @TrimString()
  @IsString({ message: 'Doğrulama bağlantısı geçersiz' })
  @IsNotEmpty({ message: 'Doğrulama bağlantısı zorunludur' })
  @MaxLength(256, { message: 'Doğrulama bağlantısı geçersiz' })
  token: string;
}

export class ChangeCustomerPasswordDto {
  @ApiPropertyOptional({ example: 'MevcutSifre123!' })
  @IsOptional()
  @IsString({ message: 'Mevcut şifre metin olmalıdır' })
  @MaxLength(128, { message: 'Mevcut şifre en fazla 128 karakter olabilir' })
  currentPassword?: string;

  @ApiProperty({ example: 'YeniSifre123!' })
  @IsString({ message: 'Yeni şifre metin olmalıdır' })
  @MinLength(8, { message: 'Yeni şifre en az 8 karakter olmalıdır' })
  @MaxLength(128, { message: 'Yeni şifre en fazla 128 karakter olabilir' })
  newPassword: string;
}

export class DeleteCustomerAccountDto {
  @ApiProperty({ example: CUSTOMER_DELETE_CONFIRMATION })
  @Transform(({ value }) =>
    typeof value === 'string'
      ? normalizeCustomerDeleteConfirmation(value)
      : value,
  )
  @IsString({ message: CUSTOMER_DELETE_CONFIRMATION_INVALID_MESSAGE })
  @Equals(CUSTOMER_DELETE_CONFIRMATION, {
    message: CUSTOMER_DELETE_CONFIRMATION_INVALID_MESSAGE,
  })
  confirmation: string;

  @ApiPropertyOptional({ example: 'Sifre123!' })
  @IsOptional()
  @IsString({ message: 'Şifre metin olmalıdır' })
  @MaxLength(128, { message: 'Şifre en fazla 128 karakter olabilir' })
  password?: string;
}

export class UpdateCustomerProfileDto {
  @ApiPropertyOptional({ example: 'Ahmet' })
  @IsOptional()
  @TrimString()
  @IsString({ message: 'Ad metin olmalıdır' })
  @IsNotEmpty({ message: 'Ad boş bırakılamaz' })
  @MaxLength(60, { message: 'Ad en fazla 60 karakter olabilir' })
  firstName?: string;

  @ApiPropertyOptional({ example: 'Yılmaz' })
  @IsOptional()
  @TrimString()
  @IsString({ message: 'Soyad metin olmalıdır' })
  @IsNotEmpty({ message: 'Soyad boş bırakılamaz' })
  @MaxLength(60, { message: 'Soyad en fazla 60 karakter olabilir' })
  lastName?: string;

  @ApiPropertyOptional({ example: '05551234567' })
  @IsOptional()
  @TrimString()
  @IsString({ message: 'Telefon numarası metin olmalıdır' })
  @MaxLength(20, { message: 'Telefon numarası en fazla 20 karakter olabilir' })
  phone?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @PreserveRawInput()
  @IsBoolean({
    message:
      'Ticari elektronik ileti izni geçerli bir boolean değer olmalıdır.',
  })
  marketingConsent?: boolean;
}

export class TrackOrderRequestCodeDto {
  @ApiProperty({ example: 'PM-20260824-14907' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString({ message: 'Sipariş numarası metin olmalıdır' })
  @IsNotEmpty({ message: 'Sipariş numarası zorunludur' })
  @Matches(ORDER_NUMBER_REGEX, {
    message: 'Geçerli bir sipariş numarası giriniz (ör. PM-20260824-14907)',
  })
  orderNumber: string;

  @ApiProperty({ example: 'musteri@example.com' })
  @TrimString()
  @IsEmail({}, { message: 'Geçerli bir e-posta adresi giriniz' })
  @MaxLength(254, { message: 'E-posta en fazla 254 karakter olabilir' })
  email: string;

  @ApiPropertyOptional({
    example: '0.turnstile-token...',
    description: 'Cloudflare Turnstile doğrulama belirteci',
  })
  @IsOptional()
  @TrimString()
  @IsString({ message: 'Güvenlik doğrulama kodu metin olmalıdır' })
  @MaxLength(2048, { message: 'Güvenlik doğrulama kodu geçersiz' })
  turnstileToken?: string;
}

export class TrackOrderVerifyDto {
  @ApiProperty({ example: 'PM-20260824-14907' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString({ message: 'Sipariş numarası metin olmalıdır' })
  @IsNotEmpty({ message: 'Sipariş numarası zorunludur' })
  @Matches(ORDER_NUMBER_REGEX, {
    message: 'Geçerli bir sipariş numarası giriniz (ör. PM-20260824-14907)',
  })
  orderNumber: string;

  @ApiProperty({ example: 'musteri@example.com' })
  @TrimString()
  @IsEmail({}, { message: 'Geçerli bir e-posta adresi giriniz' })
  @MaxLength(254, { message: 'E-posta en fazla 254 karakter olabilir' })
  email: string;

  @ApiProperty({ example: '123456' })
  @TrimString()
  @IsString({ message: 'Doğrulama kodu metin olmalıdır' })
  @Matches(/^\d{6}$/, {
    message: 'Doğrulama kodu 6 haneli sayı olmalıdır',
  })
  code: string;
}

// ========== CUSTOMER ADDRESSES ==========

export const ALLOWED_ADDRESS_TYPES = ['home', 'work'] as const;

export class CreateCustomerAddressDto {
  @ApiProperty({ example: 'Ev Adresim' })
  @TrimString()
  @IsString({ message: 'Adres başlığı metin olmalıdır' })
  @IsNotEmpty({ message: 'Adres başlığı zorunludur' })
  @MaxLength(CUSTOMER_ADDRESS_MAX_LENGTHS.title, {
    message: `Adres başlığı en fazla ${CUSTOMER_ADDRESS_MAX_LENGTHS.title} karakter olabilir`,
  })
  title: string;

  @ApiProperty({ example: 'Ahmet Yılmaz' })
  @TrimString()
  @IsString({ message: 'Ad soyad metin olmalıdır' })
  @IsNotEmpty({ message: 'Ad soyad zorunludur' })
  @MaxLength(CUSTOMER_ADDRESS_MAX_LENGTHS.fullName, {
    message: `Ad soyad en fazla ${CUSTOMER_ADDRESS_MAX_LENGTHS.fullName} karakter olabilir`,
  })
  fullName: string;

  @ApiProperty({ example: '05551234567' })
  @TrimString()
  @IsString({ message: 'Telefon numarası metin olmalıdır' })
  @IsNotEmpty({ message: 'Telefon numarası zorunludur' })
  @MaxLength(CUSTOMER_ADDRESS_MAX_LENGTHS.phone, {
    message: `Telefon numarası en fazla ${CUSTOMER_ADDRESS_MAX_LENGTHS.phone} karakter olabilir`,
  })
  phone: string;

  @ApiProperty({ example: 'Atatürk Mah. Cumhuriyet Cad. No:123' })
  @TrimString()
  @IsString({ message: 'Açık adres metin olmalıdır' })
  @IsNotEmpty({ message: 'Açık adres zorunludur' })
  @MaxLength(CUSTOMER_ADDRESS_MAX_LENGTHS.address, {
    message: `Açık adres en fazla ${CUSTOMER_ADDRESS_MAX_LENGTHS.address} karakter olabilir`,
  })
  address: string;

  @ApiProperty({ example: 'İstanbul' })
  @TrimString()
  @IsString({ message: 'Şehir metin olmalıdır' })
  @IsNotEmpty({ message: 'Şehir zorunludur' })
  @MaxLength(CUSTOMER_ADDRESS_MAX_LENGTHS.city, {
    message: `Şehir en fazla ${CUSTOMER_ADDRESS_MAX_LENGTHS.city} karakter olabilir`,
  })
  city: string;

  @ApiProperty({ example: 'Kadıköy' })
  @TrimString()
  @IsString({ message: 'İlçe metin olmalıdır' })
  @IsNotEmpty({ message: 'İlçe zorunludur' })
  @MaxLength(CUSTOMER_ADDRESS_MAX_LENGTHS.district, {
    message: `İlçe en fazla ${CUSTOMER_ADDRESS_MAX_LENGTHS.district} karakter olabilir`,
  })
  district: string;

  @ApiPropertyOptional({ example: '34000' })
  @TrimString()
  @IsString({ message: 'Posta kodu metin olmalıdır' })
  @MaxLength(CUSTOMER_ADDRESS_MAX_LENGTHS.postalCode, {
    message: `Posta kodu en fazla ${CUSTOMER_ADDRESS_MAX_LENGTHS.postalCode} karakter olabilir`,
  })
  @IsOptional()
  postalCode?: string;

  @ApiPropertyOptional({ example: false })
  @IsBoolean({ message: 'Varsayılan adres seçimi geçerli bir değer olmalıdır' })
  @IsOptional()
  isDefault?: boolean;

  @ApiPropertyOptional({ example: 'home', enum: ALLOWED_ADDRESS_TYPES })
  @IsIn(ALLOWED_ADDRESS_TYPES, {
    message: 'Adres tipi home veya work olmalıdır',
  })
  @IsOptional()
  type?: 'home' | 'work';
}

export class UpdateCustomerAddressDto extends PartialType(
  CreateCustomerAddressDto,
) {}
