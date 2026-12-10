import { formatDateTime, formatTime } from '@/utils/date';
import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { StatCard } from './components/StatCard';
import { SalesChart } from './components/SalesChart';
import { InventoryAlerts } from './components/InventoryAlerts';
import { RecentTransactions } from './components/RecentTransactions';
import { Banknote, ShoppingBag, Users, TrendingUp, Loader2, Download, AlertCircle, AlertTriangle, RefreshCw, ArrowRight } from 'lucide-react';
import { dashboardService, type DashboardSummary } from './services/dashboard.service';
import {
    COMPANY_FIELD_LABELS,
    settingsService,
    type CompanyInfo,
} from '@/features/settings/services/settings.service';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/shared/PageHeader';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { formatCurrency } from '@/utils/formatters';
import {
    formatLocalDate,
    getMonthToDateRange,
    getWeekToDateRange,
} from '@/utils/date';

export const DashboardPage = () => {
    const navigate = useNavigate();
    const { user } = useAuth();
    const userRole = user?.role?.toLowerCase();
    const canReadCompanyInfo = userRole === 'admin' || userRole === 'manager';
    const isAdmin = userRole === 'admin';

    const [summary, setSummary] = useState<DashboardSummary | null>(null);
    const [companyInfo, setCompanyInfo] = useState<CompanyInfo | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [lastUpdate, setLastUpdate] = useState<string>('');
    const [dateFilterType, setDateFilterType] = useState('this_week');
    const [customDates, setCustomDates] = useState({ startDate: '', endDate: '' });

    const dateRange = useMemo(() => {
        const now = new Date();
        if (dateFilterType === 'this_week') {
            return getWeekToDateRange(now);
        }
        if (dateFilterType === 'this_month') {
            return getMonthToDateRange(now);
        }
        if (dateFilterType === 'custom') {
            return {
                startDate: customDates.startDate,
                endDate: customDates.endDate,
            };
        }
        return { startDate: '', endDate: '' };
    }, [dateFilterType, customDates]);

    const fetchData = useCallback(async () => {
        try {
            const data = await dashboardService.getSummary(dateRange.startDate, dateRange.endDate);
            setSummary(data);
            setError(false);
            setLastUpdate(formatTime(new Date(), { hour: '2-digit', minute: '2-digit' }));
        } catch (err) {
            console.error('Dashboard summary error:', err);
            setError(true);
            toast.error('Dashboard özeti yüklenemedi');
        } finally {
            setLoading(false);
        }
    }, [dateRange.startDate, dateRange.endDate]);

    useEffect(() => {
        fetchData();
        const interval = setInterval(fetchData, 60000);
        return () => clearInterval(interval);
    }, [fetchData]);

    useEffect(() => {
        if (!canReadCompanyInfo) return;
        let active = true;
        settingsService
            .getCompanyInfo()
            .then((info) => {
                if (active) setCompanyInfo(info);
            })
            .catch(() => {
                // Dashboard açılışını engellemeden sessiz geç
            });
        return () => {
            active = false;
        };
    }, [canReadCompanyInfo]);

    const handleDownloadReport = () => {
        if (!summary) return;

        const csvRows = [
            ['Rapor Olusturulma Tarihi', formatDateTime(new Date())],
            ['Tarih Araligi', dateRange.startDate ? `${dateRange.startDate} - ${dateRange.endDate}` : 'Son 30 Gun'],
            [],
            ['Metrik', 'Deger'],
            ['Toplam Musteri', summary.totalCustomers || 0],
            ['Bekleyen Siparis', summary.pendingOrders || 0],
            ['Yeni Musteri', summary.filteredCustomers || 0],
            ['Satis Adedi', summary.totalOrders || 0],
            ['Satis Tutari (TL)', summary.totalRevenue || 0],
        ];

        const csvContent = '\uFEFF' + csvRows.map((row) => row.join(',')).join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `dashboard_rapor_${formatLocalDate()}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-[60vh] gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">Gösterge tablosu hazırlanıyor...</p>
            </div>
        );
    }

    const getTrendData = (value?: number, suffix: string = '') => {
        if (value === undefined) return { text: 'Hesaplanıyor...', type: 'neutral' as const };
        if (value > 0) return { text: `+${value}% ${suffix}`, type: 'up' as const };
        if (value < 0) return { text: `${value}% ${suffix}`, type: 'down' as const };
        return { text: `0% ${suffix}`, type: 'neutral' as const };
    };

    const salesTrend = getTrendData(summary?.trends?.salesAmount, 'düne göre');
    const countTrend = getTrendData(summary?.trends?.salesCount, 'düne göre');
    const customerTrend = getTrendData(summary?.trends?.newCustomers, 'geçen haftaya göre');
    const missingCompanyLabels =
        companyInfo && !companyInfo.isComplete
            ? companyInfo.missingFields.map((field) => COMPANY_FIELD_LABELS[field] ?? field)
            : [];

    return (
        <div className="space-y-6 min-w-0">
            <PageHeader
                title="Genel Bakış"
                subtitle={
                    lastUpdate
                        ? `Mağazanızın bugünkü performansı. Son güncellenme: ${lastUpdate}`
                        : 'Mağazanızın güncel satış ve stok performansı.'
                }
                actions={
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
                        {dateFilterType === 'custom' && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full sm:w-auto">
                                <Input
                                    type="date"
                                    aria-label="Başlangıç tarihi"
                                    value={customDates.startDate}
                                    onChange={(e) => setCustomDates((prev) => ({ ...prev, startDate: e.target.value }))}
                                    className="min-h-11 sm:min-h-10 text-sm"
                                />
                                <Input
                                    type="date"
                                    aria-label="Bitiş tarihi"
                                    value={customDates.endDate}
                                    onChange={(e) => setCustomDates((prev) => ({ ...prev, endDate: e.target.value }))}
                                    className="min-h-11 sm:min-h-10 text-sm"
                                />
                            </div>
                        )}
                        <div className="w-full sm:w-40">
                            <Select
                                aria-label="Tarih aralığı seçin"
                                value={dateFilterType}
                                onChange={(e) => setDateFilterType(e.target.value)}
                                className="min-h-11 sm:min-h-10"
                                options={[
                                    { value: 'this_week', label: 'Bu Hafta' },
                                    { value: 'this_month', label: 'Bu Ay' },
                                    { value: 'custom', label: 'Özel Tarih' },
                                ]}
                            />
                        </div>
                        <Button
                            variant="primary"
                            className="w-full sm:w-auto shadow-sm"
                            icon={<Download className="w-4 h-4" />}
                            onClick={handleDownloadReport}
                            disabled={!summary}
                        >
                            Rapor İndir
                        </Button>
                    </div>
                }
            />

            {companyInfo && !companyInfo.isComplete && (
                <div
                    role="alert"
                    className="rounded-2xl border border-red-200 bg-red-50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                    <div className="flex items-start gap-3">
                        <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                            <p className="text-sm font-semibold text-red-900">
                                Şirket künyesi eksik — mağaza şu anda sipariş kabul etmiyor
                            </p>
                            <p className="text-xs text-red-800 leading-relaxed">
                                Şirket künyesi tamamlanmadan mağaza sipariş kabul etmez.
                                {missingCompanyLabels.length > 0 && (
                                    <>
                                        {' '}Eksik alanlar:{' '}
                                        <span className="font-medium">
                                            {missingCompanyLabels.join(', ')}
                                        </span>
                                    </>
                                )}
                            </p>
                        </div>
                    </div>
                    {isAdmin && (
                        <Button
                            variant="secondary"
                            size="sm"
                            icon={<ArrowRight className="w-4 h-4" />}
                            onClick={() => navigate('/settings/general#sirket-kunyesi')}
                            className="w-full sm:w-auto shrink-0 min-h-11 sm:min-h-9"
                        >
                            Künyeyi Tamamla
                        </Button>
                    )}
                </div>
            )}

            {error && !summary && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                        <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                        <div>
                            <p className="text-sm font-semibold text-red-800">Özet verileri yüklenemedi</p>
                            <p className="text-xs text-red-700 mt-0.5">Bağlantınızı kontrol edip yeniden deneyebilirsiniz.</p>
                        </div>
                    </div>
                    <Button
                        variant="secondary"
                        size="sm"
                        icon={<RefreshCw className="w-4 h-4" />}
                        onClick={fetchData}
                        className="w-full sm:w-auto min-h-11 sm:min-h-9"
                    >
                        Tekrar Dene
                    </Button>
                </div>
            )}

            {/* Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                <StatCard
                    title={
                        dateFilterType === 'this_week'
                            ? 'Haftalık Satış (Brüt)'
                            : dateFilterType === 'this_month'
                                ? 'Aylık Satış (Brüt)'
                                : 'Toplam Satış (Brüt)'
                    }
                    value={summary ? formatCurrency(summary.totalRevenue) : formatCurrency(0)}
                    change={salesTrend.text}
                    icon={Banknote}
                    trend={salesTrend.type}
                    color="blue"
                />
                <StatCard
                    title="Satış Adedi"
                    value={String(summary?.totalOrders || 0)}
                    change={countTrend.text}
                    icon={TrendingUp}
                    trend={countTrend.type}
                    color="indigo"
                />
                <StatCard
                    title="Bekleyen Sipariş"
                    value={String(summary?.pendingOrders || 0)}
                    change={`${summary?.pendingOrders || 0} sipariş işlenmedi`}
                    icon={ShoppingBag}
                    trend="neutral"
                    color="orange"
                />
                <StatCard
                    title={
                        dateFilterType === 'this_week'
                            ? 'Yeni Müşteri (Haftalık)'
                            : dateFilterType === 'this_month'
                                ? 'Yeni Müşteri (Aylık)'
                                : 'Yeni Müşteri'
                    }
                    value={String(summary?.filteredCustomers || 0)}
                    change={dateFilterType === 'this_week' ? customerTrend.text : ''}
                    icon={Users}
                    trend={dateFilterType === 'this_week' ? customerTrend.type : 'neutral'}
                    color="emerald"
                />
            </div>

            {/* Main Content Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 min-w-0">
                <SalesChart dateRange={dateRange} />
                <InventoryAlerts />
            </div>

            <RecentTransactions />
        </div>
    );
};
