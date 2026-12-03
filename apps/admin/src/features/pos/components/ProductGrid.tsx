import { useState, useEffect, useRef } from "react";
import { Search, Loader2, X } from "lucide-react";
import { usePos } from "@/context/PosContext";
import { toast } from "sonner";
import { posService, type PosProduct } from "../services/pos.service";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/utils/formatters";

interface PosCategory {
  name: string;
}

export const PosProductGrid = () => {
  const { addToCart, cart } = usePos();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [products, setProducts] = useState<PosProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeCategory, setActiveCategory] = useState("Hepsi");
  const [categories, setCategories] = useState<string[]>(["Hepsi"]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [productsData, categoriesData] = await Promise.all([
          posService.getProducts(),
          posService.getCategories(),
        ]);
        setProducts(productsData || []);
        const catNames = categoriesData?.map((c: PosCategory) => c.name) || [];
        setCategories(["Hepsi", ...catNames]);
      } catch (err) {
        console.error("POS products fetch error:", err);
        toast.error("Ürünler yüklenemedi");
      } finally {
        setLoading(false);
      }
    };
    void fetchData();
  }, []);

  const filteredProducts = products.filter((product) => {
    const matchesSearch =
      product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      product.sku?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      product.barcode?.includes(searchTerm);
    const matchesCategory =
      activeCategory === "Hepsi" || product.categoryName === activeCategory;
    return matchesSearch && matchesCategory;
  });

  const handleAddToCart = (product: PosProduct) => {
    if (product.stock <= 0) {
      toast.error("Bu ürün stokta yok!");
      return;
    }

    const existingQuantity =
      cart.find(
        (item) => item.variantId === product.id && item.lineType === "SALE",
      )?.quantity ?? 0;
    if (existingQuantity >= product.stock) {
      toast.warning(`Stok sınırı: ${product.stock}`);
      return;
    }

    addToCart({
      id: product.id,
      variantId: product.id,
      name: product.name,
      price: product.price,
      stock: product.stock,
      image: product.image,
    });
    toast.success(`${product.name} eklendi`, {
      duration: 1200,
      position: "top-center",
      className: "font-medium py-3 px-4 shadow-xl border-zinc-200",
    });
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 px-4">
        <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
        <p className="text-sm font-medium text-zinc-500">
          Ürünler Yükleniyor...
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-w-0 bg-zinc-50 overflow-hidden">
      {/* Search & Horizontally Scrollable Category Strip */}
      <div className="px-3.5 py-3.5 sm:px-5 sm:py-4 border-b border-zinc-200/80 bg-white space-y-3 shrink-0 min-w-0">
        <div className="relative w-full md:max-w-xl">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400"
          />
          <input
            ref={searchInputRef}
            type="search"
            placeholder="Ürün adı, barkod (F2) veya SKU ara..."
            aria-label="Ürün adı, barkod veya SKU ara"
            className="w-full h-11 pl-10 pr-11 bg-zinc-50 border border-zinc-200/80 rounded-xl text-base sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/50 text-zinc-900 placeholder:text-zinc-400 motion-safe:transition-all motion-safe:duration-150 shadow-xs [&::-webkit-search-cancel-button]:hidden"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={async (e) => {
              if (e.key === "Enter" && searchTerm.trim()) {
                const term = searchTerm.trim();
                // 1. Önce yüklenmiş ürünler içinde barkod veya SKU ile eşleşme ara
                let productMatch = products.find(
                  (p) => p.barcode === term || p.sku === term,
                );

                // 2. Eğer listede yoksa backend'den doğrudan barkod ile sorgula
                if (!productMatch) {
                  try {
                    const fetchedProduct =
                      await posService.getProductByBarcode(term);
                    if (fetchedProduct) {
                      productMatch = fetchedProduct;
                    }
                  } catch {
                    // Backend sorgusu başarısız olursa veya ürün yoksa sessizce devam et
                  }
                }

                // Eşleşen ürün bulunduysa sepete ekle ve arama kutusunu temizle
                if (productMatch) {
                  handleAddToCart(productMatch);
                  setSearchTerm("");
                }
              }
            }}
            autoFocus
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm("");
                searchInputRef.current?.focus();
              }}
              aria-label="Aramayı temizle"
              className="absolute right-0 top-1/2 -translate-y-1/2 h-11 w-11 min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200/60 motion-safe:transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Ürün kategorileri"
          className="flex items-center gap-2 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-w-0 -mx-3.5 px-3.5 scroll-px-3.5 sm:-mx-5 sm:px-5 sm:scroll-px-5 pb-0.5"
        >
          {categories.map((cat) => {
            const isActive = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveCategory(cat)}
                className={cn(
                  "snap-start shrink-0 min-h-11 min-w-11 px-3.5 py-2 rounded-xl text-[13px] font-semibold whitespace-nowrap border motion-safe:transition-all motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                  isActive
                    ? "bg-zinc-900 text-white border-zinc-900 shadow-xs"
                    : "bg-white text-zinc-600 border-zinc-200/80 hover:bg-zinc-50 hover:text-zinc-900 hover:border-zinc-300",
                )}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Product Grid */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-5 pb-28 md:pb-5">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4">
          {filteredProducts.map((product) => {
            const isOutOfStock = product.stock <= 0;
            const isLowStock = product.stock > 0 && product.stock <= 5;
            const inCartQuantity =
              cart.find(
                (item) =>
                  item.variantId === product.id && item.lineType === "SALE",
              )?.quantity ?? 0;

            return (
              <button
                key={product.id}
                type="button"
                disabled={isOutOfStock}
                onClick={() => handleAddToCart(product)}
                className={cn(
                  "group flex flex-col text-left bg-white border rounded-2xl overflow-hidden shadow-xs motion-safe:transition-all motion-safe:duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2",
                  isOutOfStock
                    ? "border-zinc-200/70 opacity-60 grayscale-[0.7] cursor-not-allowed"
                    : inCartQuantity > 0
                      ? "border-zinc-900/50 hover:shadow-md hover:border-zinc-900 active:scale-[0.98]"
                      : "border-zinc-200/80 hover:shadow-md hover:border-zinc-300 active:scale-[0.98]",
                )}
              >
                <div className="aspect-[4/5] w-full bg-zinc-100 relative overflow-hidden">
                  <img
                    src={product.image || "/peyker-moda-kapak3.png"}
                    alt={product.name}
                    loading="lazy"
                    className="w-full h-full object-cover motion-safe:group-hover:scale-105 motion-safe:transition-transform motion-safe:duration-300 ease-out"
                  />

                  {/* In-cart quantity badge */}
                  {inCartQuantity > 0 && (
                    <span
                      aria-label={`Sepette ${inCartQuantity} adet`}
                      className="absolute top-2 left-2 min-w-6 h-6 px-1.5 rounded-lg bg-zinc-900 text-white text-xs font-bold tabular-nums inline-flex items-center justify-center shadow-sm"
                    >
                      {inCartQuantity}
                    </span>
                  )}

                  {/* Stock Indicators */}
                  <div className="absolute top-2 right-2 flex flex-col gap-1 items-end">
                    {isOutOfStock ? (
                      <span className="bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wide shadow-xs">
                        Tükendi
                      </span>
                    ) : isLowStock ? (
                      <span className="bg-amber-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wide shadow-xs tabular-nums">
                        Son {product.stock}
                      </span>
                    ) : null}
                  </div>

                  {/* Desktop hover add indicator */}
                  {!isOutOfStock && (
                    <div className="hidden sm:flex absolute inset-x-2.5 bottom-2.5 translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 motion-safe:transition-all motion-safe:duration-200">
                      <span className="w-full bg-zinc-900/90 backdrop-blur-xs text-white text-xs font-bold py-2 rounded-xl text-center shadow-md">
                        Sepete Ekle
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-3 flex flex-col flex-1 justify-between gap-2 bg-white border-t border-zinc-100 w-full">
                  <h3 className="text-[13px] font-semibold text-zinc-800 line-clamp-2 leading-snug">
                    {product.name}
                  </h3>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-black text-zinc-900 tracking-tight tabular-nums">
                      {formatCurrency(product.price)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {filteredProducts.length === 0 && (
          <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center max-w-sm mx-auto px-4">
            <div className="w-14 h-14 bg-white border border-zinc-200/80 rounded-2xl flex items-center justify-center mb-3.5 shadow-xs">
              <Search className="w-6 h-6 text-zinc-400" />
            </div>
            <h3 className="text-zinc-900 font-bold mb-1">Ürün Bulunamadı</h3>
            <p className="text-zinc-500 text-sm font-medium">
              Arama kriterlerinize uygun bir ürün stokta yer almıyor.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
