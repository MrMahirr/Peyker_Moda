"use client";

import { AppImage } from "@/components/ui/app-image";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowDown, ArrowRight, Sparkles } from "lucide-react";

import {
  EmptyState,
  ErrorState,
  ProductGridSkeleton,
} from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import type { CollectionData } from "@/lib/api";
import { formatPrice, resolveProductImages, slideInUp } from "@/lib/utils";

export interface CollectionLookbookViewProps {
  collection: CollectionData | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function CollectionLookbookView({
  collection,
  loading,
  error,
  onRetry,
}: CollectionLookbookViewProps) {
  if (loading) {
    return (
      <div className="container mx-auto px-4 pb-20 pt-32 md:px-8">
        <div
          aria-hidden="true"
          className="mb-12 h-48 rounded-2xl bg-stone-200/70 motion-safe:animate-pulse md:h-64"
        />
        <ProductGridSkeleton
          count={4}
          gridClassName="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4"
        />
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto px-4 pb-20 pt-32 md:px-8">
        <ErrorState message={error} onRetry={onRetry} />
      </div>
    );
  }

  if (!collection) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4 text-center">
        <div>
          <h1 className="mb-4 font-serif text-4xl">Koleksiyon Bulunamadı</h1>
          <Button asChild className="min-h-[44px]">
            <Link href="/">Anasayfaya Dön</Link>
          </Button>
        </div>
      </div>
    );
  }

  const products = collection.products || [];

  return (
    <>
      {/* Dynamic Hero Section */}
      <div className="relative flex h-screen w-full items-center justify-center overflow-hidden">
        <div className="absolute inset-0">
          <AppImage
            src={collection.coverImage}
            alt={collection.title}
            fill
            sizes="100vw"
            className="object-cover brightness-[0.6]"
            preload
          />
        </div>

        <div aria-hidden="true" className="absolute right-1/4 top-1/4 opacity-10">
          <Sparkles className="h-64 w-64 text-white duration-[3s] motion-safe:animate-pulse" />
        </div>

        <motion.div
          initial="hidden"
          animate="visible"
          variants={slideInUp}
          className="relative z-10 max-w-4xl px-4 text-center text-white"
        >
          <span className="mx-auto mb-4 block w-fit border-b border-stone-500 pb-2 text-sm uppercase tracking-[0.3em] text-stone-300 md:text-base">
            Peyker Moda Sunar
          </span>
          <h1 className="mb-6 font-serif text-6xl font-bold leading-tight drop-shadow-lg md:text-9xl">
            {collection.title}
          </h1>
          <div className="mt-10 motion-safe:animate-bounce">
            <ArrowDown
              className="mx-auto h-8 w-8 text-white/50"
              aria-hidden="true"
            />
          </div>
        </motion.div>
      </div>

      {/* Editorial Intro */}
      <section className="mx-auto max-w-4xl px-4 py-24 text-center md:px-8">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
        >
          <h2 className="mb-6 font-serif text-4xl italic text-stone-800">
            &quot; {collection.description} &quot;
          </h2>
          <div
            className={`mx-auto h-1 w-24 rounded-full ${collection.accentColor}`}
          />
        </motion.div>
      </section>

      {/* Product Lookbook */}
      <section className="container mx-auto px-4 pb-32 md:px-8">
        {products.length === 0 ? (
          <EmptyState
            variant="card"
            icon={<Sparkles className="h-7 w-7 text-stone-400" />}
            title="Bu koleksiyonda henüz ürün bulunmuyor"
            description="Yeni parçalar eklendiğinde burada listelenecektir."
            action={
              <Button
                asChild
                className="min-h-[44px] bg-stone-900 text-white hover:bg-amber-600"
              >
                <Link href="/koleksiyonlar/yeni-gelenler">
                  Yeni Gelenleri Keşfet
                </Link>
              </Button>
            }
          />
        ) : (
          products.map((product, index) => (
            <div
              key={product.id}
              className={`mb-24 flex flex-col items-center gap-8 md:flex-row md:gap-20 ${index % 2 !== 0 ? "md:flex-row-reverse" : ""}`}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true, margin: "-100px" }}
                transition={{ duration: 0.8 }}
                className="group relative h-[600px] w-full overflow-hidden shadow-xl md:h-[800px] md:w-1/2"
              >
                <AppImage
                  src={
                    resolveProductImages(product.images)[0] ||
                    "/placeholder.svg"
                  }
                  alt={product.name}
                  fill
                  sizes="(min-width: 768px) 50vw, 100vw"
                  className="object-cover transition-transform duration-[1.5s] group-hover:scale-110"
                />
                <div
                  aria-hidden="true"
                  className="absolute left-6 top-6 z-10 font-serif text-6xl text-white/80 opacity-50 md:text-8xl"
                >
                  {(index + 1).toString().padStart(2, "0")}
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, x: index % 2 === 0 ? 50 : -50 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: "-100px" }}
                transition={{ duration: 0.8, delay: 0.2 }}
                className="w-full text-center md:w-1/2 md:px-12 md:text-left"
              >
                <span className="mb-2 block text-sm font-bold uppercase tracking-widest text-stone-500">
                  {product.category?.name || "Giyim"}
                </span>
                <h3 className="mb-6 font-serif text-4xl font-bold text-stone-900 md:text-5xl">
                  {product.name}
                </h3>
                <p className="mx-auto mb-8 max-w-md text-lg leading-relaxed text-stone-600 md:mx-0">
                  {product.description ||
                    "Kaliteli malzemelerden üretilmiş, şık ve rahat tasarım."}
                </p>
                <div className="flex items-center justify-center gap-6 md:justify-start">
                  <span className="text-2xl font-semibold text-stone-900">
                    {formatPrice(product.price)}
                  </span>
                  <Button
                    asChild
                    className="group min-h-[44px] rounded-none bg-stone-900 px-8 py-6 text-white transition-colors hover:bg-stone-700"
                  >
                    <Link href={`/urun/${product.slug}`}>
                      Ürünü İncele
                      <ArrowRight
                        className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </Link>
                  </Button>
                </div>
              </motion.div>
            </div>
          ))
        )}
      </section>
    </>
  );
}
