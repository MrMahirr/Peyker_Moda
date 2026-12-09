"use client";

import { Heart, Minus, Plus, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UNAVAILABLE_COMBINATION_MESSAGE } from "@/lib/cart/availability";

export interface ProductPurchaseActionsProps {
  quantity: number;
  maxOrderableQuantity: number;
  currentStock: number;
  canAddToCart: boolean;
  statusMessage: string | null;
  added: boolean;
  favorited: boolean;
  onDecreaseQuantity: () => void;
  onIncreaseQuantity: () => void;
  onAddToCart: () => void;
  onToggleFavorite: () => void;
}

export function ProductPurchaseActions({
  quantity,
  maxOrderableQuantity,
  currentStock,
  canAddToCart,
  statusMessage,
  added,
  favorited,
  onDecreaseQuantity,
  onIncreaseQuantity,
  onAddToCart,
  onToggleFavorite,
}: ProductPurchaseActionsProps) {
  const isAtMaxQuantity = !canAddToCart || quantity >= maxOrderableQuantity;

  return (
    <>
      <div className="flex items-center gap-4">
        <span className="text-sm font-medium text-stone-700">Adet:</span>
        <div className="flex items-center rounded-lg border border-stone-200">
          <button
            type="button"
            onClick={onDecreaseQuantity}
            className="flex h-11 w-11 items-center justify-center transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
            disabled={!canAddToCart || quantity <= 1}
            aria-label="Adedi azalt"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="w-12 text-center font-medium">{quantity}</span>
          <button
            type="button"
            onClick={onIncreaseQuantity}
            className="flex h-11 w-11 items-center justify-center transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
            disabled={isAtMaxQuantity}
            aria-label={
              isAtMaxQuantity
                ? "Maksimum stok sınırına ulaşıldı"
                : "Adedi artır"
            }
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {canAddToCart ? (
        <p className="text-sm text-green-600">
          ✓ Stokta mevcut ({currentStock} adet)
        </p>
      ) : (
        <p role="status" className="text-sm font-medium text-rose-600">
          ✗ {statusMessage || UNAVAILABLE_COMBINATION_MESSAGE}
        </p>
      )}

      <div className="flex gap-4">
        <Button
          type="button"
          size="lg"
          className={`h-14 flex-1 text-lg font-medium transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
            added
              ? "bg-green-600 hover:bg-green-700"
              : "bg-stone-900 hover:bg-amber-600"
          }`}
          onClick={onAddToCart}
          disabled={!canAddToCart}
        >
          <ShoppingBag className="mr-2 h-5 w-5" aria-hidden="true" />
          {added
            ? "Sepete Eklendi!"
            : canAddToCart
              ? "Sepete Ekle"
              : statusMessage || UNAVAILABLE_COMBINATION_MESSAGE}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-14 min-w-14 border-stone-300 px-4"
          onClick={onToggleFavorite}
          aria-pressed={favorited}
          aria-label={favorited ? "Favorilerden çıkar" : "Favorilere ekle"}
        >
          <Heart
            aria-hidden="true"
            className={`h-5 w-5 ${
              favorited ? "fill-rose-500 text-rose-500" : ""
            }`}
          />
        </Button>
      </div>
    </>
  );
}
