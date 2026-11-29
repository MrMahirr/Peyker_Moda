import { useState, useEffect, useCallback } from 'react';
import { TransactionList } from './cash-flow/TransactionList';
import { InvoiceList } from './invoices/InvoiceList';
import { ZReport } from './reports/ZReport';
import { VatReport } from './reports/VatReport';
import { PeriodClosing } from './reports/PeriodClosing';
import {
    Wallet,
    PieChart,
    FileText,
    TrendingUp,
    TrendingDown,
    Loader2,
    CreditCard,
    AlertCircle,
    RefreshCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import { transactionsService } from './services/transactions.service';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import { cn } from '@/lib/utils';

type AccountingTab = 'transactions' | 'invoices' | 'reports';
type ReportSubTab = 'z-report' | 'vat' | 'period';

const MAIN_TABS: { id: AccountingTab; label: string; icon: typeof Wallet }[] = [
    { id: 'transactions', label: 'Kasa Hareketleri', icon: Wallet },
    { id: 'invoices', label: 'Faturalar', icon: FileText },
    { id: 'reports', label: 'Raporlar', icon: PieChart },
];

const REPORT_TABS: { id: ReportSubTab; label: string }[] = [
    { id: 'z-report', label: 'Satış Raporları (Z-Raporu)' },
    { id: 'vat', label: 'KDV Raporu' },
    { id: 'period', label: 'Dönem Sonu Kapanış' },
];

export const AccountingPage = () => {
    const [activeTab, setActiveTab] = useState<AccountingTab>('transactions');
    const [cashBalance, setCashBalance] = useState(0);
    const [bankBalance, setBankBalance] = useState(0);
    const [monthlyIncome, setMonthlyIncome] = useState(0);
    const [monthlyExpense, setMonthlyExpense] = useState(0);
    const [isLoading, setIsLoading] = useState(true);
    const [hasError, setHasError] = useState(false);

    const loadDashboardStats = useCallback(async () => {
        try {
            // Nakit ve Banka bakiyeleri (Gerçek işlem verilerinden)
            const balances = await transactionsService.getCashBankBalances();
            setCashBalance(balances.cashBalance || 0);
            setBankBalance(balances.bankBalance || 0);

            // 2. Aylık gelir / gider hesaplaması
            const now = new Date();
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
            const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString();

            const summary = await transactionsService.getSummary(startOfMonth, endOfMonth);
            setMonthlyIncome(summary.income?.total || 0);
            setMonthlyExpense(summary.expense?.total || 0);
            setHasError(false);
        } catch (error) {
            console.error('Ön muhasebe verileri çekilirken hata oluştu:', error);
            setHasError(true);
            toast.error('Ön muhasebe verileri yüklenirken bir hata oluştu');
        } finally {
            setIsLoading(false);
        }
    }, []);

    const handleRetry = () => {
        setIsLoading(true);
        setHasError(false);
        void loadDashboardStats();
    };

    useEffect(() => {
        void loadDashboardStats();
    }, [loadDashboardStats]);

    return (
        <div className="space-y-6 min-w-0">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <PageHeader
                    title="Ön Muhasebe"
                    subtitle="Gelir/gider takibi, faturalar ve finansal raporlar."
                />

                {/* Responsive yatay kaydırılabilir sekme şeridi */}
                <div className="w-full lg:w-auto max-w-full overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <div
                        role="tablist"
                        aria-label="Ön muhasebe sekmeleri"
                        className="inline-flex min-w-max bg-zinc-100/80 p-1 rounded-xl border border-zinc-200/70 gap-1"
                    >
                        {MAIN_TABS.map((tab) => {
                            const Icon = tab.icon;
                            const isActive = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={isActive}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={cn(
                                        'inline-flex items-center justify-center gap-2 min-h-11 sm:min-h-10 px-3.5 sm:px-4 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 snap-start',
                                        'motion-safe:transition-all motion-safe:duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                                        isActive
                                            ? 'bg-white text-zinc-900 shadow-sm border border-zinc-200/70'
                                            : 'text-zinc-600 hover:text-zinc-900 hover:bg-white/60 border border-transparent',
                                    )}
                                >
                                    <Icon className="w-4 h-4 shrink-0" />
                                    <span>{tab.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>

            {hasError && (
                <div
                    role="alert"
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                    <div className="flex items-center gap-2.5 min-w-0">
                        <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                        <span className="font-medium">
                            Özet finansal veriler yüklenemedi. Lütfen tekrar deneyin.
                        </span>
                    </div>
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleRetry}
                        icon={<RefreshCcw className="h-3.5 w-3.5" />}
                        className="w-full sm:w-auto shrink-0"
                    >
                        Tekrar Dene
                    </Button>
                </div>
            )}

            {/* Summary KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
                {/* Nakit Kasa Bakiyesi */}
                <div className="bg-gradient-to-br from-emerald-900 to-emerald-800 rounded-2xl p-5 sm:p-6 text-white shadow-sm relative overflow-hidden group">
                    <div
                        aria-hidden="true"
                        className="pointer-events-none hidden sm:block absolute top-0 right-0 -mt-6 -mr-6 w-28 h-28 bg-white/5 rounded-full blur-2xl group-hover:bg-white/10 motion-safe:transition-colors motion-safe:duration-200"
                    />
                    <div className="relative z-10 flex justify-between items-start gap-3">
                        <div className="min-w-0">
                            <p className="text-emerald-100/80 text-xs font-bold uppercase tracking-widest">
                                Nakit Kasa
                            </p>
                            <h3 className="text-xl sm:text-2xl font-black mt-2 tracking-tight tabular-nums break-words">
                                {isLoading ? (
                                    <Loader2 className="h-6 w-6 animate-spin mt-1 text-emerald-200/80" />
                                ) : (
                                    formatCurrency(cashBalance)
                                )}
                            </h3>
                        </div>
                        <div className="p-2.5 bg-emerald-800/80 rounded-xl border border-emerald-700/50 shrink-0">
                            <Wallet className="h-5 w-5 text-emerald-100" />
                        </div>
                    </div>
                </div>

                {/* Banka Bakiyesi */}
                <div className="bg-gradient-to-br from-indigo-900 to-indigo-800 rounded-2xl p-5 sm:p-6 text-white shadow-sm relative overflow-hidden group">
                    <div
                        aria-hidden="true"
                        className="pointer-events-none hidden sm:block absolute top-0 right-0 -mt-6 -mr-6 w-28 h-28 bg-white/5 rounded-full blur-2xl group-hover:bg-white/10 motion-safe:transition-colors motion-safe:duration-200"
                    />
                    <div className="relative z-10 flex justify-between items-start gap-3">
                        <div className="min-w-0">
                            <p className="text-indigo-100/80 text-xs font-bold uppercase tracking-widest">
                                Banka Bakiyesi
                            </p>
                            <h3 className="text-xl sm:text-2xl font-black mt-2 tracking-tight tabular-nums break-words">
                                {isLoading ? (
                                    <Loader2 className="h-6 w-6 animate-spin mt-1 text-indigo-200/80" />
                                ) : (
                                    formatCurrency(bankBalance)
                                )}
                            </h3>
                        </div>
                        <div className="p-2.5 bg-indigo-800/80 rounded-xl border border-indigo-700/50 shrink-0">
                            <CreditCard className="h-5 w-5 text-indigo-100" />
                        </div>
                    </div>
                </div>

                {/* Bu Ay Giren */}
                <div className="bg-surface rounded-2xl p-5 sm:p-6 border border-zinc-200/80 shadow-sm">
                    <div className="flex justify-between items-start gap-3">
                        <div className="min-w-0">
                            <p className="text-zinc-500 text-xs font-bold uppercase tracking-widest">
                                Bu Ay Giren
                            </p>
                            <h3 className="text-xl sm:text-2xl font-black mt-2 text-emerald-600 tracking-tight tabular-nums break-words">
                                {isLoading ? (
                                    <Loader2 className="h-6 w-6 animate-spin mt-1 text-emerald-500/60" />
                                ) : (
                                    `+${formatCurrency(monthlyIncome)}`
                                )}
                            </h3>
                        </div>
                        <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-200/60 shrink-0">
                            <TrendingUp className="h-5 w-5 text-emerald-600" />
                        </div>
                    </div>
                </div>

                {/* Bu Ay Çıkan */}
                <div className="bg-surface rounded-2xl p-5 sm:p-6 border border-zinc-200/80 shadow-sm">
                    <div className="flex justify-between items-start gap-3">
                        <div className="min-w-0">
                            <p className="text-zinc-500 text-xs font-bold uppercase tracking-widest">
                                Bu Ay Çıkan
                            </p>
                            <h3 className="text-xl sm:text-2xl font-black mt-2 text-red-600 tracking-tight tabular-nums break-words">
                                {isLoading ? (
                                    <Loader2 className="h-6 w-6 animate-spin mt-1 text-red-500/60" />
                                ) : (
                                    `-${formatCurrency(monthlyExpense)}`
                                )}
                            </h3>
                        </div>
                        <div className="p-2.5 bg-red-50 rounded-xl border border-red-200/60 shrink-0">
                            <TrendingDown className="h-5 w-5 text-red-600" />
                        </div>
                    </div>
                </div>
            </div>

            {/* Content Area */}
            <div className="bg-surface rounded-2xl border border-zinc-200/80 shadow-sm min-h-[360px] overflow-hidden flex flex-col">
                {activeTab === 'transactions' && <TransactionList />}
                {activeTab === 'invoices' && <InvoiceList />}
                {activeTab === 'reports' && <ReportsContainer />}
            </div>
        </div>
    );
};

const ReportsContainer = () => {
    const [activeReport, setActiveReport] = useState<ReportSubTab>('z-report');

    return (
        <div className="flex flex-col w-full h-full min-w-0">
            <div className="border-b border-zinc-200/80 bg-zinc-50/70 px-3 py-2 sm:px-4 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <div
                    role="tablist"
                    aria-label="Finansal rapor türleri"
                    className="inline-flex min-w-max gap-1.5"
                >
                    {REPORT_TABS.map((tab) => {
                        const isActive = activeReport === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                role="tab"
                                aria-selected={isActive}
                                onClick={() => setActiveReport(tab.id)}
                                className={cn(
                                    'min-h-11 sm:min-h-10 px-3.5 sm:px-4 text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 snap-start',
                                    'motion-safe:transition-all motion-safe:duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                                    isActive
                                        ? 'bg-white text-zinc-900 shadow-sm border border-zinc-200/80'
                                        : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 border border-transparent',
                                )}
                            >
                                {tab.label}
                            </button>
                        );
                    })}
                </div>
            </div>
            <div className="flex-1 min-w-0">
                {activeReport === 'z-report' && <ZReport />}
                {activeReport === 'vat' && <VatReport />}
                {activeReport === 'period' && <PeriodClosing />}
            </div>
        </div>
    );
};
