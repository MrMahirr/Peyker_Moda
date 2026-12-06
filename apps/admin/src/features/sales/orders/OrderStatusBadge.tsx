import { Badge } from '@/components/ui/Badge';
import type { Order } from '../services/orders.service';
import type { PaymentAttemptStatus } from '../types';
import {
    ORDER_STATUS_MAP,
    PAYMENT_ATTEMPT_STATUS_MAP,
    PAYMENT_STATUS_MAP,
} from './orderConstants';

interface OrderStatusBadgeProps {
    status: Order['status'] | string;
}

export const OrderStatusBadge = ({ status }: OrderStatusBadgeProps) => {
    const statusInfo = ORDER_STATUS_MAP[status] || {
        label: status,
        variant: 'neutral' as const,
    };

    return (
        <Badge variant={statusInfo.variant} dot>
            {statusInfo.label}
        </Badge>
    );
};

interface PaymentStatusBadgeProps {
    paymentStatus: Order['paymentStatus'] | string;
    source: Order['source'];
}

export const PaymentStatusBadge = ({ paymentStatus, source }: PaymentStatusBadgeProps) => {
    const statusInfo = PAYMENT_STATUS_MAP[paymentStatus] || {
        label: paymentStatus,
        variant: 'neutral' as const,
    };

    const label =
        paymentStatus === 'COMPLETED' && source === 'POS' ? 'Tahsil Edildi' : statusInfo.label;

    return <Badge variant={statusInfo.variant}>{label}</Badge>;
};

interface PaymentAttemptStatusBadgeProps {
    status: PaymentAttemptStatus | string;
}

export const PaymentAttemptStatusBadge = ({ status }: PaymentAttemptStatusBadgeProps) => {
    const statusInfo = PAYMENT_ATTEMPT_STATUS_MAP[status as PaymentAttemptStatus] || {
        label: status,
        variant: 'neutral' as const,
    };

    return (
        <Badge variant={statusInfo.variant} dot>
            {statusInfo.label}
        </Badge>
    );
};
