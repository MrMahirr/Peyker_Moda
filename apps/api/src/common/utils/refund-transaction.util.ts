import { PaymentMethod, Prisma, TransactionType } from '@prisma/client';

export const REFUND_TRANSACTION_CATEGORY = 'RETURN_REFUND';

export interface CreateRefundExpenseTransactionParams {
  orderId: string;
  orderNumber: string;
  amount: number;
  paymentMethod?: PaymentMethod;
  reference?: string;
  notes?: string;
  userId: string;
}

export async function createRefundExpenseTransaction(
  tx: Prisma.TransactionClient,
  params: CreateRefundExpenseTransactionParams,
) {
  const trimmedNotes = params.notes?.trim();

  return tx.transaction.create({
    data: {
      type: TransactionType.EXPENSE,
      category: REFUND_TRANSACTION_CATEGORY,
      amount: params.amount,
      description: trimmedNotes
        ? `Refund for order ${params.orderNumber}: ${trimmedNotes}`
        : `Refund for order ${params.orderNumber}`,
      reference: params.reference || params.orderId,
      paymentMethod: params.paymentMethod,
      orderId: params.orderId,
      userId: params.userId,
    },
  });
}
