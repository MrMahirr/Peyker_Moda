"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import Footer from "@/components/layout/Footer";
import Header from "@/components/layout/Header";
import { ProductPriceDisplay } from "@/components/shop/ProductPriceDisplay";
import { useCustomerPricedProduct } from "@/hooks/useCustomerPricedData";
import {
  storeApi,
  type Product,
  type ProductVariant,
  type ShippingInfo,
} from "@/lib/api";
import {
  buildVariantDescription,
  clampCartQuantity,
  getVariantColor,
  getVariantSize,
  pickDefaultVariant,
  resolveProductAvailability,
  UNAVAILABLE_COMBINATION_MESSAGE,
} from "@/lib/cart/availability";
import { useCart } from "@/lib/CartContext";
import { useFavorites } from "@/lib/FavoritesContext";
import { calculateDiscount, resolveProductImages } from "@/lib/utils";
import { ProductBreadcrumb } from "./ProductBreadcrumb";
import { ProductGallery } from "./ProductGallery";
import { ProductPurchaseActions } from "./ProductPurchaseActions";
import { ProductTrustBadges } from "./ProductTrustBadges";
import { ProductVariantSelector } from "./ProductVariantSelector";

export interface ProductDetailViewProps {
  product: Product;
  shippingInfo: ShippingInfo | null;
}

function getInitialVariantSelection(variants?: ProductVariant[]): {
  size: string;
  color: string;
} {
  const list = variants ?? [];
  const defaultVariant = pickDefaultVariant(list);
  const availability = resolveProductAvailability(list, "", "");
  const defaultSize = defaultVariant ? getVariantSize(defaultVariant) : "";
  const defaultColor = defaultVariant ? getVariantColor(defaultVariant) : "";

  return {
    size: defaultSize || availability.availableSizes[0] || "",
    color: defaultColor || availability.availableColors[0] || "",
  };
}

export function ProductDetailView({
  product,
  shippingInfo,
}: ProductDetailViewProps) {
  const pricedProduct = useCustomerPricedProduct(product.slug, product);
  const { addItem } = useCart();
  const { toggleFavorite, isFavorite } = useFavorites();

  const [variantSelection, setVariantSelection] = useState(() =>
    getInitialVariantSelection(product.variants),
  );
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  const viewedSlugRef = useRef<string | null>(null);
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) {
        clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!product.slug || viewedSlugRef.current === product.slug) {
      return;
    }
    viewedSlugRef.current = product.slug;
    void storeApi.recordProductView(product.slug);
  }, [product.slug]);

  const selectedSize = variantSelection.size;
  const selectedColor = variantSelection.color;
  const variants = pricedProduct.variants ?? [];

  const availability = resolveProductAvailability(
    variants,
    selectedSize,
    selectedColor,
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

  const resolvedImages = resolveProductImages(pricedProduct.images);

  const displayPrice = selectedVariant
    ? selectedVariant.price
    : pricedProduct.price;
  const displayListPrice = selectedVariant
    ? selectedVariant.listPrice !== undefined &&
      selectedVariant.listPrice > selectedVariant.price
      ? selectedVariant.listPrice
      : undefined
    : pricedProduct.compareAtPrice !== undefined &&
        pricedProduct.compareAtPrice > pricedProduct.price
      ? pricedProduct.compareAtPrice
      : undefined;
  const discountPercent = calculateDiscount(displayPrice, displayListPrice);

  const handleSizeSelect = (size: string) => {
    setVariantSelection((prev) => ({ ...prev, size }));
    setQuantity(1);
  };

  const handleColorSelect = (color: string) => {
    setVariantSelection((prev) => ({ ...prev, color }));
    setQuantity(1);
  };

  const handleDecreaseQuantity = () => {
    setQuantity((prev) => Math.max(1, prev - 1));
  };

  const handleIncreaseQuantity = () => {
    setQuantity((prev) =>
      Math.min(Math.max(1, maxOrderableQuantity), prev + 1),
    );
  };

  const handleAddToCart = () => {
    if (!canAddToCart || !selectedVariant?.id) {
      toast.error(statusMessage || UNAVAILABLE_COMBINATION_MESSAGE);
      return;
    }

    const cartItemId = `${pricedProduct.id}-${selectedVariant.id}`;
    const variantDesc = buildVariantDescription(
      selectedSize || getVariantSize(selectedVariant),
      selectedColor || getVariantColor(selectedVariant),
    );

    const didAdd = addItem({
      id: cartItemId,
      productId: pricedProduct.id,
      variantId: selectedVariant.id,
      name: pricedProduct.name,
      price: selectedVariant.price ?? pricedProduct.price,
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

  const handleToggleFavorite = () => {
    void toggleFavorite(pricedProduct.id, pricedProduct.name);
  };

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
      <Header />

      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto px-4 py-8 outline-none md:px-8 md:py-16"
      >
        <ProductBreadcrumb
          category={pricedProduct.category}
          productName={pricedProduct.name}
        />

        <div className="grid grid-cols-1 gap-12 lg:grid-cols-2">
          <ProductGallery
            images={resolvedImages}
            productName={pricedProduct.name}
            discountPercent={discountPercent}
          />

          <div className="space-y-6">
            <div>
              {pricedProduct.category && (
                <p className="mb-2 text-sm font-medium text-amber-600">
                  {pricedProduct.category.name}
                </p>
              )}
              <h1 className="font-serif text-3xl font-bold text-stone-900 md:text-4xl">
                {pricedProduct.name}
              </h1>
            </div>

            <ProductPriceDisplay
              price={displayPrice}
              listPrice={displayListPrice}
            />

            {pricedProduct.description && (
              <p className="leading-relaxed text-stone-600">
                {pricedProduct.description}
              </p>
            )}

            <ProductVariantSelector
              variants={variants}
              availableSizes={availableSizes}
              availableColors={availableColors}
              selectedSize={selectedSize}
              selectedColor={selectedColor}
              onSelectSize={handleSizeSelect}
              onSelectColor={handleColorSelect}
            />

            <ProductPurchaseActions
              quantity={clampedQuantity}
              maxOrderableQuantity={maxOrderableQuantity}
              currentStock={currentStock}
              canAddToCart={canAddToCart}
              statusMessage={statusMessage}
              added={added}
              favorited={isFavorite(pricedProduct.id)}
              onDecreaseQuantity={handleDecreaseQuantity}
              onIncreaseQuantity={handleIncreaseQuantity}
              onAddToCart={handleAddToCart}
              onToggleFavorite={handleToggleFavorite}
            />

            <ProductTrustBadges
              freeShippingThreshold={shippingInfo?.freeShippingThreshold}
            />

            <p className="text-xs text-stone-500">SKU: {pricedProduct.sku}</p>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
