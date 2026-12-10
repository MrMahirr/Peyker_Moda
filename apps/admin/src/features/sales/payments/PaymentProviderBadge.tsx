import { Badge } from '@/components/ui/Badge';
import { getPaymentProviderLabel } from './paymentProviders';

interface PaymentProviderBadgeProps {
    provider: string;
}

export const PaymentProviderBadge = ({ provider }: PaymentProviderBadgeProps) => (
    <Badge variant="outline">{getPaymentProviderLabel(provider)}</Badge>
);
