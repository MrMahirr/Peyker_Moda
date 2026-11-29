import { Image as ImageIcon } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { cn } from '@/lib/utils';
import { resolveProductImageUrl, type ProductMediaSource } from '../utils/media';

interface ProductGalleryCardProps {
  productName: string;
  images: ProductMediaSource[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
}

const FALLBACK_IMAGE = '/peyker-moda-kapak3.png';

export const ProductGalleryCard = ({
  productName,
  images,
  activeIndex,
  onSelectIndex,
}: ProductGalleryCardProps) => {
  const safeImages: ProductMediaSource[] = images.length > 0 ? images : [undefined];
  const activeImage = resolveProductImageUrl(safeImages[activeIndex]) || FALLBACK_IMAGE;

  return (
    <Card padding={false} className="overflow-hidden">
      <div className="grid grid-cols-1 md:grid-cols-[1fr_168px]">
        <div className="bg-zinc-50 flex items-center justify-center">
          <img
            src={activeImage}
            alt={productName}
            className="w-full aspect-[4/5] sm:aspect-square md:aspect-auto md:h-full md:min-h-[400px] max-h-[460px] object-cover"
          />
        </div>

        <div className="border-t md:border-t-0 md:border-l border-zinc-100 bg-surface p-3.5 sm:p-4 flex flex-col gap-3 min-w-0">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4" aria-hidden="true" />
              Görseller
            </span>
            <span className="tabular-nums text-zinc-400">
              {activeIndex + 1}/{safeImages.length}
            </span>
          </div>

          <div className="flex md:grid md:grid-cols-2 gap-2 overflow-x-auto md:overflow-visible snap-x pb-1 md:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {safeImages.map((img, idx) => {
              const url = resolveProductImageUrl(img) || FALLBACK_IMAGE;
              const isActive = idx === activeIndex;
              const keySource = typeof img === 'string' ? img : img?.url || 'placeholder';

              return (
                <button
                  key={`${keySource}-${idx}`}
                  type="button"
                  onClick={() => onSelectIndex(idx)}
                  aria-label={`${productName} görsel ${idx + 1}`}
                  aria-pressed={isActive}
                  className={cn(
                    'h-16 w-16 md:h-20 md:w-full shrink-0 snap-start rounded-lg overflow-hidden border-2 motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                    isActive
                      ? 'border-zinc-900'
                      : 'border-zinc-200 hover:border-zinc-400',
                  )}
                >
                  <img
                    src={url}
                    alt={`${productName} küçük görsel ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Card>
  );
};
