import { useId, useState } from 'react';
import { Truck } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import type { Carrier } from '../../shipping/types';

interface ShipOrderModalProps {
    isOpen: boolean;
    carriers: Carrier[];
    isSubmitting: boolean;
    onClose: () => void;
    onSubmit: (payload: { cargoProvider: string; cargoTrackingCode: string }) => Promise<boolean>;
}

export const ShipOrderModal = ({
    isOpen,
    carriers,
    isSubmitting,
    onClose,
    onSubmit,
}: ShipOrderModalProps) => {
    const formId = useId();
    const [cargoProvider, setCargoProvider] = useState('');
    const [cargoTrackingCode, setCargoTrackingCode] = useState('');
    const [validationError, setValidationError] = useState<string | null>(null);

    const handleClose = () => {
        setValidationError(null);
        onClose();
    };

    const handleFormSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const provider = cargoProvider.trim();
        const tracking = cargoTrackingCode.trim();

        if (!provider || !tracking) {
            setValidationError('Kargo firması ve takip numarası zorunludur.');
            return;
        }

        setValidationError(null);
        const succeeded = await onSubmit({
            cargoProvider: provider,
            cargoTrackingCode: tracking,
        });

        if (succeeded) {
            setCargoProvider('');
            setCargoTrackingCode('');
            onClose();
        }
    };

    const carrierOptions = carriers.map((c) => ({
        value: c.name,
        label: c.name,
    }));

    const modalFooter = (
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3">
            <Button
                type="button"
                variant="secondary"
                onClick={handleClose}
                disabled={isSubmitting}
                className="w-full sm:w-auto"
            >
                İptal
            </Button>
            <Button
                type="submit"
                form={formId}
                loading={isSubmitting}
                icon={!isSubmitting ? <Truck className="h-4 w-4" /> : undefined}
                className="w-full sm:w-auto bg-orange-600 hover:bg-orange-700 text-white"
            >
                Kargoya Ver
            </Button>
        </div>
    );

    return (
        <Modal
            isOpen={isOpen}
            onClose={handleClose}
            title="Siparişi Kargoya Ver"
            description="Kargo firması ve takip numarası bilgilerini girin."
            size="sm"
            footer={modalFooter}
        >
            <form id={formId} onSubmit={(e) => void handleFormSubmit(e)} className="space-y-4">
                {carrierOptions.length > 0 ? (
                    <Select
                        label="Kargo Firması"
                        placeholder="Kargo Firması Seçin"
                        options={carrierOptions}
                        value={cargoProvider}
                        onChange={(e) => {
                            setCargoProvider(e.target.value);
                            if (validationError) setValidationError(null);
                        }}
                    />
                ) : (
                    <Input
                        label="Kargo Firması"
                        placeholder="Örn: Yurtiçi Kargo"
                        value={cargoProvider}
                        onChange={(e) => {
                            setCargoProvider(e.target.value);
                            if (validationError) setValidationError(null);
                        }}
                    />
                )}

                <Input
                    label="Takip Numarası"
                    placeholder="Kargo takip numarasını giriniz"
                    value={cargoTrackingCode}
                    onChange={(e) => {
                        setCargoTrackingCode(e.target.value);
                        if (validationError) setValidationError(null);
                    }}
                />

                {validationError && (
                    <p role="alert" className="text-xs font-medium text-red-600">
                        {validationError}
                    </p>
                )}
            </form>
        </Modal>
    );
};
