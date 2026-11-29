import type React from 'react';
import { useState } from 'react';
import { ArrowRight, Minus, Plus } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { cn } from '@/lib/utils';

interface StockAdjusterProps {
  value: number;
  onChange: (val: number) => void;
  className?: string;
  isVariant?: boolean;
}

export const StockAdjuster = ({
  value,
  onChange,
  className,
  isVariant = false,
}: StockAdjusterProps) => {
  // Form resetlendikten sonra (veritabanından veri geldiğinde) component mount olur,
  // bu yüzden ilk gelen value gerçek mevcut stoktur.
  const [currentStock] = useState<number>(Number(value) || 0);
  const [adjustment, setAdjustment] = useState<string>('0');
  const [prevValue, setPrevValue] = useState(value);

  if (value !== prevValue) {
    setPrevValue(value);
    const parsed = parseInt(adjustment, 10);
    const expected = Math.max(0, currentStock + (isNaN(parsed) ? 0 : parsed));
    if (value !== expected) {
      if (value === currentStock) {
        setAdjustment('0');
      } else {
        const diff = value - currentStock;
        setAdjustment(diff > 0 ? `+${diff}` : `${diff}`);
      }
    }
  }

  const handleAdjustmentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setAdjustment(val);

    // Sadece rakam ve + - içeriyorsa hesapla
    if (/^[+-]?\d*$/.test(val) && val !== '+' && val !== '-') {
      const num = parseInt(val || '0', 10);
      if (!isNaN(num)) {
        const newTotal = Math.max(0, currentStock + num);
        onChange(newTotal);
      }
    }
  };

  const handleTotalChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTotal = parseInt(e.target.value || '0', 10);
    if (!isNaN(newTotal)) {
      const validTotal = Math.max(0, newTotal);
      onChange(validTotal);
      const diff = validTotal - currentStock;
      setAdjustment(diff > 0 ? `+${diff}` : `${diff}`);
    }
  };

  const isAdded = value > currentStock;
  const isReduced = value < currentStock;

  if (isVariant) {
    return (
      <div className={cn('flex flex-col gap-1.5 min-w-0', className)}>
        <div className="flex items-center gap-1.5 bg-zinc-50 border border-zinc-200/80 rounded-lg p-1.5">
          <div className="flex flex-col items-center justify-center px-2 py-0.5 min-w-12 shrink-0 border-r border-zinc-200">
            <span className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider leading-none mb-1">
              Mevcut
            </span>
            <span className="text-xs font-bold text-zinc-700 leading-none tabular-nums">
              {currentStock}
            </span>
          </div>

          <div className="flex-1 min-w-0">
            <input
              type="text"
              inputMode="numeric"
              placeholder="+ / -"
              aria-label="Stok değişim miktarı"
              value={adjustment}
              onChange={handleAdjustmentChange}
              className="w-full h-10 md:h-8 bg-white border border-zinc-200 rounded-md px-2 text-base md:text-xs font-medium text-zinc-800 text-center focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 motion-safe:transition-colors"
              title="Eklenecek veya çıkarılacak miktar (Örn: +5 veya -2)"
            />
          </div>

          <div className="flex items-center justify-center shrink-0" aria-hidden="true">
            <ArrowRight className="w-3.5 h-3.5 text-zinc-300" />
          </div>

          <div className="flex-1 min-w-0">
            <input
              type="number"
              min="0"
              placeholder="Yeni"
              aria-label="Yeni toplam stok"
              value={value || 0}
              onChange={handleTotalChange}
              className={cn(
                'w-full h-10 md:h-8 bg-white border rounded-md px-2 text-base md:text-xs font-bold text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 motion-safe:transition-colors',
                isAdded
                  ? 'border-emerald-200 text-emerald-700 bg-emerald-50/50'
                  : isReduced
                    ? 'border-red-200 text-red-700 bg-red-50/50'
                    : 'border-zinc-200 text-zinc-900',
              )}
              title="Yeni toplam stok"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex flex-col sm:flex-row sm:items-end gap-4 p-4 border border-zinc-200/80 rounded-xl bg-zinc-50/50',
        className,
      )}
    >
      <div className="flex sm:flex-col items-center justify-between sm:justify-center px-4 py-3 sm:p-3 bg-white border border-zinc-200 rounded-lg sm:min-w-24 shrink-0 shadow-sm">
        <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider sm:mb-1">
          Mevcut Stok
        </span>
        <span className="text-xl sm:text-2xl font-black text-zinc-900 tabular-nums">
          {currentStock}
        </span>
      </div>

      <div className="flex-1 grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 sm:items-end min-w-0">
        <div className="min-w-0">
          <Input
            label="Değişim (+/-)"
            type="text"
            inputMode="numeric"
            placeholder="Örn: +15 veya -5"
            value={adjustment}
            onChange={handleAdjustmentChange}
            className="font-semibold"
            icon={
              adjustment.startsWith('-') ? (
                <Minus className="w-4 h-4 text-red-500" />
              ) : (
                <Plus className="w-4 h-4 text-emerald-500" />
              )
            }
          />
        </div>

        <div className="hidden sm:flex items-center justify-center pb-2.5" aria-hidden="true">
          <ArrowRight className="w-5 h-5 text-zinc-300" />
        </div>

        <div className="min-w-0">
          <Input
            label="Yeni Toplam"
            type="number"
            min="0"
            placeholder="Toplam Stok"
            value={value || 0}
            onChange={handleTotalChange}
            className={cn(
              'font-bold tabular-nums',
              isAdded
                ? 'border-emerald-300 text-emerald-700 bg-emerald-50 focus:ring-emerald-200 focus:border-emerald-400'
                : isReduced
                  ? 'border-red-300 text-red-700 bg-red-50 focus:ring-red-200 focus:border-red-400'
                  : '',
            )}
          />
        </div>
      </div>
    </div>
  );
};
