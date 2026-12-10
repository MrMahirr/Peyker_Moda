import { useId, useState } from 'react';
import { AlertTriangle, XCircle } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { getPaymentProviderLabel, getPaymentProviderPanelName, getPaymentProviderPanelPossessive, paymentProviderSupportsCancel } from '../payments/paymentProviders';

export type CancelOrderModalMode = 'standard' | 'providerRefundConfirmed';

interface CancelOrderModalProps {
    mode: CancelOrderModalMode | null;
    orderNumber: string;
    paymentProvider?: string | null;
    isSubmitting: boolean;
    onClose: () => void;
    onConfirm: (payload: {
        reason?: string;
        providerRefundConfirmed?: boolean;
    }) => Promise<boolean>;
}

interface CancelOrderModalContentProps {
    mode: CancelOrderModalMode;
    orderNumber: string;
    paymentProvider?: string | null;
    isSubmitting: boolean;
    onClose: () => void;
    onConfirm: (payload: {
        reason?: string;
        providerRefundConfirmed?: boolean;
    }) => Promise<boolean>;
}

const CancelOrderModalContent = ({
    mode,
    orderNumber,
    paymentProvider,
    isSubmitting,
    onClose,
    onConfirm,
}: CancelOrderModalContentProps) => {
    const formId = useId();
    const [reason, setReason] = useState('');
    const isProviderRefundMode = mode === 'providerRefundConfirmed';
    const providerLabel = paymentProvider ? getPaymentProviderLabel(paymentProvider) : 'ödeme sağlayıcısı';
    const providerPanel = paymentProvider ? getPaymentProviderPanelPossessive(paymentProvider) : 'ödeme sağlayıcısı panelinde';
    const providerPanelFrom = paymentProvider ? getPaymentProviderPanelName(paymentProvider) : 'ödeme sağlayıcısı panelinden';

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const trimmedReason = reason.trim();
        const succeeded = await onConfirm({
            reason: trimmedReason || undefined,
            ...(isProviderRefundMode ? { providerRefundConfirmed: true } : {}),
        });
        if (succeeded) {
            onClose();
        }
    };

    const footer = (
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3">
            <Button
                type="button"
                variant="secondary"
                onClick={onClose}
                disabled={isSubmitting}
                className="w-full sm:w-auto"
            >
                Vazgeç
            </Button>
            <Button
                type="submit"
                form={formId}
                variant="destructive"
                loading={isSubmitting}
                icon={!isSubmitting ? <XCircle className="h-4 w-4" /> : undefined}
                className="w-full sm:w-auto"
            >
                {isProviderRefundMode
                    ? 'İade doğrulandı, siparişi iptal et'
                    : 'Siparişi İptal Et'}
            </Button>
        </div>
    );

    return (
        <Modal
            isOpen
            onClose={isSubmitting ? () => undefined : onClose}
            title={
                isProviderRefundMode
                    ? 'İade Doğrulandı — Siparişi İptal Et'
                    : 'Siparişi İptal Et'
            }
            description={`Sipariş #${orderNumber}`}
            size="sm"
            footer={footer}
        >
            <form
                id={formId}
                onSubmit={(e) => void handleSubmit(e)}
                className="space-y-4"
            >
                {isProviderRefundMode ? (
                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
                        <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                        <p className="leading-relaxed font-medium">
                            Bu işlem sağlayıcıya yeni bir iade isteği göndermez. İadenin {providerPanel} yapıldığını doğruladıysanız devam edin.
                        </p>
                    </div>
                ) : (
                    <p className="text-sm text-zinc-600 leading-relaxed">
                        {!paymentProvider
                            ? 'Siparişi iptal etmek istediğinize emin misiniz? Online kart ödemesi varsa iade başlatılır.'
                            : !paymentProviderSupportsCancel(paymentProvider)
                            ? `Siparişi iptal etmek istediğinize emin misiniz? ${providerLabel} sağlayıcısında iptal yerine iade başlatılır.`
                            : `Siparişi iptal etmek istediğinize emin misiniz? Online kart ödemesi varsa ${providerLabel} üzerinden iade başlatılır.`}
                    </p>
                )}

                <Textarea
                    label="İptal Sebebi (Opsiyonel)"
                    placeholder={
                        isProviderRefundMode
                            ? `Örn: ${providerPanelFrom} iade işlemi doğrulandı.`
                            : 'İptal sebebini girebilirsiniz...'
                    }
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    disabled={isSubmitting}
                />
            </form>
        </Modal>
    );
};

export const CancelOrderModal = ({
    mode,
    orderNumber,
    paymentProvider,
    isSubmitting,
    onClose,
    onConfirm,
}: CancelOrderModalProps) => {
    if (!mode) return null;

    return (
        <CancelOrderModalContent
            key={mode}
            mode={mode}
            orderNumber={orderNumber}
            paymentProvider={paymentProvider}
            isSubmitting={isSubmitting}
            onClose={onClose}
            onConfirm={onConfirm}
        />
    );
};
