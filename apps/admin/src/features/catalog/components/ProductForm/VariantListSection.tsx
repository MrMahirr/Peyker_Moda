import { Controller, type UseFormReturn } from 'react-hook-form';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import type { ProductFormData, ProductFormInput } from '../../schemas/product.schema';
import { variantKey } from '../../utils/variant';
import { StockAdjuster } from './StockAdjuster';

interface VariantListSectionProps {
  form: UseFormReturn<ProductFormInput, unknown, ProductFormData>;
  variants: NonNullable<ProductFormInput['variants']>;
}

export const VariantListSection = ({ form, variants }: VariantListSectionProps) => {
  const { register, control, watch } = form;
  const isDesktop = useMediaQuery('(min-width: 768px)');

  if (variants.length === 0) return null;

  return (
    <Card padding={false} className="p-4 sm:p-6 border-zinc-200/80 shadow-sm">
      <div className="flex items-center justify-between gap-2 mb-4">
        <h3 className="text-base sm:text-lg font-semibold text-zinc-900">
          Varyant Listesi ({variants.length})
        </h3>
        <Badge variant="neutral">{variants.length} kombinasyon</Badge>
      </div>

      {isDesktop ? (
        <div className="overflow-x-auto -mx-4 sm:-mx-6 px-4 sm:px-6">
          <table className="min-w-full w-full text-sm text-left">
            <thead className="bg-zinc-50 text-zinc-700 font-medium border-y border-zinc-200/80">
              <tr>
                <th className="p-3">Varyant (Renk / Beden)</th>
                <th className="p-3 w-48">SKU</th>
                <th className="p-3 w-32">Fiyat (TL)</th>
                <th className="p-3 w-64">Stok</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {variants.map((variant, index) => {
                const rowKey = `${index}-${variantKey(variant.color, variant.size)}`;
                return (
                  <tr key={rowKey} className="hover:bg-zinc-50/50 motion-safe:transition-colors">
                    <td className="p-3 font-medium text-zinc-900">
                      {watch(`variants.${index}.name`)}
                    </td>
                    <td className="p-3">
                      <Input
                        aria-label={`${variant.name} SKU`}
                        {...register(`variants.${index}.sku`)}
                        className="h-9 text-sm"
                      />
                    </td>
                    <td className="p-3">
                      <Input
                        type="number"
                        step="0.01"
                        aria-label={`${variant.name} fiyat`}
                        {...register(`variants.${index}.price`)}
                        className="h-9 text-sm tabular-nums"
                      />
                    </td>
                    <td className="p-3">
                      <Controller
                        name={`variants.${index}.stock`}
                        control={control}
                        render={({ field }) => (
                          <StockAdjuster
                            value={Number(field.value) || 0}
                            onChange={field.onChange}
                            isVariant
                          />
                        )}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-3">
          {variants.map((variant, index) => {
            const rowKey = `${index}-${variantKey(variant.color, variant.size)}`;
            const variantLabel = watch(`variants.${index}.name`) || variant.name;

            return (
              <div
                key={rowKey}
                className="rounded-xl border border-zinc-200/80 bg-zinc-50/40 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-200/60">
                  <span className="text-sm font-semibold text-zinc-900 truncate">
                    {variantLabel}
                  </span>
                  <Badge variant="neutral" className="shrink-0">
                    #{index + 1}
                  </Badge>
                </div>

                <Input
                  id={`variant-sku-${index}`}
                  label="SKU"
                  {...register(`variants.${index}.sku`)}
                />

                <Input
                  id={`variant-price-${index}`}
                  label="Fiyat (TL)"
                  type="number"
                  step="0.01"
                  className="tabular-nums"
                  {...register(`variants.${index}.price`)}
                />

                <div className="space-y-1.5">
                  <span className="block text-sm font-medium text-zinc-700">Stok</span>
                  <Controller
                    name={`variants.${index}.stock`}
                    control={control}
                    render={({ field }) => (
                      <StockAdjuster
                        value={Number(field.value) || 0}
                        onChange={field.onChange}
                        isVariant
                      />
                    )}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
};
