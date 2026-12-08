import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export type OrderDeliveryClient = Prisma.TransactionClient | PrismaService;

export interface OrderDeliveredAtPatch {
  deliveredAt?: Date;
}

/**
 * Mevcut `deliveredAt` değeri boşsa yeni teslim zamanını döner; doluysa mevcut değeri korur.
 */
export function buildOrderDeliveredAtPatch(
  currentDeliveredAt: Date | null | undefined,
  deliveredAt: Date = new Date(),
): OrderDeliveredAtPatch {
  return currentDeliveredAt == null ? { deliveredAt } : {};
}

/**
 * Siparişin `deliveredAt` zaman damgasını yalnızca `null` ise yazar (doluysa ezmez).
 * Hem `orders.service` hem de `shipping.service` teslim akışları için tek ortak yardımcı.
 */
export async function stampOrderDeliveredAtIfNull(
  client: OrderDeliveryClient,
  orderId: string,
  deliveredAt: Date = new Date(),
): Promise<void> {
  await client.order.updateMany({
    where: {
      id: orderId,
      deliveredAt: null,
    },
    data: {
      deliveredAt,
    },
  });
}
