import { Boxes, Package, Printer } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { formatCurrency } from '@/utils/formatters';
import type { ProductVariant } from '../services/products.service';

interface ProductVariantsCardProps {
  variants: ProductVariant[];
  basePrice: number;
  currency: string;
  onPrintAll: () => void;
  onPrintSingle: (variant: ProductVariant) => void;
}

const formatVariantLabel = (variant: ProductVariant) => {
  const parts = [variant.color, variant.size].filter(Boolean);
  return parts.length ? parts.join(' / ') : 'Standart';
};

const formatPrice = (value: number, currency: string) => {
  if (currency === 'TRY') return formatCurrency(value);
  return new Intl.NumberFormat('tr-TR', { style: 'currency', currency }).format(value);
};

export const ProductVariantsCard = ({
  variants,
  basePrice,
  currency,
  onPrintAll,
  onPrintSingle,
}: ProductVariantsCardProps) => {
  return (
    <Card padding={false} className="p-4 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-zinc-400 shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-zinc-800">Varyantlar</h3>
          </div>
          <p className="text-xs text-zinc-400 mt-0.5">Ürün varyantları ve stok bilgileri.</p>
        </div>

        <Button
          variant="outline"
          size="sm"
          icon={<Printer className="w-4 h-4" />}
          onClick={onPrintAll}
          disabled={variants.length === 0}
          className="w-full sm:w-auto min-h-11 sm:min-h-9 shrink-0"
        >
          Tümünü Yazdır
        </Button>
      </div>

      {variants.length === 0 ? (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 py-8 text-center text-sm text-zinc-500 rounded-xl border border-dashed border-zinc-200 bg-zinc-50/40">
          <Boxes className="w-5 h-5 text-zinc-400" aria-hidden="true" />
          <span>Bu ürün için varyant tanımı yok.</span>
        </div>
      ) : (
        <>
          {/* Mobile Variant Cards */}
          <div className="md:hidden space-y-3">
            {variants.map((variant) => {
              const label = formatVariantLabel(variant);
              const stock = variant.stock ?? 0;
              const price = Number(variant.price ?? basePrice);

              return (
                <div
                  key={variant.id || variant.sku}
                  className="rounded-xl border border-zinc-200/80 bg-zinc-50/40 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-900 truncate">{label}</p>
                      <p className="text-xs text-zinc-400 mt-0.5 truncate">SKU: {variant.sku}</p>
                    </div>
                    <Badge variant={stock <= 0 ? 'error' : stock <= 5 ? 'warning' : 'success'}>
                      {stock} Adet
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200/60 text-xs">
                    <span className="font-mono text-zinc-500 truncate">
                      Barkod: {variant.barcode || '-'}
                    </span>
                    <span className="text-sm font-bold text-zinc-900 tabular-nums">
                      {formatPrice(price, currency)}
                    </span>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Printer className="w-4 h-4" />}
                    onClick={() => onPrintSingle(variant)}
                    disabled={!variant.barcode}
                    className="w-full min-h-11"
                  >
                    Barkodu Yazdır
                  </Button>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="min-w-full w-full text-sm">
              <thead className="text-xs uppercase text-zinc-400 border-b border-zinc-200/80">
                <tr>
                  <th className="text-left py-2.5 pr-3">Varyant</th>
                  <th className="text-left py-2.5 px-3">SKU</th>
                  <th className="text-left py-2.5 px-3">Barkod</th>
                  <th className="text-right py-2.5 px-3">Fiyat</th>
                  <th className="text-right py-2.5 px-3">Stok</th>
                  <th className="w-12 py-2.5 pl-3 text-right">
                    <span className="sr-only">Yazdır</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {variants.map((variant) => {
                  const label = formatVariantLabel(variant);
                  return (
                    <tr
                      key={variant.id || variant.sku}
                      className="hover:bg-zinc-50/60 motion-safe:transition-colors"
                    >
                      <td className="py-3 pr-3 text-zinc-800 font-medium">{label}</td>
                      <td className="py-3 px-3 text-zinc-500">{variant.sku}</td>
                      <td className="py-3 px-3 text-zinc-500 font-mono text-xs">
                        {variant.barcode || '-'}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-zinc-800 tabular-nums">
                        {formatPrice(Number(variant.price ?? basePrice), currency)}
                      </td>
                      <td className="py-3 px-3 text-right text-zinc-600 tabular-nums">
                        {variant.stock ?? 0}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-9 w-9 min-h-9 min-w-9 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100"
                          onClick={() => onPrintSingle(variant)}
                          aria-label={`${label} barkodunu yazdır`}
                          title="Barkodu Yazdır"
                          disabled={!variant.barcode}
                        >
                          <Printer className="w-4 h-4" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  );
};
