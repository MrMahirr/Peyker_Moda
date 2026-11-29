import { z } from 'zod';

export const productSchema = z.object({
    name: z.string().min(3, 'Ürün adı en az 3 karakter olmalıdır'),
    description: z.string().optional(),
    category: z.string().min(1, 'Kategori seçilmelidir'),
    sku: z.string().min(3, 'SKU en az 3 karakter olmalıdır'),
    price: z.coerce.number().min(0.01, 'Fiyat 0 dan büyük olmalıdır'),
    costPrice: z.coerce.number().min(0, 'Maliyet 0 veya büyük olmalıdır').optional(),
    manageStock: z.boolean().default(true),
    hasVariants: z.boolean().default(false),
    stock: z.coerce.number().min(0).optional(),
    options: z.array(z.object({
        name: z.string(),
        values: z.array(z.string())
    })).optional(),
    variants: z.array(z.object({
        name: z.string(),
        sku: z.string(),
        price: z.coerce.number(),
        stock: z.coerce.number(),
        color: z.string().optional(),
        size: z.string().optional()
    })).optional(),
    images: z.array(z.any()).optional(),
});

export type ProductFormData = z.infer<typeof productSchema>;
export type ProductFormInput = z.input<typeof productSchema>;
export type VariantFormData = NonNullable<ProductFormData['variants']>[number];
