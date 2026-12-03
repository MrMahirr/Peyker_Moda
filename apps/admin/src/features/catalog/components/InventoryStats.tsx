import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  PackageX,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import {
  dashboardService,
  type LowStockProduct,
} from '../../dashboard/services/dashboard.service';

interface InventoryStatsState {
  low: number;
  out: number;
  value: number;
  salesTrend: number | null;
}

export const InventoryStats = () => {
  const [stats, setStats] = useState<InventoryStatsState>({
    low: 0,
    out: 0,
    value: 0,
    salesTrend: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    const fetchStats = async () => {
      try {
        // Sadece kritik stok ve tükenenleri almak için yüksek limit kullanıyoruz
        const items = await dashboardService.getLowStock(5, 50);
        const outOfStock = items.filter((v: LowStockProduct) => v.stock <= 0).length;
        const lowStock = items.filter((v: LowStockProduct) => v.stock > 0).length;

        // Stok değeri için dashboard summary kullanılabilir
        const summary = await dashboardService.getSummary();

        if (!active) return;
        setStats({
          low: lowStock,
          out: outOfStock,
          value: summary.monthSales?.amount || 0,
          salesTrend:
            typeof summary.trends?.salesAmount === 'number'
              ? summary.trends.salesAmount
              : null,
        });
        setError(null);
      } catch (err) {
        if (!active) return;
        console.error('Failed to fetch inventory stats', err);
        setError('Envanter istatistikleri yüklenemedi.');
        toast.error('Envanter istatistikleri yüklenemedi');
      } finally {
        if (active) setLoading(false);
      }
    };

    void fetchStats();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    setReloadKey((prev) => prev + 1);
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className={
              item === 1
                ? 'sm:col-span-2 lg:col-span-1 bg-surface rounded-xl border border-zinc-200/80 p-5 shadow-sm space-y-3 animate-pulse'
                : 'bg-surface rounded-xl border border-zinc-200/80 p-5 shadow-sm space-y-3 animate-pulse'
            }
          >
            <div className="h-3.5 w-28 bg-zinc-200 rounded" />
            <div className="h-8 w-36 bg-zinc-100 rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="bg-surface rounded-xl border border-red-200/80 p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 text-sm font-medium text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={<RefreshCw className="w-4 h-4" />}
          onClick={handleRetry}
          className="w-full sm:w-auto min-h-11 sm:min-h-9"
        >
          Tekrar Dene
        </Button>
      </div>
    );
  }

  const hasTrend = stats.salesTrend !== null && stats.salesTrend !== 0;
  const isPositiveTrend = (stats.salesTrend ?? 0) > 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <div className="sm:col-span-2 lg:col-span-1 bg-surface rounded-xl border border-zinc-200/80 p-5 flex flex-col gap-2 shadow-sm">
        <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
          Aylık Ciro Değeri
        </p>
        <div className="flex flex-wrap items-baseline gap-2">
          <p className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 tabular-nums">
            {formatCurrency(Number(stats.value))}
          </p>
          {hasTrend && (
            <span
              className={
                isPositiveTrend
                  ? 'text-emerald-600 font-medium text-xs inline-flex items-center gap-0.5 tabular-nums'
                  : 'text-red-600 font-medium text-xs inline-flex items-center gap-0.5 tabular-nums'
              }
            >
              {isPositiveTrend ? (
                <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {isPositiveTrend ? `+${stats.salesTrend}%` : `${stats.salesTrend}%`}
            </span>
          )}
        </div>
      </div>

      <div className="bg-surface rounded-xl border border-zinc-200/80 p-5 flex flex-col gap-2 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
            Kritik Stok
          </p>
          {stats.low > 0 && <Badge variant="warning">İşlem Gerekli</Badge>}
        </div>
        <div className="flex items-baseline gap-2">
          <p className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 tabular-nums">
            {stats.low}
          </p>
          <AlertTriangle className="w-5 h-5 text-amber-500" aria-hidden="true" />
        </div>
      </div>

      <div className="bg-surface rounded-xl border border-zinc-200/80 p-5 flex flex-col gap-2 shadow-sm">
        <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Tükenenler</p>
        <div className="flex items-baseline gap-2">
          <p className="text-2xl sm:text-3xl font-bold tracking-tight text-red-600 tabular-nums">
            {stats.out}
          </p>
          <PackageX className="w-5 h-5 text-red-500" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
};
