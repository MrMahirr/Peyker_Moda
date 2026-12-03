import type React from 'react';
import { Plus, Trash, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';

export interface ColorGroup {
  color: string;
  sizes: string[];
}

interface VariantColorGroupsProps {
  colorGroups: ColorGroup[];
  newSizeInputs: Record<number, string>;
  onAddColorGroup: () => void;
  onRemoveColorGroup: (groupIndex: number) => void;
  onColorChange: (groupIndex: number, value: string) => void;
  onSizeInputChange: (groupIndex: number, value: string) => void;
  onAddSize: (groupIndex: number) => void;
  onRemoveSize: (groupIndex: number, sizeIndex: number) => void;
}

export const VariantColorGroups = ({
  colorGroups,
  newSizeInputs,
  onAddColorGroup,
  onRemoveColorGroup,
  onColorChange,
  onSizeInputChange,
  onAddSize,
  onRemoveSize,
}: VariantColorGroupsProps) => {
  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onAddSize(index);
    }
  };

  return (
    <Card padding={false} className="p-4 sm:p-6 border-zinc-200/80 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <div className="min-w-0">
          <h3 className="text-base sm:text-lg font-semibold text-zinc-900">
            Renk ve Beden Yapılandırması
          </h3>
          <p className="text-xs sm:text-sm text-zinc-500 mt-1">
            Her bir renk için stokta bulunan bedenleri ayrı ayrı ekleyebilirsiniz.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={onAddColorGroup}
          type="button"
          icon={<Plus className="h-4 w-4" />}
          className="w-full sm:w-auto min-h-11 sm:min-h-9 shrink-0"
        >
          Renk Ekle
        </Button>
      </div>

      {colorGroups.length === 0 ? (
        <div className="text-center py-10 px-4 border-2 border-dashed border-zinc-200 rounded-xl bg-zinc-50/50">
          <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center mx-auto mb-3 shadow-sm border border-zinc-200/80">
            <Plus className="w-5 h-5 text-zinc-400" />
          </div>
          <p className="text-sm font-medium text-zinc-700">Henüz varyant eklenmedi</p>
          <p className="text-xs text-zinc-500 mt-1 max-w-xs mx-auto">
            Farklı renk ve bedenler girmek için &quot;Renk Ekle&quot; butonunu kullanın.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {colorGroups.map((group, groupIdx) => (
            <div
              key={groupIdx}
              className="bg-surface p-4 sm:p-5 rounded-xl border border-zinc-200/80 shadow-sm relative group motion-safe:transition-colors hover:border-zinc-300"
            >
              <div className="flex items-center justify-between gap-2 mb-3 sm:mb-0">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400 sm:hidden">
                  Renk Grubu #{groupIdx + 1}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  type="button"
                  aria-label="Bu renk grubunu sil"
                  title="Bu Renk Grubunu Sil"
                  className="sm:absolute sm:top-3 sm:right-3 h-11 w-11 min-h-11 min-w-11 sm:h-9 sm:w-9 sm:min-h-9 sm:min-w-9 text-zinc-400 hover:text-red-600 hover:bg-red-50 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 motion-safe:transition-opacity"
                  onClick={() => onRemoveColorGroup(groupIdx)}
                >
                  <Trash className="h-4 w-4" />
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-6">
                <div className="md:col-span-4">
                  <Input
                    id={`variant-color-${groupIdx}`}
                    label="Renk Adı"
                    placeholder="Örn: Kırmızı, Lacivert..."
                    value={group.color}
                    onChange={(e) => onColorChange(groupIdx, e.target.value)}
                    className="bg-zinc-50 focus:bg-white motion-safe:transition-colors"
                  />
                </div>

                <div className="md:col-span-8">
                  <div className="space-y-3">
                    <label
                      htmlFor={`variant-size-input-${groupIdx}`}
                      className="block text-sm font-medium text-zinc-700"
                    >
                      Bu Renge Ait Bedenler
                    </label>

                    <div className="flex gap-2">
                      <div className="flex-1 min-w-0">
                        <Input
                          id={`variant-size-input-${groupIdx}`}
                          placeholder="Örn: S, M, L, XL, 38, 40..."
                          value={newSizeInputs[groupIdx] || ''}
                          onChange={(e) => onSizeInputChange(groupIdx, e.target.value)}
                          onKeyDown={(e) => handleKeyDown(e, groupIdx)}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        className="shrink-0"
                        onClick={() => onAddSize(groupIdx)}
                      >
                        Ekle
                      </Button>
                    </div>

                    {group.sizes.length > 0 ? (
                      <div className="flex flex-wrap gap-2 p-3 sm:p-4 bg-zinc-50 border border-zinc-200/60 rounded-lg min-h-14">
                        {group.sizes.map((size, sizeIdx) => (
                          <span
                            key={`${size}-${sizeIdx}`}
                            className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-full bg-white text-zinc-800 text-sm font-medium border border-zinc-200 shadow-sm hover:border-zinc-300 motion-safe:transition-colors"
                          >
                            <span>{size}</span>
                            <button
                              type="button"
                              aria-label={`${size} bedenini kaldır`}
                              onClick={() => onRemoveSize(groupIdx, sizeIdx)}
                              className="h-7 w-7 inline-flex items-center justify-center text-zinc-400 hover:text-red-500 hover:bg-red-50 rounded-full motion-safe:transition-colors"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center justify-center p-4 bg-zinc-50 border border-zinc-200/80 border-dashed rounded-lg min-h-14 text-xs sm:text-sm text-zinc-400 text-center">
                        Bu renk için henüz beden eklenmedi.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};
