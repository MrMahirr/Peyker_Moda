import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, Edit } from 'lucide-react';
import { toast } from 'sonner';
import { BarcodePrintModal, type BarcodePrintItem } from '@/components/shared/BarcodePrintModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { CatalogErrorCard, CatalogLoadingCard } from './components/CatalogStateCard';
import { ProductDetailSidebar } from './components/ProductDetailSidebar';
import { ProductGalleryCard } from './components/ProductGalleryCard';
import { ProductVariantsCard } from './components/ProductVariantsCard';
import { productsService, type Product, type ProductVariant } from './services/products.service';

const formatVariantLabel = (variant: ProductVariant) => {
  const parts = [variant.color, variant.size].filter(Boolean);
  return parts.length ? parts.join(' / ') : 'Standart';
};

export const ProductDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printItems, setPrintItems] = useState<BarcodePrintItem[]>([]);

  useEffect(() => {
    if (!id) return;
    let active = true;

    const fetchProduct = async () => {
      try {
        const data = await productsService.getById(id);
        if (!active) return;
        setProduct(data);
        setActiveImageIndex(0);
        setError(null);
      } catch (err) {
        if (!active) return;
        console.error('Product fetch error:', err);
        setError('Ürün bilgileri yüklenemedi.');
        toast.error('Ürün bilgileri yüklenemedi');
      } finally {
        if (active) setLoading(false);
      }
    };

    void fetchProduct();
    return () => {
      active = false;
    };
  }, [id, reloadKey]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    setReloadKey((prev) => prev + 1);
  };

  const images = useMemo(() => product?.images ?? [], [product]);

  if (loading) {
    return <CatalogLoadingCard message="Ürün detayları yükleniyor..." />;
  }

  if (error || !product) {
    return (
      <CatalogErrorCard
        message={error || 'Ürün bulunamadı.'}
        description="Ürün kaldırılmış olabilir veya bağlantıda sorun yaşanıyor olabilir."
        onRetry={error ? handleRetry : undefined}
        secondaryAction={{ label: 'Kataloğa Dön', onClick: () => navigate('/catalog') }}
      />
    );
  }

  const basePrice = Number(product.basePrice || 0);
  const salePrice = product.salePrice ? Number(product.salePrice) : null;
  const currency = product.currency || 'TRY';
  const variants = product.variants ?? [];
  const totalStock = product.totalStock ?? variants.reduce((sum, v) => sum + (v.stock || 0), 0);

  const handlePrintAll = () => {
    const items = variants
      .map((v) => ({
        id: v.id || v.sku,
        barcode: v.barcode || '',
        productName: product.name,
        variantName: formatVariantLabel(v),
        price: Number(v.price ?? basePrice),
        currency,
      }))
      .filter((v) => v.barcode); // Sadece barkodu olanları yazdır

    if (items.length === 0) {
      toast.error('Yazdırılacak barkod bulunamadı');
      return;
    }

    setPrintItems(items);
    setIsPrintModalOpen(true);
  };

  const handlePrintSingle = (variant: ProductVariant) => {
    if (!variant.barcode) {
      toast.error('Bu varyantın barkodu yok');
      return;
    }

    setPrintItems([
      {
        id: variant.id || variant.sku,
        barcode: variant.barcode,
        productName: product.name,
        variantName: formatVariantLabel(variant),
        price: Number(variant.price ?? basePrice),
        currency,
      },
    ]);
    setIsPrintModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <Button
            variant="secondary"
            size="icon"
            className="h-11 w-11 min-h-11 min-w-11 sm:h-10 sm:w-10 sm:min-h-10 sm:min-w-10 shrink-0"
            aria-label="Kataloğa dön"
            onClick={() => navigate('/catalog')}
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-zinc-900 break-words">
              {product.name}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-zinc-500">
              <span>SKU: {product.sku}</span>
              <span>Kategori: {product.category?.name || 'Kategorisiz'}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Badge variant={product.isActive ? 'success' : 'neutral'} dot>
            {product.isActive ? 'Yayında' : 'Taslak'}
          </Badge>
          {product.isFeatured && <Badge variant="info">Öne Çıkan</Badge>}
          <Button
            variant="secondary"
            size="sm"
            icon={<Edit className="w-4 h-4" />}
            onClick={() => navigate(`/catalog/${product.id}/edit`)}
            className="w-full sm:w-auto min-h-11 sm:min-h-9"
          >
            Düzenle
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-6">
        <div className="space-y-6 min-w-0">
          <ProductGalleryCard
            productName={product.name}
            images={images}
            activeIndex={activeImageIndex}
            onSelectIndex={setActiveImageIndex}
          />

          <Card padding={false} className="p-4 sm:p-6">
            <CardHeader
              title="Ürün Açıklaması"
              description="Bu ürüne ait metin ve detaylar."
            />
            <p className="text-sm text-zinc-600 leading-relaxed whitespace-pre-line">
              {product.description || 'Açıklama bulunmuyor.'}
            </p>
          </Card>
        </div>

        <ProductDetailSidebar
          product={product}
          basePrice={basePrice}
          salePrice={salePrice}
          currency={currency}
          totalStock={totalStock}
          variantCount={Math.max(variants.length, 1)}
        />
      </div>

      <ProductVariantsCard
        variants={variants}
        basePrice={basePrice}
        currency={currency}
        onPrintAll={handlePrintAll}
        onPrintSingle={handlePrintSingle}
      />

      <BarcodePrintModal
        key={printItems.map((item) => item.id).join(',')}
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        items={printItems}
      />
    </div>
  );
};
