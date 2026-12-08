import { ShoppingBag } from "lucide-react";

import { Button } from "@/components/ui/button";

import { FavoriteButton } from "./FavoriteButton";

type ProductCardActionsProps = {
  productName: string;
  favorited: boolean;
  hasAnyStock: boolean;
  onFavoriteToggle: () => void;
  onAddToCart: () => void;
};

export function ProductCardActions({
  productName,
  favorited,
  hasAnyStock,
  onFavoriteToggle,
  onAddToCart,
}: ProductCardActionsProps) {
  const addToCartLabel = hasAnyStock
    ? `${productName} sepete ekle`
    : `${productName} stokta yok`;

  const handleAddToCartClick = () => {
    if (hasAnyStock) {
      onAddToCart();
    }
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 aspect-[3/4] overflow-hidden rounded-md">
      <FavoriteButton
        productName={productName}
        favorited={favorited}
        onToggle={onFavoriteToggle}
      />

      <button
        type="button"
        disabled={!hasAnyStock}
        onClick={handleAddToCartClick}
        aria-label={addToCartLabel}
        className="pointer-events-auto absolute bottom-2.5 right-2.5 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-stone-900 shadow-md backdrop-blur-sm transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-stone-200/90 disabled:text-stone-500 [@media(hover:hover)]:hidden"
      >
        <ShoppingBag className="h-5 w-5" aria-hidden="true" />
      </button>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 hidden translate-y-full bg-gradient-to-t from-black/50 to-transparent p-4 opacity-0 transition-all duration-300 group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:translate-y-0 group-focus-within:opacity-100 [@media(hover:hover)]:block">
        <Button
          type="button"
          disabled={!hasAnyStock}
          aria-label={addToCartLabel}
          className="min-h-11 w-full bg-white font-medium text-stone-900 shadow-md hover:bg-stone-100 focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-500"
          onClick={handleAddToCartClick}
        >
          <ShoppingBag className="mr-2 h-4 w-4" aria-hidden="true" />
          {hasAnyStock ? "Sepete Ekle" : "Stokta Yok"}
        </Button>
      </div>
    </div>
  );
}
