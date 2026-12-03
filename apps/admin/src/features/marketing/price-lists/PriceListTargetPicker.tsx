import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/utils';
import { Check, Package, Search, X } from 'lucide-react';
import type {
    PriceListMetadata,
    PriceListScopeType,
} from '../services/price-lists.service';

interface PriceListTargetPickerProps {
    scopeType: PriceListScopeType;
    categoryId: string;
    productId: string;
    metadata: PriceListMetadata;
    onSelectCategory: (categoryId: string) => void;
    onSelectProduct: (productId: string) => void;
}

export const PriceListTargetPicker = ({
    scopeType,
    categoryId,
    productId,
    metadata,
    onSelectCategory,
    onSelectProduct,
}: PriceListTargetPickerProps) => {
    const [productSearch, setProductSearch] = useState('');

    const categoryOptions = useMemo(
        () =>
            metadata.categories.map((category) => ({
                value: category.id,
                label: category.name,
            })),
        [metadata.categories],
    );

    const selectedProduct = useMemo(
        () => metadata.products.find((product) => product.id === productId) ?? null,
        [metadata.products, productId],
    );

    const filteredProducts = useMemo(() => {
        const query = productSearch.trim().toLowerCase();
        if (!query) {
            return metadata.products;
        }
        return metadata.products.filter(
            (product) =>
                product.name.toLowerCase().includes(query) ||
                product.sku.toLowerCase().includes(query),
        );
    }, [metadata.products, productSearch]);

    if (scopeType === 'ALL_PRODUCTS') {
        return null;
    }

    if (scopeType === 'CATEGORY') {
        return (
            <Select
                label="Kategori"
                placeholder="Kategori seçin"
                value={categoryId}
                onChange={(event) => onSelectCategory(event.target.value)}
                options={categoryOptions}
            />
        );
    }

    return (
        <div className="space-y-2.5 sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
                <label className="block text-sm font-medium text-zinc-700">
                    Hedef Ürün
                </label>
                {selectedProduct && (
                    <button
                        type="button"
                        onClick={() => onSelectProduct('')}
                        className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-900 min-h-8 px-2 rounded-md hover:bg-zinc-100 motion-safe:transition-colors"
                    >
                        <X className="h-3.5 w-3.5" />
                        Seçimi temizle
                    </button>
                )}
            </div>

            {selectedProduct && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-8 w-8 rounded-lg bg-white border border-zinc-200 flex items-center justify-center shrink-0 text-zinc-600">
                            <Package className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-sm font-semibold text-zinc-900 truncate">
                                {selectedProduct.name}
                            </p>
                            <p className="text-xs font-mono text-zinc-500 truncate">
                                SKU: {selectedProduct.sku}
                            </p>
                        </div>
                    </div>
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                </div>
            )}

            <Input
                icon={<Search className="h-4 w-4 text-zinc-400" />}
                placeholder="Ürün adı veya SKU ile ara..."
                value={productSearch}
                onChange={(event) => setProductSearch(event.target.value)}
                aria-label="Ürün ara"
            />

            <div className="max-h-48 overflow-y-auto rounded-xl border border-zinc-200 bg-white divide-y divide-zinc-100">
                {filteredProducts.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-zinc-500">
                        Aramayla eşleşen ürün bulunamadı.
                    </div>
                ) : (
                    filteredProducts.map((product) => {
                        const isSelected = product.id === productId;
                        return (
                            <button
                                key={product.id}
                                type="button"
                                onClick={() => onSelectProduct(product.id)}
                                className={cn(
                                    'w-full min-h-11 px-3.5 py-2.5 text-left flex items-center justify-between gap-3 motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/30',
                                    isSelected
                                        ? 'bg-zinc-100 text-zinc-900'
                                        : 'hover:bg-zinc-50 text-zinc-700',
                                )}
                            >
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-zinc-900 truncate">
                                        {product.name}
                                    </p>
                                    <p className="text-xs font-mono text-zinc-500 truncate">
                                        {product.sku}
                                    </p>
                                </div>
                                {isSelected && (
                                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                                )}
                            </button>
                        );
                    })
                )}
            </div>
        </div>
    );
};
