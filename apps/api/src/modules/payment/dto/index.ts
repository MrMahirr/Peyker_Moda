import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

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

  @ApiPropertyOptional({ description: 'Opsiyonel konuşma kimliği (güvenilmez)' })
  @IsOptional()
  @IsString()
  conversationId?: string;

  @ApiPropertyOptional({ description: 'Opsiyonel sağlayıcı durumu (güvenilmez)' })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ description: 'Opsiyonel 3DS konuşma verisi (güvenilmez)' })
  @IsOptional()
  @IsString()
  conversationData?: string;

  @ApiPropertyOptional({ description: 'Opsiyonel 3DS MD durumu (güvenilmez)' })
  @IsOptional()
  @IsString()
  mdStatus?: string;
}
