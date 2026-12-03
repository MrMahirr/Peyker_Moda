import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { DataGrid } from '@/components/shared/DataGrid';
import { Badge } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { Loader2, AlertCircle, RefreshCw, Package, Truck, Calendar, User as UserIcon } from 'lucide-react';
import { toast } from 'sonner';
import { ordersService } from '../../sales/services/orders.service';
import type { Shipment, ShipmentStatus } from '../types';

const STATUS_LABELS: Record<ShipmentStatus, string> = {
    PREPARING: 'Hazırlanıyor',
    PICKED_UP: 'Alındı',
    IN_TRANSIT: 'Yolda',
    OUT_FOR_DELIVERY: 'Dağıtımda',
    DELIVERED: 'Teslim Edildi',
    RETURNED: 'İade',
    FAILED: 'Başarısız',
};

const STATUS_VARIANTS: Record<ShipmentStatus, 'neutral' | 'info' | 'warning' | 'success' | 'error'> = {
    PREPARING: 'neutral',
    PICKED_UP: 'info',
    IN_TRANSIT: 'info',
    OUT_FOR_DELIVERY: 'warning',
    DELIVERED: 'success',
    RETURNED: 'error',
    FAILED: 'error',
};

export const ShipmentTracking = () => {
    const [shipments, setShipments] = useState<Shipment[]>([]);
    const [statusFilter, setStatusFilter] = useState<string>('ALL');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);

    const fetchOrders = useCallback(async () => {
        try {
            const response = await ordersService.getAll();
            const validOrders = response.data.filter(
                (o) => o.status === 'SHIPPED' || o.status === 'DELIVERED',
            );

            const mappedShipments: Shipment[] = validOrders.map((o) => ({
                id: o.id,
                orderId: o.id,
                orderNumber: o.orderNumber,
                carrierId: 'manual',
                carrierName: o.cargoProvider || 'Bilinmiyor',
                trackingNumber: o.cargoTrackingCode || 'Yok',
                status: o.status === 'DELIVERED' ? 'DELIVERED' : 'IN_TRANSIT',
                recipientName: o.customer ? `${o.customer.firstName} ${o.customer.lastName}` : 'Misafir',
                recipientPhone: o.customer?.phone || '',
                recipientAddress: typeof o.shippingAddress === 'string' ? o.shippingAddress : 'Adres Yok',
                shippingCost: 0,
                createdAt: o.createdAt || new Date().toISOString(),
            }));

            setShipments(mappedShipments);
            setError(false);
        } catch {
            setError(true);
            toast.error('Gönderiler yüklenemedi');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchOrders();
    }, [fetchOrders]);

    const filteredShipments = useMemo(() => {
        if (statusFilter === 'ALL') return shipments;
        return shipments.filter((s) => s.status === statusFilter);
    }, [shipments, statusFilter]);

    const columns: ColumnDef<Shipment>[] = [
        {
            header: 'Takip No',
            accessorKey: 'trackingNumber',
            cell: ({ row }) => (
                <span className="font-mono font-semibold text-[13px] text-zinc-900">
                    {row.original.trackingNumber}
                </span>
            ),
        },
        {
            header: 'Sipariş',
            accessorKey: 'orderNumber',
            meta: { hideBelow: 'sm' },
            cell: ({ row }) => (
                <span className="font-mono text-[13px] text-zinc-700">
                    {row.original.orderNumber || '—'}
                </span>
            ),
        },
        {
            header: 'Alıcı',
            accessorKey: 'recipientName',
            cell: ({ row }) => (
                <span className="font-semibold text-sm text-zinc-900">{row.original.recipientName}</span>
            ),
        },
        {
            header: 'Kargo',
            accessorKey: 'carrierName',
            meta: { hideBelow: 'md' },
            cell: ({ row }) => (
                <span className="text-sm text-zinc-700">{row.original.carrierName || '—'}</span>
            ),
        },
        {
            header: 'Durum',
            accessorKey: 'status',
            cell: ({ row }) => {
                const status = row.original.status;
                return (
                    <Badge variant={STATUS_VARIANTS[status]} dot>
                        {STATUS_LABELS[status]}
                    </Badge>
                );
            },
        },
        {
            header: 'Tarih',
            accessorKey: 'createdAt',
            meta: { hideBelow: 'lg' },
            cell: ({ row }) => (
                <span className="text-[13px] text-zinc-500 whitespace-nowrap">
                    {new Date(row.original.createdAt).toLocaleDateString('tr-TR')}
                </span>
            ),
        },
    ];

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3 text-zinc-500">
                <Loader2 className="w-7 h-7 animate-spin text-zinc-900" />
                <span className="text-sm font-medium">Gönderiler yükleniyor...</span>
            </div>
        );
    }

    if (error && shipments.length === 0) {
        return (
            <div className="p-6 flex flex-col items-center justify-center py-14 text-center gap-3">
                <AlertCircle className="w-8 h-8 text-red-500" />
                <p className="text-sm font-semibold text-zinc-800">Gönderiler yüklenemedi</p>
                <Button variant="secondary" size="sm" icon={<RefreshCw className="w-4 h-4" />} onClick={fetchOrders}>
                    Tekrar Dene
                </Button>
            </div>
        );
    }

    return (
        <div className="p-4 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-base sm:text-lg font-bold text-zinc-900">Gönderi Takibi</h2>
                    <p className="text-xs text-zinc-500 mt-0.5">
                        Kargoya verilmiş {filteredShipments.length} gönderi listeleniyor
                    </p>
                </div>
                <div className="w-full sm:w-48">
                    <Select
                        aria-label="Gönderi durumuna göre filtrele"
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        options={[
                            { value: 'ALL', label: 'Tüm Durumlar' },
                            { value: 'IN_TRANSIT', label: 'Yolda' },
                            { value: 'DELIVERED', label: 'Teslim Edildi' },
                        ]}
                    />
                </div>
            </div>

            {shipments.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 px-4 text-center bg-zinc-50 rounded-2xl border border-zinc-200/80 gap-2">
                    <Package className="w-10 h-10 text-zinc-300" />
                    <p className="text-sm font-semibold text-zinc-700">Kargoya verilmiş gönderi bulunmuyor</p>
                    <p className="text-xs text-zinc-500">Siparişler kargoya verildiğinde burada takip edilebilir.</p>
                </div>
            ) : (
                <DataGrid
                    data={filteredShipments}
                    columns={columns}
                    searchKey="trackingNumber"
                    renderMobileCard={(shipment) => (
                        <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="font-mono text-xs font-bold text-zinc-900 bg-zinc-100 px-2 py-1 rounded inline-block max-w-full truncate">
                                        {shipment.trackingNumber}
                                    </p>
                                    {shipment.orderNumber && (
                                        <p className="text-xs text-zinc-500 mt-1 font-mono">
                                            Sipariş: {shipment.orderNumber}
                                        </p>
                                    )}
                                </div>
                                <Badge variant={STATUS_VARIANTS[shipment.status]} dot className="shrink-0">
                                    {STATUS_LABELS[shipment.status]}
                                </Badge>
                            </div>

                            <div className="space-y-1.5 text-xs text-zinc-600 pt-2 border-t border-zinc-100">
                                <p className="flex items-center gap-1.5 font-semibold text-zinc-800">
                                    <UserIcon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                    <span className="truncate">{shipment.recipientName}</span>
                                </p>
                                <div className="flex items-center justify-between gap-2 text-zinc-500">
                                    <span className="inline-flex items-center gap-1.5 truncate">
                                        <Truck className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                        <span className="truncate">{shipment.carrierName || 'Bilinmiyor'}</span>
                                    </span>
                                    <span className="inline-flex items-center gap-1 shrink-0">
                                        <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                        {new Date(shipment.createdAt).toLocaleDateString('tr-TR')}
                                    </span>
                                </div>
                            </div>
                        </div>
                    )}
                />
            )}
        </div>
    );
};
