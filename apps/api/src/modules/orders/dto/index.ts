import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsNumber,
  IsInt,
  Min,
  IsUUID,
  IsEnum,
  IsIn,
  IsArray,
  ArrayMinSize,
  ValidateNested,
  IsBoolean,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  OrderSource,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from '@prisma/client';

export const ALLOWED_ORDER_SORT_FIELDS = [
  'createdAt',
  'totalAmount',
  'orderNumber',
  'status',
] as const;

export type OrderSortField = (typeof ALLOWED_ORDER_SORT_FIELDS)[number];

export class OrderItemDto {
  @ApiProperty({ example: 'variant-uuid', description: 'Varyant ID' })
  @IsUUID()
  variantId: string;

  @ApiProperty({ example: 2, description: 'Miktar' })
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiPropertyOptional({ example: 10, description: 'İndirim tutarı' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  discount?: number;
}

export class CreateOrderDto {
  @ApiPropertyOptional({
    example: 'customer-uuid',
    description: 'Müşteri ID (opsiyonel)',
  })
  @IsUUID()
  @IsOptional()
  customerId?: string;

  @ApiProperty({ type: [OrderItemDto], description: 'Sipariş kalemleri' })
  @IsArray()
  @ArrayMinSize(1, { message: 'En az bir sipariş kalemi gereklidir' })
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items: OrderItemDto[];

  @ApiPropertyOptional({
    example: 'Kapıda ödeme yapılacak',
    description: 'Sipariş notu',
  })
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({ example: 50, description: 'Genel indirim tutarı' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  discountAmount?: number;

  @ApiPropertyOptional({ example: 'SUMMER20', description: 'Kupon kodu' })
  @IsString()
  @IsOptional()
  couponCode?: string;
}

export class UpdateOrderStatusDto {
  @ApiProperty({
    enum: OrderStatus,
    example: 'CONFIRMED',
    description: 'Yeni durum',
  })
  @IsEnum(OrderStatus)
  status: OrderStatus;

  @ApiPropertyOptional({
    example: 'Ürünler kontrol edildi',
    description: 'Durum notu',
  })
  @IsString()
  @IsOptional()
  note?: string;
}

export class OrderQueryDto {
  @ApiPropertyOptional({ example: 1 })
  @IsInt()
  @Min(1)
  @IsOptional()
  page?: number;

  @ApiPropertyOptional({ example: 10 })
  @IsInt()
  @Min(1)
  @IsOptional()
  limit?: number;

  @ApiPropertyOptional({
    example: 'PM-20260824-14907',
    description: 'Sipariş numarası ile arama',
  })
  @IsString()
  @IsOptional()
  search?: string;

  @ApiPropertyOptional({ example: 'customer-uuid' })
  @IsUUID()
  @IsOptional()
  customerId?: string;

  @ApiPropertyOptional({ enum: OrderStatus })
  @IsEnum(OrderStatus)
  @IsOptional()
  status?: OrderStatus;

  @ApiPropertyOptional({ enum: OrderSource })
  @IsEnum(OrderSource)
  @IsOptional()
  source?: OrderSource;

  @ApiPropertyOptional({
    example: '2026-01-01',
    description: 'Başlangıç tarihi',
  })
  @IsString()
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'Bitiş tarihi' })
  @IsString()
  @IsOptional()
  endDate?: string;

  @ApiPropertyOptional({
    example: 'createdAt',
    enum: ALLOWED_ORDER_SORT_FIELDS,
  })
  @IsIn(ALLOWED_ORDER_SORT_FIELDS, {
    message:
      'Geçersiz sıralama alanı. İzin verilenler: createdAt, totalAmount, orderNumber, status',
  })
  @IsOptional()
  sortBy?: OrderSortField;

  @ApiPropertyOptional({ example: 'desc', enum: ['asc', 'desc'] })
  @IsIn(['asc', 'desc'], {
    message: 'Sıralama yönü asc veya desc olmalıdır',
  })
  @IsOptional()
  sortOrder?: 'asc' | 'desc';
}

export const ADD_PAYMENT_METHODS = {
  CASH: PaymentMethod.CASH,
  CREDIT_CARD: PaymentMethod.CREDIT_CARD,
  DEBIT_CARD: PaymentMethod.DEBIT_CARD,
  BANK_TRANSFER: PaymentMethod.BANK_TRANSFER,
  OTHER: PaymentMethod.OTHER,
} as const;

export type AddPaymentMethod =
  (typeof ADD_PAYMENT_METHODS)[keyof typeof ADD_PAYMENT_METHODS];

export class AddPaymentDto {
  @ApiProperty({
    enum: Object.values(ADD_PAYMENT_METHODS),
    example: 'CASH',
    description: 'Ödeme yöntemi (STORE_CREDIT hariç)',
  })
  @IsEnum(ADD_PAYMENT_METHODS, {
    message: 'Mağaza kredisi yalnızca değişim akışıyla kullanılabilir',
  })
  method: AddPaymentMethod;

  @ApiProperty({ example: 500, description: 'Ödeme tutarı' })
  @IsNumber()
  @Min(0.01, { message: 'Ödeme tutarı 0 TL’den büyük olmalıdır' })
  amount: number;

  @ApiPropertyOptional({ example: 'Nakit ödendi', description: 'Ödeme notu' })
  @IsString()
  @IsOptional()
  note?: string;
}

export class CreateOrderNoteDto {
  @ApiProperty({ example: 'Musteri teslimat saati icin tekrar aranacak.' })
  @IsString()
  @IsNotEmpty()
  content: string;

  @ApiPropertyOptional({ example: true })
  @IsBoolean()
  @IsOptional()
  isInternal?: boolean;
}

export class CancelOrderDto {
  @ApiPropertyOptional({
    example: 'Müşteri talebi',
    description: 'İptal nedeni',
  })
  @IsString()
  @IsOptional()
  reason?: string;

  @ApiPropertyOptional({
    example: false,
    description:
      'Kart iadesinin iyzico panelinde yönetici tarafından doğrulandığını belirtir (yalnızca admin rolü ve REFUND_REQUIRED denemesi için)',
  })
  @IsBoolean()
  @IsOptional()
  providerRefundConfirmed?: boolean;
}
