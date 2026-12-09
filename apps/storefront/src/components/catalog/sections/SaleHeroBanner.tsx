"use client";

import { motion } from "framer-motion";
import { Percent, Tag } from "lucide-react";

import { AppImage } from "@/components/ui/app-image";
import type { CatalogPageHeaderData } from "../types";

export interface SaleHeroBannerProps {
  headerData: CatalogPageHeaderData | null;
}

export function SaleHeroBanner({ headerData }: SaleHeroBannerProps) {
  return (
    <div className="relative flex h-[40vh] items-center justify-center overflow-hidden bg-gradient-to-br from-rose-600 to-amber-500 transition-all duration-700">
      {headerData?.imageUrl && (
        <AppImage
          src={headerData.imageUrl}
          alt=""
          aria-hidden="true"
          fill
          sizes="100vw"
          preload
          className="object-cover object-center transition-all duration-700"
        />
      )}
      <div className="absolute inset-0 bg-stone-900/30" />
      <div aria-hidden="true" className="absolute inset-0 opacity-20">
        <div className="absolute left-10 top-10 text-9xl font-bold text-white/30">
          %
        </div>
        <div className="absolute bottom-10 right-10 text-9xl font-bold text-white/30">
          %
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="relative z-10 px-4 text-center text-white"
      >
        <div
          aria-hidden="true"
          className="mb-4 flex items-center justify-center gap-3"
        >
          <Tag className="h-8 w-8" />
          <Percent className="h-8 w-8" />
        </div>
        <h1 className="mb-4 font-serif text-4xl font-bold md:text-6xl">
          {headerData?.title || "Sezon İndirimleri"}
        </h1>
        <p className="mx-auto max-w-xl text-lg font-light text-white/90 md:text-xl">
          {headerData?.subtitle ||
            "%50'ye varan indirimlerle favori parçalarınızı yakalayın!"}
        </p>
      </motion.div>
    </div>
  );
}
