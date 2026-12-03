import { useState, useEffect } from 'react';
import { AlertCircle, AlertTriangle, ArrowRight, CheckCircle2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { dashboardService, type LowStockProduct } from '../services/dashboard.service';
import { useNavigate } from 'react-router-dom';

export const InventoryAlerts = () => {
    const [alerts, setAlerts] = useState<LowStockProduct[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const navigate = useNavigate();

    useEffect(() => {
        let isMounted = true;

        const fetchAlerts = async () => {
            try {
                const data = await dashboardService.getLowStock(5, 5); // Treshold 5, limit 5
                if (isMounted) {
                    setAlerts(data);
                    setError(false);
                }
            } catch (err) {
                console.error('Failed to fetch inventory alerts', err);
                if (isMounted) {
                    setError(true);
                    toast.error('Stok uyarıları yüklenemedi');
                }
            } finally {
                if (isMounted) {
                    setLoading(false);
                }
            }
        };

        fetchAlerts();
        return () => {
            isMounted = false;
        };
    }, []);

    return (
        <div className="min-w-0 bg-surface rounded-2xl border border-zinc-200/80 shadow-sm flex flex-col">
            <div className="p-4 sm:p-5 pb-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-zinc-900">Stok Uyarıları</h3>
                    <p className="text-xs text-zinc-500 mt-0.5">Kritik seviyedeki ürünler</p>
                </div>
                {loading && <Loader2 className="w-4 h-4 animate-spin text-zinc-400 shrink-0" />}
            </div>

            <div className="px-4 sm:px-5 space-y-2.5 flex-1 overflow-y-auto">
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-10 gap-2 text-zinc-500">
                        <Loader2 className="w-5 h-5 animate-spin text-zinc-400" />
                        <span className="text-xs font-medium">Kontrol ediliyor...</span>
                    </div>
                ) : error ? (
                    <div className="flex flex-col items-center justify-center py-10 text-center gap-2">
                        <AlertCircle className="w-6 h-6 text-red-500" />
                        <p className="text-sm font-medium text-zinc-600">Stok uyarıları yüklenemedi.</p>
                    </div>
                ) : alerts.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 text-center gap-2">
                        <CheckCircle2 className="w-7 h-7 text-emerald-500" />
                        <p className="text-sm font-medium text-zinc-600">Tüm stoklar yeterli seviyede.</p>
                    </div>
                ) : (
                    alerts.map((item) => {
                        const isOut = item.stock <= 0;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => navigate(`/catalog/${item.productId}`)}
                                className="w-full min-h-11 text-left flex items-center gap-3 p-3 rounded-xl bg-zinc-50/80 hover:bg-zinc-100/80 motion-safe:transition-colors motion-safe:duration-150 focus-visible:outline-2 focus-visible:outline-zinc-900/40"
                            >
                                <div
                                    className={cn(
                                        'w-9 h-9 rounded-lg flex items-center justify-center shrink-0',
                                        isOut ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600',
                                    )}
                                >
                                    <AlertTriangle className="w-4 h-4" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium text-zinc-800 truncate">
                                        {item.productName} {item.size ? `(${item.size})` : ''}
                                    </p>
                                    <p
                                        className={cn(
                                            'text-xs font-semibold mt-0.5',
                                            isOut ? 'text-red-600' : 'text-amber-600',
                                        )}
                                    >
                                        {isOut ? 'Tükendi' : `${item.stock} adet kaldı`}
                                    </p>
                                </div>
                            </button>
                        );
                    })
                )}
            </div>

            <div className="p-4 pt-3 mt-1 border-t border-zinc-100">
                <button
                    type="button"
                    onClick={() => navigate('/inventory')}
                    className="w-full min-h-11 flex items-center justify-center gap-2 text-xs font-semibold text-primary hover:text-primary-dark motion-safe:transition-colors py-2 px-3 rounded-lg hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-zinc-900/40"
                >
                    Tüm Envanteri Gör
                    <ArrowRight className="w-3.5 h-3.5" />
                </button>
            </div>
        </div>
    );
};
