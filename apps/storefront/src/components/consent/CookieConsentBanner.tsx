"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Cookie, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LEGAL_LINKS } from "@/lib/site/siteConfig";
import { useConsent } from "./ConsentProvider";
import { CookiePreferencesDialog } from "./CookiePreferencesDialog";

const PRIMARY_CHOICE_BUTTON_CLASS =
  "min-h-[44px] flex-1 border border-stone-900 bg-stone-900 px-4 text-sm font-medium text-white hover:bg-stone-800 focus-visible:ring-2 focus-visible:ring-amber-500 sm:flex-none";

export function CookieConsentBanner() {
  const {
    isBannerVisible,
    acceptAll,
    rejectOptional,
    openPreferences,
  } = useConsent();
  const prefersReducedMotion = useReducedMotion();
  const bannerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isBannerVisible) {
      document.body.style.paddingBottom = "";
      return;
    }

    const updateBodyPadding = () => {
      const height = bannerRef.current?.getBoundingClientRect().height ?? 0;
      document.body.style.paddingBottom =
        height > 0 ? `${Math.ceil(height)}px` : "";
    };

    updateBodyPadding();

    const element = bannerRef.current;
    let observer: ResizeObserver | null = null;
    if (element && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(updateBodyPadding);
      observer.observe(element);
    }

    window.addEventListener("resize", updateBodyPadding);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateBodyPadding);
      document.body.style.paddingBottom = "";
    };
  }, [isBannerVisible]);

  return (
    <>
      <div
        role={isBannerVisible ? "region" : undefined}
        aria-label={isBannerVisible ? "Çerez tercihleri bildirimi" : undefined}
        aria-live="polite"
        className="no-print"
      >
        <AnimatePresence>
          {isBannerVisible && (
            <motion.div
              ref={bannerRef}
              initial={
                prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 20 }
              }
              animate={{ opacity: 1, y: 0 }}
              exit={
                prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }
              }
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="fixed inset-x-0 bottom-0 z-40 p-2.5 sm:p-5"
            >
              <div className="mx-auto max-w-5xl rounded-2xl border border-stone-200/90 bg-white/95 p-3.5 shadow-2xl shadow-stone-900/15 backdrop-blur-md sm:p-6">
                <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between lg:gap-5">
                  <div className="flex items-start gap-3 lg:max-w-2xl">
                    <div className="mt-0.5 hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-stone-900 text-amber-400 sm:flex">
                      <Cookie className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="font-serif text-sm font-bold text-stone-900 sm:text-base">
                        Çerez Tercihleriniz
                      </h2>
                      <p className="text-xs leading-relaxed text-stone-600 sm:text-sm">
                        Sepet ve oturum gibi temel işlevler için zorunlu
                        tarayıcı depolama teknolojilerini kullanıyoruz. İsteğe
                        bağlı çerez tercihlerinizi belirleyebilir veya{" "}
                        <Link
                          href={LEGAL_LINKS.CEREZ_POLITIKASI}
                          className="rounded-sm font-medium text-amber-800 underline decoration-amber-500/70 underline-offset-4 hover:text-amber-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                        >
                          Çerez Politikamızı
                        </Link>{" "}
                        inceleyebilirsiniz.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:shrink-0">
                    <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2.5">
                      <Button
                        type="button"
                        onClick={rejectOptional}
                        className={PRIMARY_CHOICE_BUTTON_CLASS}
                      >
                        Yalnız zorunlu
                      </Button>
                      <Button
                        type="button"
                        onClick={acceptAll}
                        className={PRIMARY_CHOICE_BUTTON_CLASS}
                      >
                        Tümünü kabul et
                      </Button>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={openPreferences}
                      className="min-h-[40px] gap-1.5 px-3 text-xs font-medium text-stone-700 hover:bg-stone-100 hover:text-stone-950 focus-visible:ring-2 focus-visible:ring-amber-500 sm:min-h-[44px] sm:text-sm"
                    >
                      <SlidersHorizontal
                        className="h-4 w-4 text-amber-700"
                        aria-hidden="true"
                      />
                      Tercihleri yönet
                    </Button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <CookiePreferencesDialog />
    </>
  );
}
