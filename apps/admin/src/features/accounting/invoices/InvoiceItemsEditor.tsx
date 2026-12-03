import type { FieldArrayWithId, FieldErrors, UseFormRegister } from 'react-hook-form';
import { Plus, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { formatCurrency } from '@/utils/formatters';
import {
    calculateInvoiceLineTotal,
    type InvoiceFormValues,
    type InvoiceItemInput,
} from './invoiceForm';

interface InvoiceItemsEditorProps {
    fields: FieldArrayWithId<InvoiceFormValues, 'items', 'id'>[];
    register: UseFormRegister<InvoiceFormValues>;
    errors: FieldErrors<InvoiceFormValues>;
    watchItems?: readonly (InvoiceItemInput | undefined)[];
    onAppend: () => void;
    onRemove: (index: number) => void;
}

export const InvoiceItemsEditor = ({
    fields,
    register,
    errors,
    watchItems,
    onAppend,
    onRemove,
}: InvoiceItemsEditorProps) => {
    const isDesktop = useMediaQuery('(min-width: 768px)');
    const arrayErrorMessage =
        errors.items?.root?.message ||
        (typeof errors.items?.message === 'string' ? errors.items.message : undefined);

    return (
        <div className="bg-surface rounded-2xl border border-zinc-200/80 shadow-sm overflow-hidden">
            {isDesktop ? (
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-sm">
                        <thead>
                            <tr className="bg-zinc-50 border-b border-zinc-200/80">
                                <th className="text-left px-4 py-3 font-semibold text-zinc-600">
                                    Ürün / Hizmet
                                </th>
                                <th className="text-center px-3 py-3 font-semibold text-zinc-600 w-24">
                                    Miktar
                                </th>
                                <th className="text-center px-3 py-3 font-semibold text-zinc-600 w-32">
                                    Birim Fiyat
                                </th>
                                <th className="text-center px-3 py-3 font-semibold text-zinc-600 w-24">
                                    KDV %
                                </th>
                                <th className="text-right px-4 py-3 font-semibold text-zinc-600 w-32">
                                    Toplam
                                </th>
                                <th className="w-14" aria-label="İşlem" />
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100">
                            {fields.map((field, index) => (
                                <tr
                                    key={field.id}
                                    className="hover:bg-zinc-50/50 motion-safe:transition-colors"
                                >
                                    <td className="px-3 py-2.5 align-top">
                                        <Input
                                            placeholder="Ürün adı veya açıklama"
                                            className="h-9 text-xs"
                                            aria-label={`Kalem ${index + 1} ürün adı`}
                                            {...register(`items.${index}.productName`)}
                                            error={errors.items?.[index]?.productName?.message}
                                        />
                                    </td>
                                    <td className="px-2 py-2.5 align-top">
                                        <Input
                                            type="number"
                                            className="h-9 text-xs text-center px-2"
                                            aria-label={`Kalem ${index + 1} miktar`}
                                            {...register(`items.${index}.quantity`, {
                                                valueAsNumber: true,
                                            })}
                                            error={errors.items?.[index]?.quantity?.message}
                                        />
                                    </td>
                                    <td className="px-2 py-2.5 align-top">
                                        <Input
                                            type="number"
                                            className="h-9 text-xs text-center px-2"
                                            aria-label={`Kalem ${index + 1} birim fiyat`}
                                            {...register(`items.${index}.unitPrice`, {
                                                valueAsNumber: true,
                                            })}
                                            error={errors.items?.[index]?.unitPrice?.message}
                                        />
                                    </td>
                                    <td className="px-2 py-2.5 align-top">
                                        <Input
                                            type="number"
                                            className="h-9 text-xs text-center px-2"
                                            aria-label={`Kalem ${index + 1} KDV oranı`}
                                            {...register(`items.${index}.taxRate`, {
                                                valueAsNumber: true,
                                            })}
                                            error={errors.items?.[index]?.taxRate?.message}
                                        />
                                    </td>
                                    <td className="px-4 py-3 text-right font-mono font-bold text-zinc-800 tabular-nums whitespace-nowrap align-top">
                                        {formatCurrency(calculateInvoiceLineTotal(watchItems?.[index]))}
                                    </td>
                                    <td className="px-2 py-1.5 text-center align-top">
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            onClick={() => onRemove(index)}
                                            className="text-zinc-400 hover:text-red-600 hover:bg-red-50"
                                            aria-label={`Kalem ${index + 1} satırını sil`}
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <div className="divide-y divide-zinc-200/70">
                    {fields.map((field, index) => (
                        <div key={field.id} className="p-4 space-y-3 bg-surface">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                                    Kalem #{index + 1}
                                </span>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => onRemove(index)}
                                    className="min-h-11 min-w-11 -mr-2 text-zinc-400 hover:text-red-600 hover:bg-red-50"
                                    aria-label={`Kalem ${index + 1} satırını sil`}
                                >
                                    <Trash2 className="w-4 h-4" />
                                </Button>
                            </div>

                            <Input
                                label="Ürün / Hizmet"
                                placeholder="Ürün adı veya açıklama"
                                {...register(`items.${index}.productName`)}
                                error={errors.items?.[index]?.productName?.message}
                            />

                            <div className="grid grid-cols-3 gap-2.5">
                                <Input
                                    label="Miktar"
                                    type="number"
                                    inputMode="numeric"
                                    className="text-center px-2"
                                    {...register(`items.${index}.quantity`, {
                                        valueAsNumber: true,
                                    })}
                                    error={errors.items?.[index]?.quantity?.message}
                                />
                                <Input
                                    label="Birim Fiyat"
                                    type="number"
                                    inputMode="decimal"
                                    className="text-center px-2"
                                    {...register(`items.${index}.unitPrice`, {
                                        valueAsNumber: true,
                                    })}
                                    error={errors.items?.[index]?.unitPrice?.message}
                                />
                                <Input
                                    label="KDV %"
                                    type="number"
                                    inputMode="decimal"
                                    className="text-center px-2"
                                    {...register(`items.${index}.taxRate`, {
                                        valueAsNumber: true,
                                    })}
                                    error={errors.items?.[index]?.taxRate?.message}
                                />
                            </div>

                            <div className="flex items-center justify-between pt-2 border-t border-zinc-100 text-sm">
                                <span className="text-xs font-semibold text-zinc-500">
                                    Satır Toplamı
                                </span>
                                <span className="font-mono font-bold text-zinc-900 tabular-nums">
                                    {formatCurrency(calculateInvoiceLineTotal(watchItems?.[index]))}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {arrayErrorMessage && (
                <p className="px-4 pt-3 text-xs font-medium text-red-600">{arrayErrorMessage}</p>
            )}

            <div className="p-3 border-t border-zinc-100 bg-zinc-50/50">
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onAppend}
                    icon={<Plus className="w-4 h-4" />}
                    className="w-full sm:w-auto min-h-11 sm:min-h-9 text-zinc-800 hover:bg-zinc-100 font-semibold"
                >
                    Yeni Satır Ekle
                </Button>
            </div>
        </div>
    );
};
