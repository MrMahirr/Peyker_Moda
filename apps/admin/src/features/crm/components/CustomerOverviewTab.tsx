import { formatDateTime as formatBusinessDateTime } from '@/utils/date';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Mail, MapPin, Phone, ShieldCheck, StickyNote, User } from 'lucide-react';
import type { Customer } from '../api/customerService';

interface CustomerOverviewTabProps {
    customer: Customer;
    formattedCreatedAt: string;
}

const formatDateTime = (date?: string | null): string | null => {
    if (!date) return null;
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return null;
    return formatBusinessDateTime(parsed, {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
};

const formatConsentChannel = (channel?: string | null): string | null => {
    if (channel === 'register') return 'Kayıt';
    if (channel === 'profile') return 'Profil';
    return channel || null;
};

export const CustomerOverviewTab = ({
    customer,
    formattedCreatedAt,
}: CustomerOverviewTabProps) => {
    const formattedMarketingDate = formatDateTime(customer.marketingConsentAt);
    const formattedKvkkDate = formatDateTime(customer.kvkkAcknowledgedAt);
    const consentChannelLabel = formatConsentChannel(customer.marketingConsentChannel);

    return (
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

                <div className="space-y-2.5 pt-4 border-t border-zinc-100">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                        <ShieldCheck className="h-4 w-4 text-zinc-400 shrink-0" />
                        <span>İletişim İzinleri</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="text-zinc-600">Ticari Elektronik İleti</span>
                        {customer.marketingConsent ? (
                            <Badge variant="success" dot>
                                İzinli
                            </Badge>
                        ) : (
                            <Badge variant="neutral">İzinsiz</Badge>
                        )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                        <span>İzin Tarihi</span>
                        <span className="font-medium text-zinc-700 text-right">
                            {formattedMarketingDate ?? 'Kayıt yok'}
                        </span>
                    </div>
                    {consentChannelLabel && (
                        <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                            <span>Kaynak</span>
                            <span className="font-medium text-zinc-700">
                                {consentChannelLabel}
                            </span>
                        </div>
                    )}
                    {formattedKvkkDate && (
                        <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                            <span>KVKK Aydınlatma</span>
                            <span className="font-medium text-zinc-700 text-right">
                                {formattedKvkkDate}
                            </span>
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
};
