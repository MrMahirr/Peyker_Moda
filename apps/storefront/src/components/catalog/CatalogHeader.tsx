"use client";

import type * as React from "react";
import { motion } from "framer-motion";

import { AppImage } from "@/components/ui/app-image";

export interface CatalogHeaderProps {
  title: string;
  subtitle?: string;
  imageUrl?: string;
  icon?: React.ReactNode;
}

export function CatalogHeader({
  title,
  subtitle,
  imageUrl = "/peyker-moda-kapak1.png",
  icon,
}: CatalogHeaderProps) {
  return (
    <div className="relative flex h-[35vh] items-center justify-center overflow-hidden bg-stone-900">
      <AppImage
        src={imageUrl}
        alt=""
        aria-hidden="true"
        fill
        sizes="100vw"
        preload
        className="object-cover object-center opacity-40 transition-all duration-700"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-stone-900 to-transparent" />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 px-4 text-center text-white"
      >
        {icon && (
          <div
            aria-hidden="true"
            className="mb-4 flex items-center justify-center gap-2"
          >
            {icon}
          </div>
        )}
        <h1 className="mb-4 font-serif text-4xl font-bold md:text-6xl">
          {title}
        </h1>
        {subtitle && (
          <p className="mx-auto max-w-xl text-lg font-light text-stone-300 md:text-xl">
            {subtitle}
          </p>
        )}
      </motion.div>
    </div>
  );
}
