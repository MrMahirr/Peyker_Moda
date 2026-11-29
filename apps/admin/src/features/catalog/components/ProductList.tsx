import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { ColumnDef } from '@tanstack/react-table';
import { DataGrid } from '@/components/shared/DataGrid';
import { Button } from '@/components/ui/Button';
import { Plus, Edit, Trash, Eye, Loader2 } from 'lucide-react';
import { productsService, Product } from '../services/products.service';
import { Badge } from '@/components/ui/Badge';
import { toast } from 'sonner';
import { showDeleteConfirm } from '@/utils/swal';

const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(value);
};

export const ProductList = () => {
    const navigate = useNavigate();
    const [products, setProducts] = useState<Product[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [updatingId, setUpdatingId] = useState<string | null>(null);

    const fetchProducts = async () => {
        try {
            setLoading(true);
            setError(null);
            const response = await productsService.getAll({ limit: 50 });
            setProducts(response.data || []);
        } catch (err) {
            setError('Ürünler yüklenemedi');
            console.error('Products fetch error:', err);
            toast.error('Ürünler yüklenirken bir hata oluştu');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchProducts();
    }, []);

    const handleDelete = async (id: string) => {
        const result = await showDeleteConfirm('Bu ürünü silmek istediğinize emin misiniz?', 'Bu işlem geri alınamaz.');
        if (result.isConfirmed) {
            try {
                await productsService.delete(id);
                setProducts((prev) => prev.filter((p) => p.id !== id));
                toast.success('Ürün başarıyla silindi');
            } catch (err) {
                console.error('Delete error:', err);
                let message = 'Ürün silinirken bir hata oluştu';
                if (isAxiosError<{ message?: string | string[] }>(err)) {
                    const apiMessage = err.response?.data?.message;
                    if (Array.isArray(apiMessage) && apiMessage.length > 0) {
                        message = apiMessage.join(', ');
                    } else if (typeof apiMessage === 'string' && apiMessage.trim()) {
                        message = apiMessage;
                    }
                }
                toast.error(message);
            }
        }
    };

    const togglePublish = async (id: string, isActive: boolean) => {
        setUpdatingId(id);
        try {
            const updated = await productsService.update(id, { isActive: !isActive });
            setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...updated } : p)));
            toast.success('Ürün durumu güncellendi');
        } catch (err) {
            console.error('Publish toggle error:', err);
            toast.error('Durum güncellenirken hata oluştu');
        } finally {
            setUpdatingId(null);
        }
    };

    const columns: ColumnDef<Product>[] = [
        {
            id: 'coverImage',
            header: 'Görsel',
            cell: ({ row }) => {
                const product = row.original as any;
                let imageUrl = product.primaryImage;
                if (!imageUrl && product.images && product.images.length > 0) {
                    const firstImage = product.images[0];
                    imageUrl = typeof firstImage === 'string' ? firstImage : firstImage.url;
                }
                
                return (
                    <div className="h-[52px] w-[42px] rounded-md overflow-hidden bg-zinc-50 border border-zinc-200/80">
                        {imageUrl ? (
                            <img src={imageUrl} alt={row.original.name} className="h-full w-full object-cover" />
                        ) : (
                            <div className="h-full w-full flex items-center justify-center text-zinc-300 text-[10px] font-medium">Yok</div>
                        )}
                    </div>
                );
            }
        },
        {
            accessorKey: 'name',
            header: 'Ürün Adı',
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="text-sm font-semibold text-zinc-900">{row.getValue('name')}</span>
                    <span className="text-[11px] text-zinc-400 font-medium">SKU: {row.original.sku}</span>
                </div>
            ),
        },
        {
            accessorKey: 'category',
            header: 'Kategori',
            cell: ({ row }) => (
                <Badge variant="neutral">{row.original.category?.name || 'Kategorisiz'}</Badge>
            ),
        },
        {
            accessorKey: 'basePrice',
            header: 'Fiyat',
            cell: ({ row }) => {
                const basePrice = row.original.basePrice;
                const salePrice = row.original.salePrice;
                return (
                    <div className="flex flex-col">
                        <span className="text-[13px] font-semibold text-zinc-900">{formatCurrency(salePrice || basePrice)}</span>
                        {salePrice && <span className="text-[11px] text-zinc-400 line-through font-medium">{formatCurrency(basePrice)}</span>}
                    </div>
                );
            }
        },
        {
            accessorKey: 'totalStock',
            header: 'Stok',
            cell: ({ row }) => {
                const stock = row.original.totalStock || 0;
                return (
                    <span className={stock < 10 ? 'text-[13px] font-bold text-red-600' : 'text-[13px] font-semibold text-zinc-700'}>
                        {stock} Adet
                    </span>
                );
            }
        },
        {
            accessorKey: 'isActive',
            header: 'Durum',
            cell: ({ row }) => {
                const isActive = row.original.isActive;
                return (
                    <Badge variant={isActive ? 'success' : 'neutral'} dot>
                        {isActive ? 'Yayında' : 'Taslak'}
                    </Badge>
                );
            },
        },
        {
            id: 'publish',
            header: 'Yayin',
            cell: ({ row }) => {
                const isActive = row.original.isActive;
                const isUpdating = updatingId === row.original.id;
                return (
                    <Button
                        variant={isActive ? 'secondary' : 'primary'}
                        size="sm"
                        className={isActive ? 'text-amber-700 border-amber-200/60 bg-amber-50 hover:bg-amber-100' : ''}
                        onClick={(event) => {
                            event.stopPropagation();
                            togglePublish(row.original.id, isActive);
                        }}
                        disabled={isUpdating}
                    >
                        {isUpdating ? 'Isleniyor...' : isActive ? 'Yayindan Al' : 'Yayinda'}
                    </Button>
                );
            },
        },
        {
            id: 'actions',
            cell: ({ row }) => {
                return (
                    <div className="flex justify-end gap-1.5">
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0 text-zinc-400 hover:text-primary hover:bg-zinc-50 transition-all hover:scale-110 active:scale-95"
                            onClick={(event) => {
                                event.stopPropagation();
                                navigate(`/catalog/${row.original.id}`);
                            }}
                        >
                            <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0 text-zinc-400 hover:text-amber-600 hover:bg-amber-50 transition-all hover:scale-110 active:scale-95"
                            onClick={(event) => {
                                event.stopPropagation();
                                navigate(`/catalog/${row.original.id}/edit`);
                            }}
                        >
                            <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0 text-zinc-400 hover:text-red-600 hover:bg-red-50 transition-all hover:scale-110 active:scale-95"
                            onClick={(event) => {
                                event.stopPropagation();
                                handleDelete(row.original.id);
                            }}
                        >
                            <Trash className="h-4 w-4" />
                        </Button>
                    </div>
                );
            },
        },
    ];

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-4">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
                <p className="text-sm font-medium text-zinc-500">Ürünler yükleniyor...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="text-center py-12 text-red-600 font-medium">
                {error}
            </div>
        );
    }

    return (
        <div className="bg-surface rounded-xl border border-zinc-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h2 className="text-base font-semibold text-zinc-900">Ürün Kataloğu</h2>
                    <p className="text-xs font-medium text-zinc-500 mt-0.5">Tüm ürünlerinizi buradan yönetebilirsiniz.</p>
                </div>
                <Button
                    variant="primary"
                    size="sm"
                    icon={<Plus className="w-4 h-4" />}
                    onClick={() => navigate('/catalog/new')}
                >
                    Yeni Ürün
                </Button>
            </div>

            <DataGrid
                columns={columns}
                data={products}
                searchKey="name"
                onRowClick={(row) => navigate(`/catalog/${row.id}`)}
            />

        </div>
    );
};
