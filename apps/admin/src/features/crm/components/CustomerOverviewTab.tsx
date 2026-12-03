import { Card } from '@/components/ui/Card';
import { Mail, MapPin, Phone, StickyNote, User } from 'lucide-react';
import type { Customer } from '../api/customerService';

interface CustomerOverviewTabProps {
    customer: Customer;
    formattedCreatedAt: string;
}

export const CustomerOverviewTab = ({
    customer,
    formattedCreatedAt,
}: CustomerOverviewTabProps) => (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        <Card padding={false} className="p-4 sm:p-6 space-y-5">
            <div className="flex items-center gap-4">
                <div className="h-14 w-14 bg-zinc-100 rounded-full flex items-center justify-center text-zinc-400 shrink-0">
                    <User className="h-7 w-7" />
                </div>
                <div className="min-w-0">
                    <h2 className="text-base font-bold text-zinc-900 truncate">
                        {customer.firstName} {customer.lastName}
                    </h2>
                    <p className="text-xs text-zinc-500 mt-0.5">Üyelik: {formattedCreatedAt}</p>
                </div>
            </div>

            <div className="space-y-3 pt-4 border-t border-zinc-100">
                <div className="flex items-start gap-2.5 text-sm text-zinc-700">
                    <Phone className="h-4 w-4 text-zinc-400 shrink-0 mt-0.5" />
                    <span className="break-words">{customer.phone}</span>
                </div>
                {customer.email && (
                    <div className="flex items-start gap-2.5 text-sm text-zinc-700 min-w-0">
                        <Mail className="h-4 w-4 text-zinc-400 shrink-0 mt-0.5" />
                        <span className="break-all">{customer.email}</span>
                    </div>
                )}
                {customer.address && (
                    <div className="flex items-start gap-2.5 text-sm text-zinc-700">
                        <MapPin className="h-4 w-4 text-zinc-400 shrink-0 mt-0.5" />
                        <span className="break-words">{customer.address}</span>
                    </div>
                )}
            </div>
        </Card>

        <Card padding={false} className="p-4 sm:p-6 lg:col-span-2 space-y-4">
            <div className="flex items-center gap-2">
                <StickyNote className="h-4 w-4 text-zinc-400" />
                <h3 className="text-base font-semibold text-zinc-900">Müşteri Notları</h3>
            </div>

            {customer.notes ? (
                <div className="rounded-xl border border-amber-200/70 bg-amber-50 p-4">
                    <p className="text-sm text-amber-800 whitespace-pre-wrap break-words leading-relaxed">
                        {customer.notes}
                    </p>
                </div>
            ) : (
                <div className="rounded-xl border border-zinc-200/80 bg-zinc-50 p-6 text-center text-sm text-zinc-500">
                    Bu müşteri için kayıtlı not bulunmuyor.
                </div>
            )}
        </Card>
    </div>
);
