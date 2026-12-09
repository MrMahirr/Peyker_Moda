import { AppImage } from "@/components/ui/app-image";

import { Badge } from "@/components/ui/badge";

import { ProductCardProduct } from "./types";

const DEFAULT_PRODUCT_IMAGE_SIZES = "(min-width: 1024px) 25vw, 50vw";

type ProductImageAreaProps = {
  product: ProductCardProduct;
  isSale: boolean;
  imageSizes?: string;
};

export function ProductImageArea({
  product,
  isSale,
  imageSizes = DEFAULT_PRODUCT_IMAGE_SIZES,
}: ProductImageAreaProps) {
  return (
    <div className="relative mb-4 aspect-[3/4] overflow-hidden rounded-md bg-stone-100">
      {product.tag && (
        <Badge
          className={`absolute left-3 top-3 z-20 rounded-sm shadow-sm ${
            isSale
              ? "bg-rose-600 text-white hover:bg-rose-700"
              : "bg-white text-stone-900 hover:bg-white"
          }`}
        >
          {product.tag}
        </Badge>
      )}

      {product.image ? (
        <AppImage
          src={product.image}
          alt={product.name}
          fill
          sizes={imageSizes}
          className="object-cover transition-transform duration-700 group-hover:scale-105"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-stone-400">
          Görsel Yok
        </div>
      )}
    </div>
  );
}
