"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { AppImage } from "@/components/ui/app-image";

export interface ProductGalleryProps {
  images: string[];
  productName: string;
  discountPercent: number;
}

export function ProductGallery({
  images,
  productName,
  discountPercent,
}: ProductGalleryProps) {
  const [selectedImage, setSelectedImage] = useState(0);
  const activeImage = images[selectedImage];

  return (
    <div className="space-y-4">
      <motion.div
        key={selectedImage}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-stone-100"
      >
        {activeImage ? (
          <AppImage
            src={activeImage}
            alt={productName}
            fill
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="object-cover"
            preload
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-stone-500">
            Görsel Yok
          </div>
        )}
        {discountPercent > 0 && (
          <span className="absolute left-4 top-4 rounded-full bg-rose-500 px-3 py-1 text-sm font-medium text-white">
            %{discountPercent} İndirim
          </span>
        )}
      </motion.div>

      {images.length > 1 && (
        <div className="flex gap-3">
          {images.map((img, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`${productName} görsel ${idx + 1}`}
              aria-pressed={selectedImage === idx}
              onClick={() => setSelectedImage(idx)}
              className={`relative h-20 w-20 overflow-hidden rounded-lg border-2 transition-all ${
                selectedImage === idx
                  ? "border-amber-500"
                  : "border-transparent hover:border-stone-300"
              }`}
            >
              <AppImage
                src={img}
                alt=""
                fill
                sizes="80px"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
