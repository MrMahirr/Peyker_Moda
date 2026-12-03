import { Button } from '@/components/ui/Button';
import { Edit, Eye, Trash } from 'lucide-react';
import type { Customer } from '../api/customerService';

interface CustomerTableActionsProps {
    customer: Customer;
    onView: (id: string) => void;
    onEdit: (customer: Customer) => void;
    onDelete: (id: string) => void;
}

export const CustomerTableActions = ({
    customer,
    onView,
    onEdit,
    onDelete,
}: CustomerTableActionsProps) => (
    <div className="flex justify-end items-center gap-1" onClick={(e) => e.stopPropagation()}>
        <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11 text-zinc-500 hover:text-indigo-600 hover:bg-indigo-50"
            onClick={() => onView(customer.id)}
            aria-label={`${customer.firstName} ${customer.lastName} detayını görüntüle`}
            title="Detay"
        >
            <Eye className="h-4 w-4" />
        </Button>
        <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11 text-zinc-500 hover:text-amber-600 hover:bg-amber-50"
            onClick={() => onEdit(customer)}
            aria-label={`${customer.firstName} ${customer.lastName} bilgilerini düzenle`}
            title="Düzenle"
        >
            <Edit className="h-4 w-4" />
        </Button>
        <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11 text-zinc-400 hover:text-red-600 hover:bg-red-50"
            onClick={() => onDelete(customer.id)}
            aria-label={`${customer.firstName} ${customer.lastName} kaydını sil`}
            title="Sil"
        >
            <Trash className="h-4 w-4" />
        </Button>
    </div>
);
