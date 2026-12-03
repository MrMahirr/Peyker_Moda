import { useEffect, useState } from 'react';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Check } from 'lucide-react';
import { toast } from 'sonner';
import { ImageUpload } from '@/components/shared/ImageUpload';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CatalogErrorCard, CatalogLoadingCard } from './components/CatalogStateCard';
import { BasicInfo } from './components/ProductForm/BasicInfo';
import { ProductFormFooter } from './components/ProductForm/ProductFormFooter';
import { ProductFormHeader } from './components/ProductForm/ProductFormHeader';
import {
  ProductFormStepper,
  type ProductFormStep,
} from './components/ProductForm/ProductFormStepper';
import { VariantMatrix } from './components/ProductForm/VariantMatrix';
import {
  productSchema,
  type ProductFormData,
  type ProductFormInput,
} from './schemas/product.schema';
import { productsService, type CreateProductDto } from './services/products.service';
import { buildVariantName } from './utils/variant';

const STEPS: readonly ProductFormStep[] = [
  { id: 1, title: 'Temel Bilgiler' },
  { id: 2, title: 'Varyant Özellikleri' },
  { id: 3, title: 'Görseller & SEO' },
];

interface AddProductPageProps {
  onClose?: () => void;
  onSuccess?: () => void;
  isModal?: boolean;
}

export const AddProductPage = ({ onClose, onSuccess, isModal }: AddProductPageProps) => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(Boolean(id));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [existingSingleVariant, setExistingSingleVariant] = useState<{
    id: string;
    sku: string;
    barcode?: string;
  } | null>(null);

  const form = useForm<ProductFormInput, unknown, ProductFormData>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: '',
      description: '',
      category: '',
      sku: '',
      price: 0,
      costPrice: 0,
      stock: 0,
      manageStock: true,
      hasVariants: false,
      options: [],
      variants: [],
      images: [],
    },
  });

  const {
    handleSubmit,
    watch,
    trigger,
    setValue,
    formState: { dirtyFields },
  } = form;
  const hasVariants = watch('hasVariants');

  useEffect(() => {
    if (!id) return;
    let active = true;

    const loadProduct = async () => {
      try {
        const product = await productsService.getById(id);
        if (!active) return;
        const singleVariant = product.variants?.length === 1 ? product.variants[0] : null;
        const parsedCost = product.cost != null ? Number(product.cost) : 0;

        setExistingSingleVariant(
          singleVariant
            ? {
                id: singleVariant.id,
                sku: singleVariant.sku,
                barcode: singleVariant.barcode,
              }
            : null,
        );

        form.reset({
          name: product.name,
          description: product.description || '',
          category: product.category?.id || '',
          sku: product.sku,
          price: product.basePrice,
          costPrice: Number.isFinite(parsedCost) ? parsedCost : 0,
          stock: singleVariant ? singleVariant.stock : product.totalStock || 0,
          manageStock: true,
          hasVariants: (product.variants?.length || 0) > 1,
          images: product.images || [],
          variants:
            product.variants?.map((v) => ({
              name: buildVariantName(v.color, v.size, v.sku),
              sku: v.sku,
              price: v.price || product.basePrice,
              stock: v.stock,
              color: v.color || '',
              size: v.size || '',
            })) || [],
        });
        setLoadError(null);
      } catch (err) {
        if (!active) return;
        console.error('Failed to load product', err);
        setLoadError('Ürün bilgileri yüklenemedi.');
        toast.error('Ürün bilgileri yüklenemedi');
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void loadProduct();
    return () => {
      active = false;
    };
  }, [id, form]);

  const handleClose = () => {
    if (onClose) {
      onClose();
      return;
    }
    navigate('/catalog');
  };

  const onSubmit: SubmitHandler<ProductFormData> = async (data) => {
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const mediaIds = (data.images || [])
        .map((img: unknown) => {
          if (typeof img === 'string') return img;
          if (img && typeof img === 'object' && 'id' in img) {
            const mediaId = (img as { id?: unknown }).id;
            return typeof mediaId === 'string' ? mediaId : undefined;
          }
          return undefined;
        })
        .filter((mediaId): mediaId is string => typeof mediaId === 'string' && mediaId.length > 10);

      const hasCostInput =
        typeof data.costPrice === 'number' &&
        Number.isFinite(data.costPrice) &&
        (data.costPrice > 0 || (Boolean(id) && Boolean(dirtyFields.costPrice)));

      const productData: CreateProductDto = {
        name: data.name,
        sku: data.sku,
        description: data.description,
        price: data.price,
        cost: hasCostInput ? data.costPrice : undefined,
        categoryId: data.category,
        isActive: true,
        mediaIds: mediaIds.length > 0 ? mediaIds : undefined,
      };

      if (data.hasVariants && data.variants && data.variants.length > 0) {
        productData.variants = data.variants.map((v) => ({
          sku: v.sku,
          price: v.price,
          stock: Number.isFinite(v.stock) ? Math.max(0, Math.round(v.stock)) : 0,
          size: v.size || undefined,
          color: v.color || undefined,
        }));
      } else if (data.manageStock) {
        const singleVariantSku =
          id && existingSingleVariant?.sku ? existingSingleVariant.sku : `${data.sku}-STD`;
        productData.variants = [
          {
            sku: singleVariantSku,
            price: data.price,
            stock: Number.isFinite(data.stock) ? Math.max(0, Math.round(Number(data.stock))) : 0,
            ...(id && existingSingleVariant?.barcode
              ? { barcode: existingSingleVariant.barcode }
              : {}),
          },
        ];
      }

      if (id) {
        await productsService.update(id, productData);
        toast.success('Ürün başarıyla güncellendi');
      } else {
        await productsService.create(productData);
        toast.success('Ürün başarıyla eklendi');
      }
      onSuccess?.();
      handleClose();
    } catch (err) {
      let message = 'Ürün kaydedilirken sunucu hatası oluştu';
      if (isAxiosError<{ message?: string | string[] }>(err)) {
        const apiMessage = err.response?.data?.message;
        if (Array.isArray(apiMessage) && apiMessage.length > 0) {
          message = apiMessage.join(', ');
        } else if (typeof apiMessage === 'string' && apiMessage.trim()) {
          message = apiMessage;
        }
      }
      setSubmitError(message);
      console.error('Product create error:', err);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const nextStep = async () => {
    const valid = currentStep === 1 ? await trigger(['name', 'category', 'sku', 'price']) : true;
    if (valid) {
      setCurrentStep((prev) => Math.min(prev + 1, STEPS.length));
    }
  };

  const prevStep = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  return (
    <div className={`max-w-4xl mx-auto space-y-6 ${isModal ? 'pb-6' : 'pb-16'}`}>
      <ProductFormHeader
        isEditing={Boolean(id)}
        isSubmitting={isSubmitting}
        onClose={handleClose}
        onSave={handleSubmit(onSubmit)}
      />

      <ProductFormStepper steps={STEPS} currentStep={currentStep} />

      <div className="min-h-[360px]">
        {isLoading ? (
          <CatalogLoadingCard message="Ürün bilgileri yükleniyor..." />
        ) : loadError ? (
          <CatalogErrorCard
            message={loadError}
            secondaryAction={{ label: 'Kataloğa Dön', onClick: handleClose }}
          />
        ) : (
          <>
            {submitError && (
              <div
                role="alert"
                className="mb-6 p-4 bg-red-50 text-red-700 text-sm font-medium rounded-xl border border-red-200/80 flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            {currentStep === 1 && <BasicInfo form={form} />}

            {currentStep === 2 &&
              (hasVariants ? (
                <VariantMatrix form={form} />
              ) : (
                <Card padding={false} className="p-6 sm:p-10">
                  <div className="flex flex-col items-center justify-center py-6 text-center max-w-sm mx-auto">
                    <div className="w-14 h-14 bg-zinc-50 border border-zinc-200/80 rounded-full flex items-center justify-center mb-4">
                      <Check className="w-7 h-7 text-zinc-400" />
                    </div>
                    <h3 className="text-base font-semibold text-zinc-900 mb-2">Varyantsız Ürün</h3>
                    <p className="text-[13px] text-zinc-500 mb-6 leading-relaxed">
                      &quot;Temel Bilgiler&quot; adımında bu ürünün varyantsız olduğunu belirttiniz.
                      Renk veya beden yapılandırmasına ihtiyacınız varsa önceki adıma dönebilirsiniz.
                    </p>
                    <Button variant="secondary" onClick={prevStep} className="w-full sm:w-auto">
                      Önceki Adıma Dön
                    </Button>
                  </div>
                </Card>
              ))}

            {currentStep === 3 && (
              <Card
                title="Ürün Görselleri"
                description="Yüksek çözünürlüklü ve 1:1 oranlı kare fotoğraflar yükleyin."
                padding={false}
                className="p-4 sm:p-6"
              >
                <ImageUpload
                  value={watch('images')}
                  onChange={(urls) => setValue('images', urls)}
                  maxFiles={15}
                  className="w-full"
                />
              </Card>
            )}
          </>
        )}
      </div>

      {!isLoading && !loadError && (
        <ProductFormFooter
          currentStep={currentStep}
          totalSteps={STEPS.length}
          isEditing={Boolean(id)}
          isSubmitting={isSubmitting}
          onPrev={prevStep}
          onNext={nextStep}
          onSubmit={handleSubmit(onSubmit)}
        />
      )}
    </div>
  );
};
