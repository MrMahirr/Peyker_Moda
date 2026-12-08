"use client";

import { motion } from "framer-motion";
import { Trophy } from "lucide-react";

import type { CatalogPageHeaderData } from "../types";

export interface BestSellersHeroProps {
  headerData: CatalogPageHeaderData | null;
}

export function BestSellersHero({ headerData }: BestSellersHeroProps) {
  return (
    <div className="relative flex h-[50vh] items-center justify-center overflow-hidden bg-[#1a1a1a]">
      <div
        className="absolute inset-0 bg-cover bg-center opacity-40 grayscale transition-all duration-700"
        style={{
          backgroundImage: `url('${headerData?.imageUrl || "/peyker-moda-kapak1.png"}')`,
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#1a1a1a] via-transparent to-transparent" />

      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.8 }}
        className="relative z-10 mt-12 px-4 text-center text-white"
      >
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-amber-500/50 bg-amber-500/10 px-4 py-1.5 text-sm font-bold tracking-widest text-amber-400 backdrop-blur-md">
          <Trophy className="h-4 w-4" aria-hidden="true" /> EN ÇOK TERCİH
          EDİLENLER
        </div>

        <h1 className="mb-4 font-serif text-5xl font-bold md:text-7xl">
          <span className="bg-gradient-to-r from-amber-200 to-amber-500 bg-clip-text text-transparent">
            {headerData?.title || "Sezonun İkonları"}
          </span>
        </h1>
        <p className="mx-auto max-w-lg text-lg font-light text-stone-300 md:text-xl">
          {headerData?.subtitle || "En çok tercih edilen favori parçalar."}
        </p>
      </motion.div>
    </div>
  );
}
