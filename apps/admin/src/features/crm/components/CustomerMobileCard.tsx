import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import { Edit, Eye, Mail, Phone, ShoppingBag, Trash } from 'lucide-react';
import type { Customer } from '../api/customerService';

interface CustomerMobileCardProps {
    customer: Customer;
    onView: (id: string) => void;
    onEdit: (customer: Customer) => void;
    onDelete: (id: string) => void;
}

export const CustomerMobileCard = ({
    customer,
    onView,
    onEdit,
    onDelete,
}: CustomerMobileCardProps) => (
    <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
                <h3 className="font-semibold text-base text-zinc-900 break-words">
                    {customer.firstName} {customer.lastName}
                </h3>
                <div className="space-y-1 text-xs text-zinc-600">
                    <div className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                        <span>{customer.phone}</span>
                    </div>
                    {customer.email && (
                        <div className="flex items-center gap-1.5 min-w-0">
                            <Mail className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                            <span className="truncate">{customer.email}</span>
                        </div>
                    )}
                </div>
            </div>
            {customer.group?.name ? (
                <Badge variant="info" dot className="shrink-0">
                    {customer.group.name}
                </Badge>
            ) : (
                <Badge variant="neutral" className="shrink-0">
                    Standart
                </Badge>
            )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-zinc-50 p-3 border border-zinc-100">
            <div>
                <p className="text-[11px] font-medium text-zinc-500">Toplam Harcama</p>
                <p className="mt-0.5 text-sm font-bold font-mono text-zinc-900">
                    {formatCurrency(customer.totalSpent || 0)}
                </p>
            </div>
            <div>
                <p className="text-[11px] font-medium text-zinc-500">Sipariş Sayısı</p>
                <p className="mt-0.5 text-sm font-semibold text-zinc-800 inline-flex items-center gap-1">
                    <ShoppingBag className="h-3.5 w-3.5 text-zinc-400" />
                    {customer.orderCount || 0} Adet
                </p>
            </div>
        </div>

        <div
            className="flex items-center justify-end gap-1.5 pt-2 border-t border-zinc-100"
            onClick={(e) => e.stopPropagation()}
        >
            <Button
                variant="secondary"
                size="sm"
                className="min-h-11 px-3 text-xs"
                onClick={() => onView(customer.id)}
                aria-label={`${customer.firstName} ${customer.lastName} detayını görüntüle`}
            >
                <Eye className="h-4 w-4" />
                Detay
            </Button>
            <Button
                variant="ghost"
                size="icon"
                className="h-11 w-11 text-zinc-500 hover:text-amber-600 hover:bg-amber-50"
                onClick={() => onEdit(customer)}
                aria-label={`${customer.firstName} ${customer.lastName} bilgilerini düzenle`}
            >
                <Edit className="h-4 w-4" />
            </Button>
            <Button
                variant="ghost"
                size="icon"
                className="h-11 w-11 text-zinc-400 hover:text-red-600 hover:bg-red-50"
                onClick={() => onDelete(customer.id)}
                aria-label={`${customer.firstName} ${customer.lastName} kaydını sil`}
            >
                <Trash className="h-4 w-4" />
            </Button>
        </div>
    </div>
);
