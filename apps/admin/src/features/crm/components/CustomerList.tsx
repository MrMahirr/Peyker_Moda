import { useCallback, useEffect, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { DataGrid } from '@/components/shared/DataGrid';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useDebounce } from '@/hooks/useDebounce';
import { usePaginatedFilters } from '@/hooks/usePaginatedFilters';
import { formatCurrency } from '@/utils/formatters';
import { showDeleteConfirm } from '@/utils/swal';
import {
    AlertCircle,
    Loader2,
    Mail,
    Phone,
    Plus,
    RefreshCw,
    Search,
    Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
    customersService,
    type Customer,
    type CustomerGroup,
} from '../api/customerService';
import { CustomerFormModal } from './CustomerFormModal';
import { CustomerMobileCard } from './CustomerMobileCard';
import { CustomerTableActions } from './CustomerTableActions';

const PAGE_SIZE = 20;

export const CustomerList = () => {
    const navigate = useNavigate();
    const [customers, setCustomers] = useState<Customer[]>([]);
    const [groups, setGroups] = useState<CustomerGroup[]>([]);
    const [completedKey, setCompletedKey] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const debouncedSearch = useDebounce(searchTerm, 300);
    const [selectedGroupId, setSelectedGroupId] = useState('');
    const [meta, setMeta] = useState({
        total: 0,
        page: 1,
        limit: PAGE_SIZE,
        totalPages: 1,
    });
    const [reloadKey, setReloadKey] = useState(0);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);

    const filterKey = `${debouncedSearch.trim()}|${selectedGroupId}`;
    const { page, setPage } = usePaginatedFilters(filterKey);

    const requestKey = `${page}|${filterKey}|${reloadKey}`;
    const initialLoading = completedKey === null;
    const isFetching = completedKey !== requestKey;

    useEffect(() => {
        let cancelled = false;
        customersService
            .getGroups()
            .then((groupList) => {
                if (!cancelled) {
                    setGroups(groupList);
                }
            })
            .catch((err) => {
                console.error('Customer groups fetch error:', err);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        let cancelled = false;
        const trimmedSearch = debouncedSearch.trim();

        customersService
            .getAll({
                page,
                limit: PAGE_SIZE,
                search: trimmedSearch || undefined,
                groupId: selectedGroupId || undefined,
            })
            .then((response) => {
                if (!cancelled) {
                    setCustomers(response.data || []);
                    setMeta({
                        total: response.meta.total,
                        page: response.meta.page || page,
                        limit: response.meta.limit || PAGE_SIZE,
                        totalPages: Math.max(1, response.meta.totalPages || 1),
                    });
                    setError(null);
                }
            })
            .catch((err) => {
                console.error('Customers fetch error:', err);
                if (!cancelled) {
                    setError('Müşteriler yüklenemedi.');
                    toast.error('Müşteriler yüklenemedi', { className: 'font-medium' });
                }
            })
            .finally(() => {
                if (!cancelled) {
                    setCompletedKey(requestKey);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [debouncedSearch, page, reloadKey, requestKey, selectedGroupId]);

    const handleRetry = () => {
        setCompletedKey(null);
        setError(null);
        setReloadKey((prev) => prev + 1);
    };

    const handleRefresh = useCallback(() => {
        setReloadKey((prev) => prev + 1);
    }, []);

    const handleDelete = async (id: string) => {
        const result = await showDeleteConfirm('Müşteriyi Sil?', 'Bu işlem geri alınamaz!');
        if (result.isConfirmed) {
            try {
                await customersService.delete(id);
                toast.success('Müşteri silindi', { className: 'font-medium' });
                if (customers.length === 1 && page > 1) {
                    setPage(page - 1);
                } else {
                    setReloadKey((prev) => prev + 1);
                }
            } catch (err) {
                console.error('Delete error:', err);
                toast.error('Müşteri silinemedi', { className: 'font-medium' });
            }
        }
    };

    const handleEditCustomer = (customer: Customer) => {
        setEditingCustomer(customer);
        setIsModalOpen(true);
    };

    const columns: ColumnDef<Customer>[] = [
        {
            header: 'Müşteri Adı',
            accessorKey: 'firstName',
            cell: ({ row }) => {
                const customer = row.original;
                return (
                    <div className="flex flex-col py-1 min-w-0">
                        <span className="font-semibold text-sm text-zinc-900">
                            {customer.firstName} {customer.lastName}
                        </span>
                        <div className="mt-1">
                            {customer.group?.name ? (
                                <Badge variant="info" dot>
                                    {customer.group.name}
                                </Badge>
                            ) : (
                                <Badge variant="neutral">Standart</Badge>
                            )}
                        </div>
                    </div>
                );
            },
        },
        {
            header: 'İletişim Bilgileri',
            id: 'contact',
            accessorKey: 'phone',
            meta: { hideBelow: 'md' },
            cell: ({ row }) => (
                <div className="flex flex-col text-xs text-zinc-600 gap-1.5 justify-center py-1 min-w-0">
                    {row.original.email && (
                        <div className="flex items-center gap-1.5 font-medium min-w-0">
                            <Mail className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                            <span className="truncate">{row.original.email}</span>
                        </div>
                    )}
                    <div className="flex items-center gap-1.5 font-medium">
                        <Phone className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                        <span>{row.original.phone}</span>
                    </div>
                </div>
            ),
        },
        {
            header: 'Toplam Harcama',
            accessorKey: 'totalSpent',
            cell: ({ row }) => (
                <span className="font-bold font-mono text-sm text-zinc-900">
                    {formatCurrency(row.original.totalSpent || 0)}
                </span>
            ),
        },
        {
            header: 'Siparişler',
            accessorKey: 'orderCount',
            meta: { hideBelow: 'lg' },
            cell: ({ row }) => (
                <span className="text-xs font-semibold text-zinc-700 bg-zinc-100 px-2.5 py-1 rounded-md border border-zinc-200/80">
                    {row.original.orderCount || 0} Adet
                </span>
            ),
        },
        {
            header: 'İşlemler',
            id: 'actions',
            cell: ({ row }) => (
                <CustomerTableActions
                    customer={row.original}
                    onView={(id) => navigate(`/crm/${id}`)}
                    onEdit={handleEditCustomer}
                    onDelete={(id) => void handleDelete(id)}
                />
            ),
        },
    ];

    if (initialLoading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">Müşteriler yükleniyor...</p>
            </div>
        );
    }

    if (error && customers.length === 0) {
        return (
            <div className="space-y-6">
                <PageHeader
                    title="Müşteriler"
                    subtitle="Müşteri ilişkilerinizi ve satış geçmişlerini yönetin."
                />
                <div className="rounded-2xl border border-red-200 bg-red-50/60 p-8 text-center">
                    <AlertCircle className="mx-auto h-8 w-8 text-red-500 mb-3" />
                    <p className="text-sm font-semibold text-red-700">{error}</p>
                    <Button
                        variant="secondary"
                        className="mt-4"
                        icon={<RefreshCw className="h-4 w-4" />}
                        onClick={handleRetry}
                    >
                        Tekrar Dene
                    </Button>
                </div>
            </div>
        );
    }

    const groupFilterOptions = groups.map((group) => ({
        value: group.id,
        label: group.name,
    }));

    return (
        <div className="space-y-6">
            <PageHeader
                title="Müşteriler"
                subtitle="Müşteri ilişkilerinizi ve satış geçmişlerini yönetin."
                actions={
                    <Button
                        className="font-semibold"
                        icon={<Plus className="w-4 h-4" />}
                        onClick={() => {
                            setEditingCustomer(null);
                            setIsModalOpen(true);
                        }}
                    >
                        Yeni Müşteri
                    </Button>
                }
            />

            <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm p-4 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
                        <div className="w-full sm:max-w-md">
                            <Input
                                icon={<Search className="h-4 w-4 text-zinc-400" />}
                                placeholder="İsim, e-posta veya telefon ara..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                aria-label="Müşteri ara"
                            />
                        </div>
                        {groupFilterOptions.length > 0 && (
                            <div className="w-full sm:w-48 shrink-0">
                                <Select
                                    aria-label="Müşteri grubu filtresi"
                                    placeholder="Tüm Gruplar"
                                    placeholderSelectable
                                    options={groupFilterOptions}
                                    value={selectedGroupId}
                                    onChange={(e) => setSelectedGroupId(e.target.value)}
                                />
                            </div>
                        )}
                    </div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 shrink-0 tabular-nums">
                        <Users className="h-4 w-4 text-zinc-400" />
                        <span>Toplam {meta.total.toLocaleString('tr-TR')} müşteri</span>
                    </div>
                </div>

                <DataGrid
                    data={customers}
                    columns={columns}
                    onRowClick={(customer) => navigate(`/crm/${customer.id}`)}
                    isLoading={isFetching}
                    serverPagination={{
                        page,
                        limit: PAGE_SIZE,
                        total: meta.total,
                        totalPages: meta.totalPages,
                        onPageChange: setPage,
                    }}
                    renderMobileCard={(customer) => (
                        <CustomerMobileCard
                            customer={customer}
                            onView={(id) => navigate(`/crm/${id}`)}
                            onEdit={handleEditCustomer}
                            onDelete={(id) => void handleDelete(id)}
                        />
                    )}
                />
            </div>

            <CustomerFormModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                customerToEdit={editingCustomer}
                onSuccess={handleRefresh}
            />
        </div>
    );
};
