"use client";

import { AppImage } from "@/components/ui/app-image";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { ArrowDown, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";

const MARQUEE_VARIANTS: Variants = {
  animate: {
    x: ["0%", "-50%"],
    transition: {
      x: {
        repeat: Infinity,
        repeatType: "loop",
        duration: 24,
        ease: "linear",
      },
    },
  },
};

const MARQUEE_REPEAT_COUNT = 6;

export function NewArrivalsHero() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <>
      <div className="relative flex h-screen w-full flex-col overflow-hidden bg-[#FDFBF7] md:flex-row">
        {/* Sol Taraf: Metin ve Başlık */}
        <div className="relative z-10 flex h-full w-full flex-col justify-center px-8 pt-20 md:w-1/2 md:px-20">
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8 }}
          >
            <div className="mb-4 flex items-center gap-2">
              <span className="h-[1px] w-12 bg-amber-500" />
              <span className="text-xs font-bold uppercase tracking-widest text-amber-600">
                2025 Koleksiyonu
              </span>
            </div>

            <h1 className="mb-6 font-serif text-6xl font-bold leading-[0.9] text-stone-900 md:text-8xl">
              YENİ <br />
              <span className="font-light italic text-stone-500">GELENLER</span>
            </h1>

            <p className="mb-8 max-w-md text-lg font-light leading-relaxed text-stone-600">
              Podyumlardan sokağa taşınan en taze trendler. Bu hafta dolabınıza
              modern bir dokunuş yapın.
            </p>

            <Button
              asChild
              className="min-h-[44px] w-fit rounded-none bg-stone-900 px-10 py-6 text-lg text-white transition-colors hover:bg-amber-600"
            >
              <a href="#yeni-gelenler-urunler">Koleksiyonu Keşfet</a>
            </Button>
          </motion.div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-20 -left-20 h-64 w-64 rounded-full bg-amber-200/20 blur-3xl"
          />
        </div>

        {/* Sağ Taraf: Büyük Görsel */}
        <div className="relative h-[50vh] w-full md:h-full md:w-1/2">
          <AppImage
            src="/peyker-moda-kapak1.png"
            alt="Yeni sezon moda koleksiyonu"
            fill
            sizes="(min-width: 768px) 50vw, 100vw"
            className="object-cover"
            preload
          />
          <div className="absolute inset-0 bg-gradient-to-l from-transparent to-[#FDFBF7]/20 md:to-[#FDFBF7]" />
        </div>

        {/* Scroll Indicator */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: [0, 10, 0] }}
          transition={{ delay: 1, duration: 2, repeat: Infinity }}
          className="absolute bottom-8 left-1/2 z-20 hidden -translate-x-1/2 flex-col items-center gap-2 text-stone-500 md:left-20 md:flex md:translate-x-0"
        >
          <span className="writing-mode-vertical text-xs uppercase tracking-widest">
            Aşağı Kaydır
          </span>
          <ArrowDown className="h-4 w-4" aria-hidden="true" />
        </motion.div>
      </div>

      {/* Marquee */}
      <div className="relative z-20 overflow-hidden border-y border-amber-600 bg-amber-500 py-3">
        <motion.div
          className="flex w-max whitespace-nowrap"
          variants={MARQUEE_VARIANTS}
          animate={prefersReducedMotion ? undefined : "animate"}
        >
          {[0, 1].map((copyIndex) => (
            <div
              key={copyIndex}
              aria-hidden={copyIndex === 1 ? true : undefined}
              className="flex shrink-0 items-center"
            >
              {Array.from({ length: MARQUEE_REPEAT_COUNT }).map((_, i) => (
                <div
                  key={`${copyIndex}-${i}`}
                  className="mx-4 flex items-center gap-8 text-sm font-bold uppercase tracking-widest text-white"
                >
                  <span>Yeni Sezon</span>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Ücretsiz Kargo</span>
                  <span
                    className="h-2 w-2 rounded-full bg-white"
                    aria-hidden="true"
                  />
                  <span>Şimdi Keşfet</span>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </div>
              ))}
            </div>
          ))}
        </motion.div>
      </div>
    </>
  );
}
