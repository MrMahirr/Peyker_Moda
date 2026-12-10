import { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Select';
import { ChevronLeft, Loader2, Truck, AlertCircle, RefreshCcw, XCircle } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getApiErrorMessage } from '@/utils/apiError';
import { ordersService, type Order } from '../services/orders.service';
import { shippingService } from '../../shipping/services/shipping.service';
import type { Carrier } from '../../shipping/types';
import { toast } from 'sonner';
import {
    getAllowedNextStatuses,
    getOrderStatusSelectOptions,
    isOnlinePaymentSatisfiedForFulfillment,
    formatOrderDate,
} from './orderConstants';
import { OrderStatusBadge } from './OrderStatusBadge';
import { OrderItemsCard } from './OrderItemsCard';
import { OrderSidebarCards } from './OrderSidebarCards';
import { ShipOrderModal } from './ShipOrderModal';
import { PaymentAttemptsCard } from './PaymentAttemptsCard';
import { CancelOrderModal, type CancelOrderModalMode } from './CancelOrderModal';

export const OrderDetail = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { user } = useAuth();
    const userRole = user?.role?.toLowerCase() || '';
    const isAdmin = userRole === 'admin';
    const canCancelOrder = userRole === 'admin' || userRole === 'manager';

    const [order, setOrder] = useState<Order | null>(null);
    const [carriers, setCarriers] = useState<Carrier[]>([]);
    const [loading, setLoading] = useState(Boolean(id));
    const [hasError, setHasError] = useState(false);
    const [updating, setUpdating] = useState(false);
    const [isShipModalOpen, setIsShipModalOpen] = useState(false);
    const [cancelModalMode, setCancelModalMode] = useState<CancelOrderModalMode | null>(null);

    const manualRefundProvider = order?.paymentAttempts?.find(
        (attempt) => attempt.status === 'REFUND_REQUIRED',
    )?.provider;
    const successfulPaymentProvider = order?.paymentAttempts?.find(
        (attempt) => attempt.status === 'SUCCEEDED',
    )?.provider;
    const pendingRefundProvider = order?.paymentAttempts?.find(
        (attempt) => attempt.status === 'REFUND_IN_PROGRESS',
    )?.provider;
    const cancellationProvider = cancelModalMode === 'providerRefundConfirmed'
        ? manualRefundProvider ?? null
        : successfulPaymentProvider ?? manualRefundProvider ?? pendingRefundProvider ?? null;

    const loadData = useCallback(async (orderId: string): Promise<Order | null> => {
        try {
            const [orderData, carriersData] = await Promise.all([
                ordersService.getById(orderId),
                shippingService.getCarriers().catch(() => [] as Carrier[]),
            ]);
            setOrder(orderData);
            setCarriers(carriersData);
            setHasError(false);
            return orderData;
        } catch (err) {
            console.error('Fetch error:', err);
            setHasError(true);
            toast.error('Sipariş bilgileri yüklenemedi');
            return null;
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (!id) return;
        void loadData(id);
    }, [id, loadData]);

    const handleRetry = () => {
        if (!id) return;
        setLoading(true);
        setHasError(false);
        void loadData(id);
    };

    const handleStatusChange = async (newStatus: string) => {
        if (!id || !order || newStatus === order.status) return;
        setUpdating(true);
        try {
            const updated = await ordersService.updateStatus(id, newStatus);
            setOrder((prev) => (prev ? { ...prev, ...updated } : updated));
            toast.success('Sipariş durumu güncellendi');
        } catch (err: unknown) {
            const message = getApiErrorMessage(err, 'Durum güncellenirken bir hata oluştu');
            console.error('Status update error:', err);
            toast.error(message);
        } finally {
            setUpdating(false);
        }
    };

    const handleShipOrder = async (payload: {
        cargoProvider: string;
        cargoTrackingCode: string;
    }): Promise<boolean> => {
        if (!order) return false;
        setUpdating(true);
        try {
            const updated = await ordersService.shipOrder(order.id, payload);
            setOrder((prev) => (prev ? { ...prev, ...updated } : updated));
            toast.success('Sipariş kargoya verildi ve müşteriye bildirildi.');
            return true;
        } catch (err: unknown) {
            const message = getApiErrorMessage(err, 'Kargo işlemi başarısız oldu.');
            toast.error(message);
            console.error(err);
            return false;
        } finally {
            setUpdating(false);
        }
    };

    const handleCancelOrder = async (payload: {
        reason?: string;
        providerRefundConfirmed?: boolean;
    }): Promise<boolean> => {
        if (!order) return false;
        setUpdating(true);
        try {
            await ordersService.cancel(order.id, payload);
            toast.success('Sipariş iptal edildi.');
            await loadData(order.id);
            return true;
        } catch (err: unknown) {
            const message = getApiErrorMessage(err, 'Sipariş iptal edilemedi.');
            toast.error(message);
            console.error('Cancel order error:', err);
            // Ödeme denemesi REFUND_REQUIRED durumuna geçmiş olabilir; siparişi tazele
            const refreshed = await loadData(order.id);
            const becameRefundRequired = Boolean(
                !payload.providerRefundConfirmed &&
                    refreshed?.paymentAttempts?.some(
                        (attempt) => attempt.status === 'REFUND_REQUIRED',
                    ),
            );
            return becameRefundRequired;
        } finally {
            setUpdating(false);
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">Sipariş detayı yükleniyor...</p>
            </div>
        );
    }

    if (hasError && !order) {
        return (
            <div className="max-w-lg mx-auto text-center py-12 px-4 space-y-4">
                <div className="inline-flex p-3 rounded-full bg-red-50 text-red-600">
                    <AlertCircle className="w-6 h-6" />
                </div>
                <div>
                    <h3 className="text-lg font-semibold text-zinc-900">
                        Sipariş Bilgileri Yüklenemedi
                    </h3>
                    <p className="text-sm text-zinc-500 mt-1">
                        Veriler alınırken bir sorun oluştu. Lütfen tekrar deneyin.
                    </p>
                </div>
                <div className="flex flex-col sm:flex-row justify-center gap-2.5">
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={() => navigate('/sales/orders')}
                    >
                        Siparişlere Dön
                    </Button>
                    <Button
                        type="button"
                        variant="primary"
                        onClick={handleRetry}
                        icon={<RefreshCcw className="w-4 h-4" />}
                    >
                        Tekrar Dene
                    </Button>
                </div>
            </div>
        );
    }

    if (!order) {
        return (
            <div className="max-w-lg mx-auto text-center py-12 px-4 space-y-3">
                <p className="text-base font-semibold text-red-600">Sipariş bulunamadı</p>
                <Button
                    type="button"
                    variant="secondary"
                    onClick={() => navigate('/sales/orders')}
                >
                    Siparişlere Dön
                </Button>
            </div>
        );
    }

    const allowedNextStatuses = getAllowedNextStatuses(order);
    const statusOptions = getOrderStatusSelectOptions(order);
    const isStatusDisabled = updating || allowedNextStatuses.length === 0;
    const hasRefundRequired = Boolean(
        order.paymentAttempts?.some((attempt) => attempt.status === 'REFUND_REQUIRED'),
    );
    const canShip =
        (order.status === 'PROCESSING' || order.status === 'CONFIRMED') &&
        order.source !== 'POS' &&
        isOnlinePaymentSatisfiedForFulfillment(order);
    const canStandardCancel =
        canCancelOrder &&
        (order.status === 'PENDING' ||
            order.status === 'CONFIRMED' ||
            order.status === 'PROCESSING') &&
        !hasRefundRequired;

    return (
        <div className="space-y-6 min-w-0">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="min-h-11 min-w-11 shrink-0"
                        onClick={() => navigate('/sales/orders')}
                        aria-label="Siparişlere dön"
                    >
                        <ChevronLeft className="h-5 w-5" />
                    </Button>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight break-all">
                                Sipariş #{order.orderNumber}
                            </h1>
                            <OrderStatusBadge status={order.status} />
                        </div>
                        <div className="text-xs sm:text-sm text-zinc-500 flex flex-wrap items-center gap-2 mt-1">
                            <span>{formatOrderDate(order.createdAt)}</span>
                            <span className="text-zinc-300" aria-hidden="true">•</span>
                            <Badge variant={order.source === 'ONLINE' ? 'info' : 'neutral'}>
                                {order.source === 'POS'
                                    ? 'Mağaza Satışı (POS)'
                                    : order.source === 'ONLINE'
                                      ? 'Web Sitesi Satışı'
                                      : order.source || 'Bilinmiyor'}
                            </Badge>
                        </div>
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
                    {order.status === 'SHIPPED' &&
                        order.cargoTrackingCode &&
                        order.source !== 'POS' && (
                            <div className="flex items-center gap-2 px-3 py-2.5 bg-blue-50 text-blue-700 rounded-lg text-xs sm:text-sm border border-blue-200/60 break-all">
                                <Truck className="h-4 w-4 shrink-0" />
                                <span className="font-medium">
                                    {order.cargoProvider}: {order.cargoTrackingCode}
                                </span>
                            </div>
                        )}

                    {canShip && (
                        <Button
                            type="button"
                            variant="primary"
                            className="w-full sm:w-auto bg-orange-600 hover:bg-orange-700 text-white shrink-0"
                            onClick={() => setIsShipModalOpen(true)}
                            disabled={updating}
                            icon={<Truck className="h-4 w-4" />}
                        >
                            Kargoya Ver
                        </Button>
                    )}

                    {canStandardCancel && (
                        <Button
                            type="button"
                            variant="outline"
                            className="w-full sm:w-auto border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300 shrink-0"
                            onClick={() => setCancelModalMode('standard')}
                            disabled={updating}
                            icon={<XCircle className="h-4 w-4" />}
                        >
                            Siparişi İptal Et
                        </Button>
                    )}

                    <div className="w-full sm:w-48">
                        <Select
                            aria-label="Sipariş durumu"
                            value={order.status}
                            onChange={(e) => void handleStatusChange(e.target.value)}
                            disabled={isStatusDisabled}
                            options={statusOptions}
                        />
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
                <div className="lg:col-span-2 space-y-5 sm:space-y-6 min-w-0">
                    <OrderItemsCard order={order} />
                    <PaymentAttemptsCard
                        order={order}
                        isAdmin={isAdmin}
                        disabled={updating}
                        onConfirmProviderRefund={() =>
                            setCancelModalMode('providerRefundConfirmed')
                        }
                    />
                </div>
                <OrderSidebarCards order={order} />
            </div>

            <ShipOrderModal
                isOpen={isShipModalOpen}
                carriers={carriers}
                isSubmitting={updating}
                onClose={() => setIsShipModalOpen(false)}
                onSubmit={handleShipOrder}
            />

            <CancelOrderModal
                mode={cancelModalMode}
                orderNumber={order.orderNumber}
                paymentProvider={cancellationProvider}
                isSubmitting={updating}
                onClose={() => setCancelModalMode(null)}
                onConfirm={handleCancelOrder}
            />
        </div>
    );
};
