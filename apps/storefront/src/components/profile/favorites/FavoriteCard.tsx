"use client";

import type * as React from "react";
import { AppImage } from "@/components/ui/app-image";
import Link from "next/link";
import { motion } from "framer-motion";
import { ShoppingBag, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { calculateDiscount, formatPrice } from "@/lib/utils";
import { FavoriteItem } from "./types";

interface FavoriteCardProps {
  item: FavoriteItem;
  onAddToCart: (item: FavoriteItem) => void;
  onRemove: (item: FavoriteItem) => void;
  removeButtonRef?: React.Ref<HTMLButtonElement>;
}

export function FavoriteCard({
  item,
  onAddToCart,
  onRemove,
  removeButtonRef,
}: FavoriteCardProps) {
  const hasDiscount =
    item.compareAtPrice !== undefined && item.compareAtPrice > item.price;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="bg-white rounded-xl overflow-hidden shadow-sm border border-stone-100 group"
    >
      <Link href={`/urun/${item.slug}`}>
        <div className="relative aspect-[3/4] bg-stone-100">
          <AppImage
            src={item.image}
            alt={item.name}
            fill
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
          {hasDiscount && (
            <span className="absolute top-3 left-3 bg-rose-500 text-white text-xs px-2 py-1 rounded">
              %{calculateDiscount(item.price, item.compareAtPrice!)} İndirim
            </span>
          )}
          {!item.inStock && (
            <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
              <span className="bg-white text-stone-900 px-4 py-2 rounded-lg font-medium">
                Tükendi
              </span>
            </div>
          )}
        </div>
      </Link>

      <div className="p-4">
        <p className="text-xs text-stone-500 uppercase tracking-wide mb-1">
          {item.category}
        </p>
        <Link href={`/urun/${item.slug}`}>
          <h3 className="font-medium text-stone-900 mb-2 line-clamp-2 hover:text-amber-600 transition-colors">
            {item.name}
          </h3>
        </Link>
        <div className="flex items-center gap-2 mb-4">
          <span className="font-semibold text-lg text-stone-900">
            {formatPrice(item.price)}
          </span>
          {hasDiscount && (
            <span className="text-sm text-stone-500 line-through">
              {formatPrice(item.compareAtPrice!)}
            </span>
          )}
        </div>

        <div className="flex gap-2">
          <Button
            className="min-h-11 flex-1 bg-stone-900 hover:bg-amber-600 text-white"
            onClick={() => onAddToCart(item)}
            disabled={!item.inStock}
          >
            <ShoppingBag className="w-4 h-4 mr-2" aria-hidden="true" />
            Sepete Ekle
          </Button>
          <Button
            ref={removeButtonRef}
            type="button"
            variant="outline"
            size="icon"
            className="h-11 w-11 border-stone-200 text-rose-600 hover:bg-rose-50 hover:border-rose-200"
            onClick={() => onRemove(item)}
            aria-label={`${item.name} favorilerden kaldır`}
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
