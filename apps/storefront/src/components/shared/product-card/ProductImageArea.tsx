import Image from "next/image";

import { Badge } from "@/components/ui/badge";

import { ProductCardProduct } from "./types";

type ProductImageAreaProps = {
  product: ProductCardProduct;
  isSale: boolean;
};

export function ProductImageArea({ product, isSale }: ProductImageAreaProps) {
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
        <Image
          src={product.image}
          alt={product.name}
          fill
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
