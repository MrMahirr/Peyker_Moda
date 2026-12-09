"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useParams } from "next/navigation";
import { AppImage } from "@/components/ui/app-image";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ShoppingBag,
  Heart,
  ChevronLeft,
  Loader2,
  Minus,
  Plus,
  Shield,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { ProductPriceDisplay } from "@/components/shop/ProductPriceDisplay";
import { ProductShippingBadge } from "@/components/shop/ProductShippingBadge";
import { Button } from "@/components/ui/button";
import { storeApi, Product, type ShippingInfo } from "@/lib/api";
import {
  buildVariantDescription,
  clampCartQuantity,
  getNormalizedVariantStock,
  getVariantColor,
  getVariantSize,
  pickDefaultVariant,
  resolveProductAvailability,
  UNAVAILABLE_COMBINATION_MESSAGE,
} from "@/lib/cart/availability";
import { useCart } from "@/lib/CartContext";
import { useFavorites } from "@/lib/FavoritesContext";
import { resolveProductImages, calculateDiscount } from "@/lib/utils";

export default function ProductDetailPage() {
  const params = useParams();
  const slug = typeof params.slug === "string" ? params.slug : "";
  const { addItem } = useCart();
  const { toggleFavorite, isFavorite } = useFavorites();

  const [product, setProduct] = useState<Product | null>(null);
  const [shippingInfo, setShippingInfo] = useState<ShippingInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [selectedSize, setSelectedSize] = useState<string>("");
  const [selectedColor, setSelectedColor] = useState<string>("");
  const viewedSlugRef = useRef<string | null>(null);
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    storeApi.getShippingInfo().then((info) => {
      if (active) setShippingInfo(info);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) {
        clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    let cancelled = false;

    const loadProduct = async () => {
      try {
        const data = await storeApi.getProductBySlug(slug, {
          signal: controller.signal,
        });
        if (cancelled) return;

        setProduct(data);
        setFetchError(null);
        setSelectedImage(0);
        setQuantity(1);

        if (data) {
          const variants = data.variants ?? [];
          const defaultVariant = pickDefaultVariant(variants);
          const availability = resolveProductAvailability(variants, "", "");
          const defaultSize = defaultVariant
            ? getVariantSize(defaultVariant)
            : "";
          const defaultColor = defaultVariant
            ? getVariantColor(defaultVariant)
            : "";

          setSelectedSize(defaultSize || availability.availableSizes[0] || "");
          setSelectedColor(
            defaultColor || availability.availableColors[0] || "",
          );
        }
      } catch (error) {
        if (cancelled || controller.signal.aborted) return;
        console.error("Failed to fetch product:", error);
        setProduct(null);
        setFetchError("Ürün bilgileri şu anda yüklenemedi.");
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadProduct();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [slug]);

  useEffect(() => {
    if (!product?.slug || viewedSlugRef.current === product.slug) {
      return;
    }
    viewedSlugRef.current = product.slug;
    void storeApi.recordProductView(product.slug);
  }, [product?.slug]);

  const availability = useMemo(
    () =>
      resolveProductAvailability(
        product?.variants,
        selectedSize,
        selectedColor,
      ),
    [product?.variants, selectedColor, selectedSize],
  );

  const {
    availableSizes,
    availableColors,
    selectedVariant,
    canAddToCart,
    availableStock: currentStock,
    maxOrderableQuantity,
    statusMessage,
  } = availability;

  const clampedQuantity =
    maxOrderableQuantity > 0
      ? clampCartQuantity(quantity, maxOrderableQuantity)
      : 1;

  const isSizeAvailable = (size: string) =>
    (product?.variants ?? []).some((variant) => {
      const variantSize = getVariantSize(variant);
      const variantColor = getVariantColor(variant);
      const colorMatches =
        !selectedColor ||
        availableColors.length === 0 ||
        variantColor === selectedColor;
      return (
        variantSize === size &&
        colorMatches &&
        getNormalizedVariantStock(variant) > 0
      );
    });

  const isColorAvailable = (color: string) =>
    (product?.variants ?? []).some((variant) => {
      const variantSize = getVariantSize(variant);
      const variantColor = getVariantColor(variant);
      const sizeMatches =
        !selectedSize ||
        availableSizes.length === 0 ||
        variantSize === selectedSize;
      return (
        variantColor === color &&
        sizeMatches &&
        getNormalizedVariantStock(variant) > 0
      );
    });

  const handleSizeSelect = (size: string) => {
    setSelectedSize(size);
    setQuantity(1);
  };

  const handleColorSelect = (color: string) => {
    setSelectedColor(color);
    setQuantity(1);
  };

  const handleAddToCart = () => {
    if (!product) return;

    if (!canAddToCart || !selectedVariant?.id) {
      toast.error(statusMessage || UNAVAILABLE_COMBINATION_MESSAGE);
      return;
    }

    const resolvedImages = resolveProductImages(product.images);
    const cartItemId = `${product.id}-${selectedVariant.id}`;
    const variantDesc = buildVariantDescription(
      selectedSize || getVariantSize(selectedVariant),
      selectedColor || getVariantColor(selectedVariant),
    );

    const didAdd = addItem({
      id: cartItemId,
      productId: product.id,
      variantId: selectedVariant.id,
      name: product.name,
      price: selectedVariant.price ?? product.price,
      image: resolvedImages[0] || "",
      variant: variantDesc || undefined,
      maxStock: maxOrderableQuantity,
      quantity: clampedQuantity,
    });

    if (didAdd) {
      setAdded(true);
      if (addedTimerRef.current) {
        clearTimeout(addedTimerRef.current);
      }
      addedTimerRef.current = setTimeout(() => setAdded(false), 2000);
    }
  };

  const handleToggleFavorite = async () => {
    if (!product) return;
    await toggleFavorite(product.id, product.name);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-stone-50">
        <Header />
        <main
          id="main-content"
          tabIndex={-1}
          className="flex h-[60vh] items-center justify-center outline-none"
        >
          <Loader2
            className="h-10 w-10 animate-spin text-amber-600"
            aria-hidden="true"
          />
          <span className="sr-only">Ürün yükleniyor</span>
        </main>
        <Footer />
      </div>
    );
  }

  if (fetchError || !product) {
    return (
      <div className="min-h-screen bg-stone-50">
        <Header />
        <main
          id="main-content"
          tabIndex={-1}
          className="container mx-auto px-4 py-32 text-center outline-none"
        >
          <h1 className="mb-4 font-serif text-2xl font-bold">
            {fetchError || "Ürün bulunamadı"}
          </h1>
          <Link href="/">
            <Button>Ana Sayfaya Dön</Button>
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  const resolvedImages = resolveProductImages(product.images);

  const displayPrice = selectedVariant ? selectedVariant.price : product.price;
  const displayListPrice = selectedVariant
    ? selectedVariant.listPrice !== undefined &&
      selectedVariant.listPrice > selectedVariant.price
      ? selectedVariant.listPrice
      : undefined
    : product.compareAtPrice !== undefined &&
        product.compareAtPrice > product.price
      ? product.compareAtPrice
      : undefined;
  const discountPercent = calculateDiscount(displayPrice, displayListPrice);
  const isAtMaxQuantity =
    !canAddToCart || clampedQuantity >= maxOrderableQuantity;

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
      <Header />

      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto px-4 py-8 outline-none md:px-8 md:py-16"
      >
        {/* Breadcrumb */}
        <Link
          href="/"
          className="mb-8 inline-flex min-h-11 items-center gap-2 text-stone-500 hover:text-stone-900"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Geri Dön
        </Link>

        <div className="grid grid-cols-1 gap-12 lg:grid-cols-2">
          {/* Images */}
          <div className="space-y-4">
            <motion.div
              key={selectedImage}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-stone-100"
            >
              {resolvedImages[selectedImage] ? (
                <AppImage
                  src={resolvedImages[selectedImage]}
                  alt={product.name}
                  fill
                  sizes="(min-width: 1024px) 50vw, 100vw"
                  className="object-cover"
                  preload
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-stone-500">
                  Görsel Yok
                </div>
              )}
              {discountPercent > 0 && (
                <span className="absolute left-4 top-4 rounded-full bg-rose-500 px-3 py-1 text-sm font-medium text-white">
                  %{discountPercent} İndirim
                </span>
              )}
            </motion.div>

            {/* Thumbnails */}
            {resolvedImages.length > 1 && (
              <div className="flex gap-3">
                {resolvedImages.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`${product.name} görsel ${idx + 1}`}
                    aria-pressed={selectedImage === idx}
                    onClick={() => setSelectedImage(idx)}
                    className={`relative h-20 w-20 overflow-hidden rounded-lg border-2 transition-all ${
                      selectedImage === idx
                        ? "border-amber-500"
                        : "border-transparent hover:border-stone-300"
                    }`}
                  >
                    <AppImage
                      src={img}
                      alt=""
                      fill
                      sizes="80px"
                      className="object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product Info */}
          <div className="space-y-6">
            <div>
              {product.category && (
                <p className="mb-2 text-sm font-medium text-amber-600">
                  {product.category.name}
                </p>
              )}
              <h1 className="font-serif text-3xl font-bold text-stone-900 md:text-4xl">
                {product.name}
              </h1>
            </div>

            {/* Price */}
            <ProductPriceDisplay
              price={displayPrice}
              listPrice={displayListPrice}
            />

            {/* Description */}
            {product.description && (
              <p className="leading-relaxed text-stone-600">
                {product.description}
              </p>
            )}

            {/* Variants Selector */}
            {availableSizes.length > 0 && (
              <div className="space-y-3">
                <span className="text-sm font-medium text-stone-700">
                  Beden:
                </span>
                <div className="flex flex-wrap gap-2">
                  {availableSizes.map((size) => {
                    const available = isSizeAvailable(size);
                    return (
                      <button
                        key={size}
                        type="button"
                        aria-pressed={selectedSize === size}
                        onClick={() => handleSizeSelect(size)}
                        className={`h-12 min-w-[48px] rounded-md border px-4 text-sm font-medium transition-all ${
                          selectedSize === size
                            ? "border-amber-600 bg-amber-50 font-bold text-amber-900 shadow-sm"
                            : available
                              ? "border-stone-200 bg-white text-stone-800 hover:border-stone-400"
                              : "border-stone-200 bg-stone-100 text-stone-400 line-through hover:border-stone-300"
                        }`}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {availableColors.length > 0 && (
              <div className="space-y-3">
                <span className="text-sm font-medium text-stone-700">
                  Renk:
                </span>
                <div className="flex flex-wrap gap-2">
                  {availableColors.map((color) => {
                    const available = isColorAvailable(color);
                    return (
                      <button
                        key={color}
                        type="button"
                        aria-pressed={selectedColor === color}
                        onClick={() => handleColorSelect(color)}
                        className={`h-12 rounded-md border px-5 text-sm font-medium transition-all ${
                          selectedColor === color
                            ? "border-amber-600 bg-amber-50 font-bold text-amber-900 shadow-sm"
                            : available
                              ? "border-stone-200 bg-white text-stone-800 hover:border-stone-400"
                              : "border-stone-200 bg-stone-100 text-stone-400 line-through hover:border-stone-300"
                        }`}
                      >
                        {color}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quantity */}
            <div className="flex items-center gap-4">
              <span className="text-sm font-medium text-stone-700">Adet:</span>
              <div className="flex items-center rounded-lg border border-stone-200">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="flex h-11 w-11 items-center justify-center transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={!canAddToCart || clampedQuantity <= 1}
                  aria-label="Adedi azalt"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="w-12 text-center font-medium">
                  {clampedQuantity}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) =>
                      Math.min(Math.max(1, maxOrderableQuantity), q + 1),
                    )
                  }
                  className="flex h-11 w-11 items-center justify-center transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={isAtMaxQuantity}
                  aria-label={
                    isAtMaxQuantity
                      ? "Maksimum stok sınırına ulaşıldı"
                      : "Adedi artır"
                  }
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Stock */}
            {canAddToCart ? (
              <p className="text-sm text-green-600">
                ✓ Stokta mevcut ({currentStock} adet)
              </p>
            ) : (
              <p role="status" className="text-sm font-medium text-rose-600">
                ✗ {statusMessage || UNAVAILABLE_COMBINATION_MESSAGE}
              </p>
            )}

            {/* Add to Cart */}
            <div className="flex gap-4">
              <Button
                type="button"
                size="lg"
                className={`h-14 flex-1 text-lg font-medium transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                  added
                    ? "bg-green-600 hover:bg-green-700"
                    : "bg-stone-900 hover:bg-amber-600"
                }`}
                onClick={handleAddToCart}
                disabled={!canAddToCart}
              >
                <ShoppingBag className="mr-2 h-5 w-5" aria-hidden="true" />
                {added
                  ? "Sepete Eklendi!"
                  : canAddToCart
                    ? "Sepete Ekle"
                    : statusMessage || UNAVAILABLE_COMBINATION_MESSAGE}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="h-14 min-w-14 border-stone-300 px-4"
                onClick={handleToggleFavorite}
                aria-pressed={isFavorite(product.id)}
                aria-label={
                  isFavorite(product.id)
                    ? "Favorilerden çıkar"
                    : "Favorilere ekle"
                }
              >
                <Heart
                  aria-hidden="true"
                  className={`h-5 w-5 ${
                    isFavorite(product.id)
                      ? "fill-rose-500 text-rose-500"
                      : ""
                  }`}
                />
              </Button>
            </div>

            {/* Features */}
            <div className="grid grid-cols-3 gap-4 border-t border-stone-200 pt-6">
              <ProductShippingBadge
                freeShippingThreshold={shippingInfo?.freeShippingThreshold}
              />
              <div className="text-center">
                <RotateCcw
                  className="mx-auto mb-2 h-6 w-6 text-amber-600"
                  aria-hidden="true"
                />
                <p className="text-xs text-stone-600">Kolay İade</p>
                <p className="text-xs text-stone-500">14 gün içinde</p>
              </div>
              <div className="text-center">
                <Shield
                  className="mx-auto mb-2 h-6 w-6 text-amber-600"
                  aria-hidden="true"
                />
                <p className="text-xs text-stone-600">Güvenli Ödeme</p>
                <p className="text-xs text-stone-500">256-bit SSL</p>
              </div>
            </div>

            {/* SKU */}
            <p className="text-xs text-stone-500">SKU: {product.sku}</p>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
