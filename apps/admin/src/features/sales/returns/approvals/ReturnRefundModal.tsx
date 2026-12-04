import { useState } from 'react';
import axios from 'axios';
import { Banknote, ShieldAlert, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { formatCurrency } from '@/utils/formatters';
import {
    returnsService,
    type ReturnPaymentMethod,
    type ReturnRequest,
} from '../../services/returns.service';

interface ReturnRefundModalProps {
    returnRequest: ReturnRequest | null;
    isAdmin: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

const REFUND_METHOD_OPTIONS: Array<{ value: ReturnPaymentMethod; label: string }> =
    [
        { value: 'CASH', label: 'Nakit' },
        { value: 'CREDIT_CARD', label: 'Kredi Kartı' },
        { value: 'DEBIT_CARD', label: 'Banka Kartı' },
        { value: 'BANK_TRANSFER', label: 'Havale / EFT' },
        { value: 'OTHER', label: 'Diğer' },
    ];

interface ReturnRefundModalContentProps {
    returnRequest: ReturnRequest;
    isAdmin: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

const ReturnRefundModalContent = ({
    returnRequest,
    isAdmin,
    onClose,
    onSuccess,
}: ReturnRefundModalContentProps) => {
    const defaultMethod: ReturnPaymentMethod =
        returnRequest.refundMethod ??
        returnRequest.originalPaymentMethods[0] ??
        'CASH';

    const [method, setMethod] = useState<ReturnPaymentMethod>(defaultMethod);
    const [reference, setReference] = useState('');
    const [notes, setNotes] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const requiresAdminApprovalForSelectedMethod =
        method === 'CASH' &&
        returnRequest.paidByCard &&
        !returnRequest.cashRefundApprovedById;

    const blockedForNonAdmin = requiresAdminApprovalForSelectedMethod && !isAdmin;

    const handleSubmit = async () => {
        if (blockedForNonAdmin) {
            toast.error(
                'Kartla yapılan satışa nakit iade için admin onayı gerekir.',
            );
            return;
        }

        setSubmitting(true);
        try {
            await returnsService.refund(returnRequest.id, {
                method,
                reference: reference.trim() || undefined,
                notes: notes.trim() || undefined,
                restock: true,
            });
            toast.success('İade ödemesi kaydedildi ve stok güncellendi.');
            onSuccess();
            onClose();
        } catch (err) {
            console.error('Return refund error:', err);
            const message = axios.isAxiosError(err)
                ? (err.response?.data as { message?: string } | undefined)
                      ?.message
                : undefined;
            toast.error(message || 'İade ödemesi tamamlanamadı.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal
            isOpen
            onClose={onClose}
            title="İade Ödemesini Tamamla"
            size="md"
            footer={
                <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={onClose}
                        disabled={submitting}
                    >
                        Vazgeç
                    </Button>
                    <Button
                        type="button"
                        variant="primary"
                        loading={submitting}
                        disabled={blockedForNonAdmin}
                        onClick={() => void handleSubmit()}
                        icon={<Banknote className="h-4 w-4" />}
                    >
                        {formatCurrency(returnRequest.amount)} İade Et
                    </Button>
                </div>
            }
        >
            <div className="space-y-4">
                <div className="rounded-xl bg-zinc-50 border border-zinc-200/80 p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-zinc-500">
                        <span className="font-mono font-bold text-zinc-900">
                            {returnRequest.orderNumber}
                        </span>
                        <span>{returnRequest.customer}</span>
                    </div>
                    <div className="flex items-baseline justify-between pt-1">
                        <span className="text-xs font-semibold text-zinc-600">
                            Ödenecek İade Tutarı
                        </span>
                        <span className="text-lg font-black font-mono text-zinc-900 tabular-nums">
                            {formatCurrency(returnRequest.amount)}
                        </span>
                    </div>
                    {returnRequest.originalPaymentMethods.length > 0 && (
                        <p className="text-xs text-zinc-500">
                            Orijinal ödeme:{' '}
                            <span className="font-semibold text-zinc-700">
                                {returnRequest.originalPaymentMethods
                                    .map((m) =>
                                        returnsService.getPaymentMethodLabel(m),
                                    )
                                    .join(', ')}
                            </span>
                        </p>
                    )}
                </div>

                <Select
                    label="İade Ödeme Yöntemi"
                    value={method}
                    onChange={(e) =>
                        setMethod(e.target.value as ReturnPaymentMethod)
                    }
                    options={REFUND_METHOD_OPTIONS}
                />

                {blockedForNonAdmin && (
                    <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs font-semibold text-amber-900">
                        <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                        <span>
                            Kartla yapılan satışa nakit iade için admin onayı
                            gerekir. Bir adminin &quot;Nakit İadeyi Onayla&quot;
                            işlemini yapması veya orijinal yöntemle iade
                            yapmanız gerekir.
                        </span>
                    </div>
                )}

                {requiresAdminApprovalForSelectedMethod && isAdmin && (
                    <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-semibold text-emerald-900">
                        <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>
                            Admin yetkinizle kart satışına nakit iade onayı bu
                            işlemle birlikte kaydedilecektir.
                        </span>
                    </div>
                )}

                <Input
                    label="Referans / Dekont No (Opsiyonel)"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Örn: POS-REF-123"
                />

                <Input
                    label="Not (Opsiyonel)"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="İade açıklaması..."
                />
            </div>
        </Modal>
    );
};

export const ReturnRefundModal = ({
    returnRequest,
    isAdmin,
    onClose,
    onSuccess,
}: ReturnRefundModalProps) => {
    if (!returnRequest) return null;
    return (
        <ReturnRefundModalContent
            key={returnRequest.id}
            returnRequest={returnRequest}
            isAdmin={isAdmin}
            onClose={onClose}
            onSuccess={onSuccess}
        />
    );
};
