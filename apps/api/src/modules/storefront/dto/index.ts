import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsNumber,
  IsInt,
  Min,
  Max,
  MaxLength,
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

const PreserveRawInput = () =>
  Transform(
    ({ obj, key }) => (obj as Record<string, unknown> | undefined)?.[key],
  );

export const ALLOWED_CHECKOUT_PAYMENT_METHODS = [
  PaymentMethod.CASH,
  PaymentMethod.CREDIT_CARD,
  PaymentMethod.BANK_TRANSFER,
] as const;

// ========== CART ==========

export class CartItemDto {
  @ApiProperty({ example: 'variant-uuid' })
  @IsUUID()
  variantId: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  @Max(99, { message: 'Adet en fazla 99 olabilir' })
  quantity: number;
}

export class UpdateCartDto {
  @ApiProperty({ type: [CartItemDto] })
  @IsArray()
  @ArrayNotEmpty({ message: 'Sepet boş olamaz' })
  @ArrayMaxSize(50, { message: 'Sepette en fazla 50 farklı ürün olabilir' })
  @ValidateNested({ each: true })
  @Type(() => CartItemDto)
  items: CartItemDto[];

  @ApiPropertyOptional({ example: 'SUMMER20' })
  @IsString()
  @MaxLength(64, { message: 'Kupon kodu en fazla 64 karakter olabilir' })
  @IsOptional()
  couponCode?: string;
}

// ========== CHECKOUT ==========

export class ShippingAddressDto {
  @ApiProperty({ example: 'Ahmet Yılmaz' })
  @IsString()
  @IsNotEmpty({ message: 'Ad soyad zorunludur' })
  @MaxLength(100, { message: 'Ad Soyad en fazla 100 karakter olabilir' })
  fullName: string;

  @ApiProperty({ example: '05551234567' })
  @IsString()
  @IsNotEmpty({ message: 'Telefon numarası zorunludur' })
  @MaxLength(20, { message: 'Telefon numarası en fazla 20 karakter olabilir' })
  phone: string;

  @ApiPropertyOptional({ example: 'ahmet@email.com' })
  @IsEmail()
  @MaxLength(254, { message: 'E-posta en fazla 254 karakter olabilir' })
  @IsOptional()
  email?: string;

  @ApiProperty({ example: 'Atatürk Mah. Cumhuriyet Cad. No:123' })
  @IsString()
  @IsNotEmpty({ message: 'Açık adres zorunludur' })
  @MaxLength(500, { message: 'Açık adres en fazla 500 karakter olabilir' })
  address: string;

  @ApiProperty({ example: 'İstanbul' })
  @IsString()
  @IsNotEmpty({ message: 'Şehir zorunludur' })
  @MaxLength(100, { message: 'Şehir en fazla 100 karakter olabilir' })
  city: string;

  @ApiPropertyOptional({ example: 'Kadıköy' })
  @IsString()
  @MaxLength(100, { message: 'İlçe en fazla 100 karakter olabilir' })
  @IsOptional()
  district?: string;

  @ApiPropertyOptional({ example: '34000' })
  @IsString()
  @MaxLength(20, { message: 'Posta kodu en fazla 20 karakter olabilir' })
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
  @IsArray()
  @ArrayNotEmpty({ message: 'Sepet boş olamaz' })
  @ArrayMaxSize(50, { message: 'Sepette en fazla 50 farklı ürün olabilir' })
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
    description: 'Sıralama: price_asc, price_desc, newest, popular',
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
  @IsEmail()
  @MaxLength(254, { message: 'E-posta en fazla 254 karakter olabilir' })
  email: string;

  @ApiProperty({ example: 'Sifre123!' })
  @IsString()
  @MaxLength(128, { message: 'Şifre en fazla 128 karakter olabilir' })
  password: string;
}

export class CustomerRegisterDto {
  @ApiProperty({ example: 'Ahmet' })
  @IsString()
  @MaxLength(100, { message: 'Ad en fazla 100 karakter olabilir' })
  firstName: string;

  @ApiProperty({ example: 'Yılmaz' })
  @IsString()
  @MaxLength(100, { message: 'Soyad en fazla 100 karakter olabilir' })
  lastName: string;

  @ApiProperty({ example: 'ahmet@example.com' })
  @IsEmail()
  @MaxLength(254, { message: 'E-posta en fazla 254 karakter olabilir' })
  email: string;

  @ApiPropertyOptional({ example: '05551234567' })
  @IsString()
  @MaxLength(20, { message: 'Telefon numarası en fazla 20 karakter olabilir' })
  @IsOptional()
  phone?: string;

  @ApiProperty({ example: 'Sifre123!' })
  @IsString()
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

export class UpdateCustomerProfileDto {
  @ApiPropertyOptional({ example: 'Ahmet' })
  @IsOptional()
  @IsString({ message: 'Ad metin olmalıdır' })
  @MaxLength(100, { message: 'Ad en fazla 100 karakter olabilir' })
  firstName?: string;

  @ApiPropertyOptional({ example: 'Yılmaz' })
  @IsOptional()
  @IsString({ message: 'Soyad metin olmalıdır' })
  @MaxLength(100, { message: 'Soyad en fazla 100 karakter olabilir' })
  lastName?: string;

  @ApiPropertyOptional({ example: '05551234567' })
  @IsOptional()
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

export class TrackOrderDto {
  @ApiProperty({ example: 'PM-20260824-14907' })
  @IsString()
  orderNumber: string;

  @ApiProperty({ example: '05551234567' })
  @IsString()
  phone: string;
}

// ========== CUSTOMER ADDRESSES ==========

export const ALLOWED_ADDRESS_TYPES = ['home', 'work'] as const;

export class CreateCustomerAddressDto {
  @ApiProperty({ example: 'Ev Adresim' })
  @IsString()
  @IsNotEmpty({ message: 'Adres başlığı zorunludur' })
  title: string;

  @ApiProperty({ example: 'Ahmet Yılmaz' })
  @IsString()
  @IsNotEmpty({ message: 'Ad soyad zorunludur' })
  fullName: string;

  @ApiProperty({ example: '05551234567' })
  @IsString()
  @IsNotEmpty({ message: 'Telefon numarası zorunludur' })
  phone: string;

  @ApiProperty({ example: 'Atatürk Mah. Cumhuriyet Cad. No:123' })
  @IsString()
  @IsNotEmpty({ message: 'Açık adres zorunludur' })
  address: string;

  @ApiProperty({ example: 'İstanbul' })
  @IsString()
  @IsNotEmpty({ message: 'Şehir zorunludur' })
  city: string;

  @ApiProperty({ example: 'Kadıköy' })
  @IsString()
  @IsNotEmpty({ message: 'İlçe zorunludur' })
  district: string;

  @ApiPropertyOptional({ example: '34000' })
  @IsString()
  @IsOptional()
  postalCode?: string;

  @ApiPropertyOptional({ example: false })
  @IsBoolean()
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
