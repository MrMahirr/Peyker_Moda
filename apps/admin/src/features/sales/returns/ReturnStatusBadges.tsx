import { Badge } from '@/components/ui/Badge';
import {
    returnsService,
    type ReturnSource,
    type ReturnStatus,
} from '../services/returns.service';
import { getReturnSourceVariant, getReturnStatusVariant } from './returnConstants';

interface ReturnStatusBadgeProps {
    status: ReturnStatus;
}

export const ReturnStatusBadge = ({ status }: ReturnStatusBadgeProps) => {
    return (
        <Badge variant={getReturnStatusVariant(status)} dot>
            {returnsService.getStatusLabel(status)}
        </Badge>
    );
};

interface ReturnSourceBadgeProps {
    source: ReturnSource;
}

export const ReturnSourceBadge = ({ source }: ReturnSourceBadgeProps) => {
    return (
        <Badge variant={getReturnSourceVariant(source)}>
            {returnsService.getSourceLabel(source)}
        </Badge>
    );
};
