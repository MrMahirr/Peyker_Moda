import { Prisma } from '@prisma/client';

/**
 * Sipariş satırını veritabanı düzeyinde kilitleyerek (SELECT ... FOR UPDATE)
 * eşzamanlı ödeme, teslimat ve iade işlemlerinde yarış koşullarını önler.
 */
export async function lockOrderRow(
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
}
