import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Home, PackageSearch, Search, Sparkles } from "lucide-react";
import Footer from "@/components/layout/Footer";
import Header from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { BRAND_CONFIG, LEGAL_LINKS } from "@/lib/site/siteConfig";

export const metadata: Metadata = {
  title: `Sayfa bulunamadı | ${BRAND_CONFIG.name}`,
  description:
    "Aradığınız sayfa bulunamadı. Mağazamızda arama yapabilir veya yeni gelen koleksiyonlarımızı keşfedebilirsiniz.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-stone-50 font-sans text-stone-900 selection:bg-amber-200">
      <Header />

      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto flex flex-1 items-center justify-center px-4 pb-20 pt-32 outline-none md:px-8 md:pt-36"
      >
        <div className="w-full max-w-2xl rounded-3xl border border-stone-200/80 bg-white px-6 py-12 text-center shadow-sm sm:px-12 sm:py-16">
          <div className="mb-5 inline-flex items-center gap-3 text-xs font-semibold tracking-[0.28em] text-amber-700 uppercase">
            <span className="h-px w-8 bg-amber-400" aria-hidden="true" />
            <span>404</span>
            <span className="h-px w-8 bg-amber-400" aria-hidden="true" />
          </div>

          <h1 className="font-serif text-3xl font-bold tracking-tight text-stone-900 sm:text-4xl md:text-5xl">
            Aradığınız sayfayı bulamadık
          </h1>

          <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-stone-600 sm:text-base">
            Bağlantı güncellenmiş, ürün satıştan kaldırılmış veya adres hatalı
            yazılmış olabilir. Aşağıdan ürün arayabilir ya da mağazamızı
            keşfetmeye devam edebilirsiniz.
          </p>

          <form
            action="/ara"
            method="get"
            role="search"
            className="mx-auto mt-8 flex max-w-lg flex-col gap-2.5 sm:flex-row"
          >
            <label htmlFor="not-found-search" className="sr-only">
              Mağazada ürün ara
            </label>
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
                aria-hidden="true"
              />
              <input
                id="not-found-search"
                name="q"
                type="search"
                placeholder="Elbise, kaban, aksesuar ara..."
                className="h-12 w-full rounded-xl border border-stone-200 bg-stone-50 pl-11 pr-4 text-sm text-stone-900 placeholder:text-stone-500 transition-colors focus:border-amber-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/25"
              />
            </div>
            <Button
              type="submit"
              className="min-h-[48px] shrink-0 gap-2 rounded-xl bg-stone-900 px-6 text-sm font-medium text-white hover:bg-amber-600"
            >
              <span>Ara</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>

          <nav
            aria-label="Hızlı bağlantılar"
            className="mt-8 flex flex-wrap items-center justify-center gap-3 border-t border-stone-100 pt-8"
          >
            <Button
              asChild
              variant="outline"
              className="min-h-[44px] gap-2 border-stone-300 bg-white text-stone-800 hover:border-amber-500 hover:bg-amber-50/40 hover:text-stone-950"
            >
              <Link href="/">
                <Home className="h-4 w-4 text-amber-700" aria-hidden="true" />
                <span>Ana Sayfa</span>
              </Link>
            </Button>

            <Button
              asChild
              variant="outline"
              className="min-h-[44px] gap-2 border-stone-300 bg-white text-stone-800 hover:border-amber-500 hover:bg-amber-50/40 hover:text-stone-950"
            >
              <Link href="/koleksiyonlar/yeni-gelenler">
                <Sparkles
                  className="h-4 w-4 text-amber-700"
                  aria-hidden="true"
                />
                <span>Yeni Gelenler</span>
              </Link>
            </Button>

            <Button
              asChild
              variant="outline"
              className="min-h-[44px] gap-2 border-stone-300 bg-white text-stone-800 hover:border-amber-500 hover:bg-amber-50/40 hover:text-stone-950"
            >
              <Link href={LEGAL_LINKS.SIPARIS_TAKIP}>
                <PackageSearch
                  className="h-4 w-4 text-amber-700"
                  aria-hidden="true"
                />
                <span>Sipariş Takibi</span>
              </Link>
            </Button>
          </nav>
        </div>
      </main>

      <Footer />
    </div>
  );
}
