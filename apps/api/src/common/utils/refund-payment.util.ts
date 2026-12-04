import {
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from '@prisma/client';

export interface CreateRefundPaymentParams {
  orderId: string;
  amount: number;
  method: PaymentMethod;
  reference: string;
  notes?: string;
  posSessionId?: string | null;
}

/**
 * İade veya ödenmiş sipariş iptali için pozitif tutarlı REFUND ödeme kaydı oluşturur.
 * Orijinal CHARGE ödeme kayıtlarının durumunu ASLA değiştirmez.
 */
export async function createRefundPayment(
  tx: Prisma.TransactionClient,
  params: CreateRefundPaymentParams,
) {
  const trimmedNotes = params.notes?.trim();

  return tx.payment.create({
    data: {
      orderId: params.orderId,
      amount: params.amount,
      method: params.method,
      kind: PaymentKind.REFUND,
      status: PaymentStatus.COMPLETED,
      reference: params.reference,
      ...(trimmedNotes ? { notes: trimmedNotes } : {}),
      ...(params.posSessionId ? { posSessionId: params.posSessionId } : {}),
    },
  });
}

/**
 * Aktif (kapatılmamış) POS oturumu varsa kimliğini döndürür.
 */
export async function findActivePosSessionId(
  tx: Prisma.TransactionClient,
  userId?: string,
): Promise<string | null> {
  if (!userId || !tx.posSession?.findFirst) {
    return null;
  }

  const session = await tx.posSession.findFirst({
    where: { userId, closedAt: null },
    orderBy: { openedAt: 'desc' },
    select: { id: true },
  });

  return session?.id ?? null;
}
