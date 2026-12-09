"use client";

import { AppImage } from "@/components/ui/app-image";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "framer-motion";
import { ShoppingBag, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog";
import { useRestoreFocus } from "@/hooks/useRestoreFocus";
import { UNAVAILABLE_COMBINATION_MESSAGE } from "@/lib/cart/availability";
import { formatPrice } from "@/lib/utils";

import { ProductCardProduct } from "./types";
import { QuantitySelector } from "./QuantitySelector";
import { VariantOptionGroup } from "./VariantOptionGroup";

type VariantPickerModalProps = {
  isOpen?: boolean;
  product: ProductCardProduct;
  selectedSize: string;
  selectedColor: string;
  quantity: number;
  availableSizes: string[];
  availableColors: string[];
  currentPrice: number;
  currentStock: number;
  maxQuantity: number;
  canAddToCart: boolean;
  statusMessage: string | null;
  onClose: () => void;
  onSizeSelect: (size: string) => void;
  onColorSelect: (color: string) => void;
  isSizeAvailable: (size: string) => boolean;
  isColorAvailable: (color: string) => boolean;
  onDecreaseQuantity: () => void;
  onIncreaseQuantity: () => void;
  onAddToCart: () => void;
};

export function VariantPickerModal({
  isOpen = true,
  product,
  selectedSize,
  selectedColor,
  quantity,
  availableSizes,
  availableColors,
  currentPrice,
  currentStock,
  maxQuantity,
  canAddToCart,
  statusMessage,
  onClose,
  onSizeSelect,
  onColorSelect,
  isSizeAvailable,
  isColorAvailable,
  onDecreaseQuantity,
  onIncreaseQuantity,
  onAddToCart,
}: VariantPickerModalProps) {
  const { onOpenAutoFocus, onCloseAutoFocus } = useRestoreFocus();

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <AnimatePresence>
        {isOpen && (
          <DialogPortal key={`variant-picker-portal-${product.id}`} forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-sm"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              />
            </DialogPrimitive.Overlay>
            <DialogPrimitive.Content
              forceMount
              aria-modal="true"
              onOpenAutoFocus={onOpenAutoFocus}
              onCloseAutoFocus={onCloseAutoFocus}
              className="fixed top-1/2 left-1/2 z-50 w-full max-w-[min(32rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 focus:outline-none"
            >
              <motion.div
                className="max-h-[90vh] w-full overflow-y-auto rounded-xl bg-white shadow-2xl"
                initial={{ opacity: 0, y: 24, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 16, scale: 0.98 }}
              >
                <div className="flex items-start justify-between gap-4 border-b border-stone-100 bg-stone-50 px-5 py-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                      Seçenekleri Belirle
                    </p>
                    <DialogTitle className="mt-1 font-serif text-xl font-bold text-stone-900">
                      {product.name}
                    </DialogTitle>
                    <DialogDescription className="sr-only">
                      {product.name} için beden, renk ve adet seçin.
                    </DialogDescription>
                  </div>
                  <DialogClose asChild>
                    <button
                      type="button"
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-stone-500 transition-colors hover:bg-white hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                      aria-label="Seçenek penceresini kapat"
                    >
                      <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </DialogClose>
                </div>

                <div className="grid gap-5 p-5 sm:grid-cols-[120px_1fr]">
                  <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-stone-100">
                    <AppImage
                      src={product.image}
                      alt={product.name}
                      fill
                      sizes="(min-width: 640px) 120px, 100vw"
                      className="object-cover"
                    />
                  </div>

                  <div className="space-y-5">
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-xl font-bold text-stone-900">
                          {formatPrice(currentPrice)}
                        </span>
                        {product.oldPrice && (
                          <span className="text-sm text-stone-500 line-through">
                            {formatPrice(product.oldPrice)}
                          </span>
                        )}
                      </div>
                      <p
                        className={`mt-1 text-xs font-medium ${
                          canAddToCart ? "text-emerald-700" : "text-rose-600"
                        }`}
                      >
                        {canAddToCart
                          ? `${currentStock} adet stokta`
                          : statusMessage || UNAVAILABLE_COMBINATION_MESSAGE}
                      </p>
                    </div>

                    <VariantOptionGroup
                      label="Beden"
                      options={availableSizes}
                      selectedValue={selectedSize}
                      isAvailable={isSizeAvailable}
                      onSelect={onSizeSelect}
                    />

                    <VariantOptionGroup
                      label="Renk"
                      options={availableColors}
                      selectedValue={selectedColor}
                      isAvailable={isColorAvailable}
                      onSelect={onColorSelect}
                    />

                    <QuantitySelector
                      quantity={quantity}
                      maxQuantity={maxQuantity}
                      disabled={!canAddToCart}
                      onDecrease={onDecreaseQuantity}
                      onIncrease={onIncreaseQuantity}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-3 border-t border-stone-100 px-5 py-4 sm:flex-row sm:justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 border-stone-200"
                    onClick={onClose}
                  >
                    Vazgeç
                  </Button>
                  <Button
                    type="button"
                    className="min-h-11 bg-stone-900 text-white hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
                    onClick={onAddToCart}
                    disabled={!canAddToCart || currentStock <= 0}
                  >
                    <ShoppingBag className="mr-2 h-4 w-4" aria-hidden="true" />
                    {canAddToCart
                      ? "Sepete Ekle"
                      : statusMessage || UNAVAILABLE_COMBINATION_MESSAGE}
                  </Button>
                </div>
              </motion.div>
            </DialogPrimitive.Content>
          </DialogPortal>
        )}
      </AnimatePresence>
    </Dialog>
  );
}
