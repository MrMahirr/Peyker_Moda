import { useEffect, useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import type {
  ProductFormData,
  ProductFormInput,
  VariantFormData,
} from '../../schemas/product.schema';
import { buildVariantName, variantKey } from '../../utils/variant';
import { VariantColorGroups, type ColorGroup } from './VariantColorGroups';
import { VariantListSection } from './VariantListSection';

interface VariantMatrixProps {
  form: UseFormReturn<ProductFormInput, unknown, ProductFormData>;
}

const buildInitialColorGroups = (
  existingVariants: ProductFormInput['variants'],
): ColorGroup[] => {
  if (!existingVariants || existingVariants.length === 0) return [];
  const groups: Record<string, string[]> = {};
  existingVariants.forEach((v) => {
    const c = v.color || '';
    if (!groups[c]) groups[c] = [];
    if (v.size && !groups[c].includes(v.size)) {
      groups[c].push(v.size);
    }
  });
  return Object.keys(groups).map((c) => ({
    color: c,
    sizes: groups[c],
  }));
};

export const VariantMatrix = ({ form }: VariantMatrixProps) => {
  const { watch, setValue, getValues } = form;

  const basePrice = watch('price');
  const baseSku = watch('sku');
  const variants = watch('variants') || [];

  const [colorGroups, setColorGroups] = useState<ColorGroup[]>(() =>
    buildInitialColorGroups(getValues('variants')),
  );
  const [newSizeInputs, setNewSizeInputs] = useState<Record<number, string>>({});

  // Re-generate variants when colorGroups changes (renk+beden eşleştirme mantığı korunur)
  useEffect(() => {
    const newVariants: VariantFormData[] = [];

    if (colorGroups.length === 0) {
      setValue('variants', []);
      return;
    }

    colorGroups.forEach((group) => {
      const colorName = group.color.trim() || 'Standart';
      const colorCode = colorName.substring(0, 3).toUpperCase();

      if (group.sizes.length === 0) {
        // Just a color without sizes
        if (group.color.trim()) {
          newVariants.push({
            name: buildVariantName(group.color),
            sku: `${baseSku || 'SKU'}-${colorCode}`,
            price: Number(basePrice) || 0,
            stock: 0,
            color: group.color.trim(),
            size: '',
          });
        }
      } else {
        // Color + Sizes
        group.sizes.forEach((size) => {
          const name = buildVariantName(group.color, size);
          const suffix = group.color.trim()
            ? `${colorCode}-${size.toUpperCase()}`
            : size.toUpperCase();
          newVariants.push({
            name,
            sku: `${baseSku || 'SKU'}-${suffix}`,
            price: Number(basePrice) || 0,
            stock: 0,
            color: group.color.trim(),
            size,
          });
        });
      }
    });

    const currentVariants = getValues('variants') || [];
    const existingMap = new Map<string, (typeof currentVariants)[number]>();
    currentVariants.forEach((cv) => {
      existingMap.set(variantKey(cv.color, cv.size), cv);
    });

    const mergedVariants: VariantFormData[] = newVariants.map((nv) => {
      const existing = existingMap.get(variantKey(nv.color, nv.size));
      if (existing) {
        return {
          ...nv,
          price: Number(existing.price) || 0,
          stock: Number(existing.stock) || 0,
          sku: existing.sku || nv.sku,
        };
      }
      return nv;
    });

    setValue('variants', mergedVariants);
  }, [colorGroups, basePrice, baseSku, getValues, setValue]);

  const handleAddColorGroup = () => {
    setColorGroups((prev) => [...prev, { color: '', sizes: [] }]);
  };

  const handleRemoveColorGroup = (groupIdx: number) => {
    setColorGroups((prev) => prev.filter((_, idx) => idx !== groupIdx));
  };

  const handleColorChange = (groupIdx: number, value: string) => {
    setColorGroups((prev) =>
      prev.map((group, idx) => (idx === groupIdx ? { ...group, color: value } : group)),
    );
  };

  const handleSizeInputChange = (groupIdx: number, value: string) => {
    setNewSizeInputs((prev) => ({ ...prev, [groupIdx]: value }));
  };

  const handleAddSize = (index: number) => {
    const val = newSizeInputs[index]?.trim();
    if (!val) return;
    setColorGroups((prev) =>
      prev.map((group, idx) =>
        idx === index && !group.sizes.includes(val)
          ? { ...group, sizes: [...group.sizes, val] }
          : group,
      ),
    );
    setNewSizeInputs((prev) => ({ ...prev, [index]: '' }));
  };

  const handleRemoveSize = (groupIdx: number, sizeIdx: number) => {
    setColorGroups((prev) =>
      prev.map((group, idx) =>
        idx === groupIdx
          ? { ...group, sizes: group.sizes.filter((_, sIdx) => sIdx !== sizeIdx) }
          : group,
      ),
    );
  };

  return (
    <div className="space-y-6">
      <VariantColorGroups
        colorGroups={colorGroups}
        newSizeInputs={newSizeInputs}
        onAddColorGroup={handleAddColorGroup}
        onRemoveColorGroup={handleRemoveColorGroup}
        onColorChange={handleColorChange}
        onSizeInputChange={handleSizeInputChange}
        onAddSize={handleAddSize}
        onRemoveSize={handleRemoveSize}
      />

      <VariantListSection form={form} variants={variants} />
    </div>
  );
};
