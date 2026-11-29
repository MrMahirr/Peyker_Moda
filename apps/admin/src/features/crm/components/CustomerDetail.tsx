import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/utils/formatters';
import {
    AlertCircle,
    ArrowLeft,
    Calendar,
    Loader2,
    RefreshCw,
    ShoppingBag,
    User,
    Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { customersService, type Customer } from '../api/customerService';
import { CustomerOverviewTab } from './CustomerOverviewTab';
import { SalesHistory } from './SalesHistory';

type DetailTab = 'overview' | 'orders';

const formatDate = (date: string) =>
    new Date(date).toLocaleDateString('tr-TR', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
    });

export const CustomerDetail = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [customer, setCustomer] = useState<Customer | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<DetailTab>('overview');

    useEffect(() => {
        if (!id) return;
        let cancelled = false;

        const fetchCustomer = async () => {
            try {
                const data = await customersService.getById(id);
                if (!cancelled) {
                    setCustomer(data);
                    setError(null);
                }
            } catch (err) {
                console.error('Customer fetch error:', err);
                if (!cancelled) {
                    setError('Müşteri bilgileri yüklenemedi.');
                    toast.error('Müşteri bilgileri yüklenemedi');
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        void fetchCustomer();
        return () => {
            cancelled = true;
        };
    }, [id]);

    const handleRetry = async () => {
        if (!id) return;
        setLoading(true);
        setError(null);
        try {
            const data = await customersService.getById(id);
            setCustomer(data);
        } catch (err) {
            console.error('Customer fetch error:', err);
            setError('Müşteri bilgileri yüklenemedi.');
            toast.error('Müşteri bilgileri yüklenemedi');
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">Müşteri bilgileri yükleniyor...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="space-y-6">
                <Button
                    variant="ghost"
                    onClick={() => navigate(-1)}
                    className="min-h-11"
                    icon={<ArrowLeft className="h-4 w-4" />}
                >
                    Geri
                </Button>
                <div className="rounded-2xl border border-red-200 bg-red-50/60 p-8 text-center">
                    <AlertCircle className="mx-auto h-8 w-8 text-red-500 mb-3" />
                    <p className="text-sm font-semibold text-red-700">{error}</p>
                    <Button
                        variant="secondary"
                        className="mt-4"
                        icon={<RefreshCw className="h-4 w-4" />}
                        onClick={() => void handleRetry()}
                    >
                        Tekrar Dene
                    </Button>
                </div>
            </div>
        );
    }

    if (!customer) {
        return (
            <div className="space-y-4">
                <Button
                    variant="ghost"
                    onClick={() => navigate(-1)}
                    className="min-h-11"
                    icon={<ArrowLeft className="h-4 w-4" />}
                >
                    Geri
                </Button>
                <div className="rounded-2xl border border-zinc-200/80 bg-white p-10 text-center">
                    <p className="text-base font-semibold text-zinc-800">Müşteri bulunamadı</p>
                    <p className="text-sm text-zinc-500 mt-1">
                        Aradığınız müşteri kaydı silinmiş veya mevcut değil.
                    </p>
                </div>
            </div>
        );
    }

    const formattedCreatedAt = formatDate(customer.createdAt);
    const tabs: { key: DetailTab; label: string; icon: typeof User }[] = [
        { key: 'overview', label: 'Genel Bilgiler', icon: User },
        { key: 'orders', label: `Satış Geçmişi (${customer.orderCount || 0})`, icon: ShoppingBag },
    ];

    return (
        <div className="space-y-6">
            <div className="flex items-center gap-3 min-w-0">
                <Button
                    variant="secondary"
                    size="icon"
                    className="h-11 w-11 shrink-0"
                    onClick={() => navigate(-1)}
                    aria-label="Müşteri listesine dön"
                >
                    <ArrowLeft className="h-4 w-4" />
                </Button>
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 truncate">
                            {customer.firstName} {customer.lastName}
                        </h1>
                        {customer.group?.name ? (
                            <Badge variant="success" dot>
                                {customer.group.name}
                            </Badge>
                        ) : (
                            <Badge variant="neutral">Standart</Badge>
                        )}
                    </div>
                    <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
                        Müşteri profili, iletişim bilgileri ve sipariş özeti
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                <div className="rounded-xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-sm">
                    <div className="flex items-center gap-2 text-xs font-medium text-zinc-500">
                        <Wallet className="h-4 w-4 text-zinc-400 shrink-0" />
                        <span>Toplam Harcama</span>
                    </div>
                    <p className="mt-2 text-xl sm:text-2xl font-bold font-mono text-indigo-600 truncate">
                        {formatCurrency(customer.totalSpent || 0)}
                    </p>
                </div>

                <div className="rounded-xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-sm">
                    <div className="flex items-center gap-2 text-xs font-medium text-zinc-500">
                        <ShoppingBag className="h-4 w-4 text-zinc-400 shrink-0" />
                        <span>Sipariş Sayısı</span>
                    </div>
                    <p className="mt-2 text-xl sm:text-2xl font-bold text-zinc-900">
                        {customer.orderCount || 0}
                    </p>
                </div>

                <div className="rounded-xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-sm">
                    <div className="flex items-center gap-2 text-xs font-medium text-zinc-500">
                        <Calendar className="h-4 w-4 text-zinc-400 shrink-0" />
                        <span>Kayıt Tarihi</span>
                    </div>
                    <p className="mt-2 text-base sm:text-lg font-bold text-zinc-900">
                        {formattedCreatedAt}
                    </p>
                </div>
            </div>

            <div
                role="tablist"
                aria-label="Müşteri detay sekmeleri"
                className="flex items-center gap-1 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-xl border border-zinc-200/80 bg-zinc-100/70 p-1"
            >
                {tabs.map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.key;
                    return (
                        <button
                            key={tab.key}
                            role="tab"
                            type="button"
                            aria-selected={isActive}
                            onClick={() => setActiveTab(tab.key)}
                            className={cn(
                                'snap-start min-h-11 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 motion-safe:transition-colors motion-safe:duration-150',
                                isActive
                                    ? 'bg-white text-zinc-900 shadow-sm border border-zinc-200/70'
                                    : 'text-zinc-500 hover:text-zinc-800 hover:bg-zinc-50 border border-transparent',
                            )}
                        >
                            <Icon className="h-4 w-4 shrink-0" />
                            <span>{tab.label}</span>
                        </button>
                    );
                })}
            </div>

            {activeTab === 'overview' ? (
                <CustomerOverviewTab
                    customer={customer}
                    formattedCreatedAt={formattedCreatedAt}
                />
            ) : (
                <Card padding={false} className="p-4 sm:p-6">
                    <SalesHistory customerId={customer.id} />
                </Card>
            )}
        </div>
    );
};
