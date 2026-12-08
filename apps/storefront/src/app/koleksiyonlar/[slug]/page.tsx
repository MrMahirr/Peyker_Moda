"use client";

import { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowDown, ArrowRight, Sparkles } from 'lucide-react';
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { EmptyState, ProductGridSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { storeApi, CollectionData } from "@/lib/api";
import { slideInUp, formatPrice, resolveProductImages } from "@/lib/utils";

export default function DynamicCollectionPage() {
  const params = useParams();
  const slug = params.slug as string;

  const [collection, setCollection] = useState<CollectionData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (slug) {
      fetchCollectionData();
    }
  }, [slug]);

  const fetchCollectionData = async () => {
    setLoading(true);
    try {
      const data = await storeApi.getCollectionBySlug(slug);
      setCollection(data);
    } catch (error) {
      console.error('Failed to fetch collection metadata:', error);
    } finally {
      setLoading(false);
    }
  };

  const products = collection?.products || [];

  if (loading) {
    return (
      <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
        <Header />
        <main
          id="main-content"
          tabIndex={-1}
          className="container mx-auto px-4 pb-20 pt-32 outline-none md:px-8"
        >
          <div
            aria-hidden="true"
            className="mb-12 h-48 rounded-2xl bg-stone-200/70 motion-safe:animate-pulse md:h-64"
          />
          <ProductGridSkeleton
            count={4}
            gridClassName="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4"
          />
        </main>
        <Footer />
      </div>
    );
  }

  if (!collection) {
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="min-h-screen flex items-center justify-center bg-stone-50 text-stone-900 outline-none"
      >
        <div className="text-center">
          <h1 className="text-4xl font-serif mb-4">Koleksiyon Bulunamadı</h1>
          <Link href="/">
            <Button>Anasayfaya Dön</Button>
          </Link>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F5F2] font-sans text-stone-900 selection:bg-stone-300">
      <Header />

      <main id="main-content" tabIndex={-1} className="outline-none">
        {/* --- DYNAMIC HERO SECTION --- */}
      <div className="relative h-screen w-full flex items-center justify-center overflow-hidden">
        <div className="absolute inset-0">
          <Image
            src={collection.coverImage}
            alt={collection.title}
            fill
            className="object-cover brightness-[0.6]"
            priority
          />
        </div>

        <div className="absolute top-1/4 right-1/4 opacity-10">
          <Sparkles className="w-64 h-64 text-white motion-safe:animate-pulse duration-[3s]" />
        </div>

        <motion.div
          initial="hidden"
          animate="visible"
          variants={slideInUp}
          className="relative z-10 text-center text-white px-4 max-w-4xl"
        >
          <span className="block text-sm md:text-base tracking-[0.3em] uppercase mb-4 text-stone-300 border-b border-stone-500 w-fit mx-auto pb-2">
            Peyker Moda Sunar
          </span>
          <h1 className="text-6xl md:text-9xl font-serif font-bold mb-6 drop-shadow-lg leading-tight">
            {collection.title}
          </h1>
          <div className="motion-safe:animate-bounce mt-10">
            <ArrowDown className="w-8 h-8 mx-auto text-white/50" />
          </div>
        </motion.div>
      </div>

      {/* --- EDITORIAL INTRO --- */}
        <section className="py-24 px-4 md:px-8 max-w-4xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
          >
            <h2 className="text-4xl font-serif italic text-stone-800 mb-6">
              &quot; {collection.description} &quot;
            </h2>
            <div className={`w-24 h-1 ${collection.accentColor} mx-auto rounded-full`} />
          </motion.div>
        </section>

        {/* --- PRODUCT LOOKBOOK --- */}
        <section className="container mx-auto px-4 md:px-8 pb-32">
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
                className={`flex flex-col md:flex-row items-center gap-8 md:gap-20 mb-24 ${index % 2 !== 0 ? "md:flex-row-reverse" : ""}`}
              >
                {/* Görsel */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true, margin: "-100px" }}
                  transition={{ duration: 0.8 }}
                  className="w-full md:w-1/2 relative h-[600px] md:h-[800px] group overflow-hidden shadow-xl"
                >
                  <Image
                    src={resolveProductImages(product.images)[0] || '/placeholder.svg'}
                    alt={product.name}
                    fill
                    className="object-cover transition-transform duration-[1.5s] group-hover:scale-110"
                  />
                  <div className="absolute top-6 left-6 text-white/80 font-serif text-6xl md:text-8xl opacity-50 z-10">
                    {(index + 1).toString().padStart(2, "0")}
                  </div>
                </motion.div>

                {/* İçerik */}
                <motion.div
                  initial={{ opacity: 0, x: index % 2 === 0 ? 50 : -50 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, margin: "-100px" }}
                  transition={{ duration: 0.8, delay: 0.2 }}
                  className="w-full md:w-1/2 md:px-12 text-center md:text-left"
                >
                  <span className="text-stone-500 font-bold tracking-widest text-sm uppercase mb-2 block">
                    {product.category?.name || 'Giyim'}
                  </span>
                  <h3 className="text-4xl md:text-5xl font-serif font-bold text-stone-900 mb-6">
                    {product.name}
                  </h3>
                  <p className="text-stone-600 text-lg leading-relaxed mb-8 max-w-md mx-auto md:mx-0">
                    {product.description || 'Kaliteli malzemelerden üretilmiş, şık ve rahat tasarım.'}
                  </p>
                  <div className="flex items-center justify-center md:justify-start gap-6">
                    <span className="text-2xl font-semibold text-stone-900">
                      {formatPrice(product.price)}
                    </span>
                    <Link href={`/urun/${product.slug}`}>
                      <Button className="bg-stone-900 text-white rounded-none px-8 py-6 hover:bg-stone-700 transition-colors group">
                        Ürünü İncele
                        <ArrowRight className="ml-2 w-4 h-4 transition-transform group-hover:translate-x-1" />
                      </Button>
                    </Link>
                  </div>
                </motion.div>
              </div>
            ))
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
}
