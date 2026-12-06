import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentAttemptStatus } from '@prisma/client';

export class PaymentAttemptsQueryDto {
  @ApiPropertyOptional({
    enum: PaymentAttemptStatus,
    description:
      'Ödeme denemesi durumu filtresi (boşsa REFUND_REQUIRED ve REFUND_IN_PROGRESS döner)',
  })
  @IsOptional()
  @IsEnum(PaymentAttemptStatus, {
    message: 'Geçersiz ödeme denemesi durumu',
  })
  status?: PaymentAttemptStatus;

  @ApiPropertyOptional({ example: 1, minimum: 1 })
  @IsOptional()
  @IsInt({ message: 'Sayfa numarası tam sayı olmalıdır' })
  @Min(1, { message: 'Sayfa numarası en az 1 olmalıdır' })
  page?: number;

  @ApiPropertyOptional({ example: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @IsInt({ message: 'Sayfa boyutu tam sayı olmalıdır' })
  @Min(1, { message: 'Sayfa boyutu en az 1 olmalıdır' })
  @Max(100, { message: 'Sayfa boyutu en fazla 100 olabilir' })
  limit?: number;
}

export class InitializePaymentDto {
  @ApiProperty({ example: 'order-uuid' })
  @IsUUID('4', { message: 'Geçerli bir sipariş kimliği gereklidir' })
  orderId: string;
}

/**
 * İyzico Checkout Form / 3DS callback gövdesi.
 * İstemciden gelen conversationId/status gibi alanlar isteğe bağlı kabul edilir
 * ancak ASLA doğrulanmamış veri olarak güvenilmez; tüm ödeme doğrulaması
 * yalnızca `token` üzerinden İyzico sunucusu sorgulanarak yapılır.
 */
export class PaymentCallbackDto {
  @ApiProperty({ description: 'İyzico ödeme doğrulama tokenı' })
  @IsString({ message: 'Geçerli bir ödeme doğrulama tokenı gereklidir' })
  @IsNotEmpty({ message: 'Ödeme doğrulama tokenı zorunludur' })
  token: string;

  @ApiPropertyOptional({
    description: 'Opsiyonel konuşma kimliği (güvenilmez)',
  })
  @IsOptional()
  @IsString()
  conversationId?: string;

  @ApiPropertyOptional({
    description: 'Opsiyonel sağlayıcı durumu (güvenilmez)',
  })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({
    description: 'Opsiyonel 3DS konuşma verisi (güvenilmez)',
  })
  @IsOptional()
  @IsString()
  conversationData?: string;

  @ApiPropertyOptional({ description: 'Opsiyonel 3DS MD durumu (güvenilmez)' })
  @IsOptional()
  @IsString()
  mdStatus?: string;
}
