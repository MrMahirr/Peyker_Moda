import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, Search, ChevronDown, ChevronUp } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { CollectionLink } from "./types";

interface MobileNavigationProps {
  collections: CollectionLink[];
  shouldApplyScrolledStyle: boolean;
  hasSaleProducts?: boolean;
  onSearchClick: () => void;
}

export function MobileNavigation({
  collections,
  shouldApplyScrolledStyle,
  hasSaleProducts = false,
  onSearchClick,
}: MobileNavigationProps) {
  const pathname = usePathname();
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const [isCollectionsOpen, setIsCollectionsOpen] = useState(false);

  // Route değişince menüyü kapat (bkz. useHeaderState'teki aynı desen).
  if (openedAt !== null && openedAt !== pathname) {
    setOpenedAt(null);
  }
  const isOpen = openedAt === pathname;

  const closeMenu = () => {
    setOpenedAt(null);
  };

  return (
    <div className="-ml-2 flex items-center md:hidden">
      <Sheet
        open={isOpen}
        onOpenChange={(open) => setOpenedAt(open ? pathname : null)}
      >
        <SheetTrigger asChild>
          <button
            type="button"
            className={`inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-md transition-colors hover:text-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
              shouldApplyScrolledStyle ? "text-stone-900" : "text-white"
            }`}
            aria-label="Mobil menü"
          >
            <Menu className="h-6 w-6" aria-hidden="true" />
          </button>
        </SheetTrigger>

        <SheetContent side="left" className="w-[300px] sm:w-[350px] p-0 flex flex-col bg-white/40 backdrop-blur-xl border-r-white/20 shadow-2xl">
          <SheetHeader className="p-6 border-b border-stone-200/50 text-left">
            <SheetTitle className="text-xl font-bold tracking-tight text-stone-800">Menü</SheetTitle>
          </SheetHeader>

          <div className="flex flex-col p-4 overflow-y-auto flex-1">
            <nav aria-label="Mobil menü" className="flex flex-col gap-2">
              <Link
                href="/"
                className="py-3 px-4 text-base font-medium text-stone-800 rounded-md hover:bg-stone-900/5 transition-colors"
                onClick={closeMenu}
              >
                Ana Sayfa
              </Link>

              {/* Koleksiyonlar Akordiyonu */}
              <div className="flex flex-col">
                <button
                  type="button"
                  aria-expanded={isCollectionsOpen}
                  className="py-3 px-4 text-base font-medium text-stone-800 rounded-md hover:bg-stone-900/5 transition-colors flex justify-between items-center"
                  onClick={() => setIsCollectionsOpen(!isCollectionsOpen)}
                >
                  Koleksiyonlar
                  {isCollectionsOpen ? (
                    <ChevronUp className="w-4 h-4 opacity-70" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4 opacity-70" aria-hidden="true" />
                  )}
                </button>

                {isCollectionsOpen && (
                  <div className="flex flex-col ml-4 border-l-2 border-stone-900/10 pl-2 mt-1 mb-2 space-y-1">
                    <Link
                      href="/koleksiyonlar/cok-satanlar"
                      className="py-2 px-4 text-sm font-semibold text-amber-600 rounded-md hover:bg-stone-900/5 transition-colors"
                      onClick={closeMenu}
                    >
                      Çok Satanlar
                    </Link>
                    {collections.map((collection) => (
                      <Link
                        key={collection.slug}
                        href={collection.href}
                        className="py-2 px-4 text-sm text-stone-700 rounded-md hover:bg-stone-900/5 transition-colors"
                        onClick={closeMenu}
                      >
                        {collection.title}
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <Link
                href="/giyim"
                className="py-3 px-4 text-base font-medium text-stone-800 rounded-md hover:bg-stone-900/5 transition-colors"
                onClick={closeMenu}
              >
                Giyim
              </Link>

              <Link
                href="/aksesuar"
                className="py-3 px-4 text-base font-medium text-stone-800 rounded-md hover:bg-stone-900/5 transition-colors"
                onClick={closeMenu}
              >
                Aksesuar
              </Link>

              {hasSaleProducts && (
                <Link
                  href="/indirim"
                  className="py-3 px-4 text-base font-semibold text-rose-600 rounded-md hover:bg-rose-500/10 transition-colors"
                  onClick={closeMenu}
                >
                  İndirim
                </Link>
              )}
            </nav>
          </div>
        </SheetContent>
      </Sheet>

      <button
        type="button"
        onClick={onSearchClick}
        className={`inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-md transition-colors hover:text-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:hidden ${
          shouldApplyScrolledStyle ? "text-stone-900" : "text-white"
        }`}
        aria-label="Arama aç"
      >
        <Search className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
}
