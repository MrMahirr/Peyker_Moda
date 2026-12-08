import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  buildVariantDescription,
  clampCartQuantity,
  getNormalizedVariantStock,
  getVariantColor,
  getVariantSize,
  NO_VARIANTS_MESSAGE,
  pickDefaultVariant,
  resolveProductAvailability,
  UNAVAILABLE_COMBINATION_MESSAGE,
} from "@/lib/cart/availability";
import { useCart } from "@/lib/CartContext";

import { ProductCardProduct } from "../types";

type UseProductVariantPickerParams = {
  product: ProductCardProduct;
};

export const useProductVariantPicker = ({
  product,
}: UseProductVariantPickerParams) => {
  const { addItem } = useCart();
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [selectedSize, setSelectedSize] = useState("");
  const [selectedColor, setSelectedColor] = useState("");
  const [quantity, setQuantity] = useState(1);

  const variants = useMemo(() => product.variants || [], [product.variants]);

  const availability = useMemo(
    () => resolveProductAvailability(variants, selectedSize, selectedColor),
    [selectedColor, selectedSize, variants],
  );

  const {
    availableSizes,
    availableColors,
    selectedVariant,
    canAddToCart,
    hasAnyStock,
    availableStock: currentStock,
    maxOrderableQuantity,
    statusMessage,
  } = availability;

  const currentPrice = selectedVariant?.price ?? product.price;
  const clampedQuantity =
    maxOrderableQuantity > 0
      ? clampCartQuantity(quantity, maxOrderableQuantity)
      : 1;

  const openVariantPicker = () => {
    const defaultVariant = pickDefaultVariant(variants);
    const firstSize = defaultVariant ? getVariantSize(defaultVariant) : "";
    const firstColor = defaultVariant ? getVariantColor(defaultVariant) : "";

    setSelectedSize(firstSize || availableSizes[0] || "");
    setSelectedColor(firstColor || availableColors[0] || "");
    setQuantity(1);
    setIsPickerOpen(true);
  };

  const closeVariantPicker = () => {
    setIsPickerOpen(false);
  };

  const handleSizeSelect = (size: string) => {
    setSelectedSize(size);
    setQuantity(1);
  };

  const handleColorSelect = (color: string) => {
    setSelectedColor(color);
    setQuantity(1);
  };

  const isSizeAvailable = (size: string) =>
    variants.some((variant) => {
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
    variants.some((variant) => {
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

  const decreaseQuantity = () => {
    setQuantity((value) => Math.max(1, value - 1));
  };

  const increaseQuantity = () => {
    if (maxOrderableQuantity <= 0) return;
    setQuantity((value) => Math.min(maxOrderableQuantity, value + 1));
  };

  const addSelectedItemToCart = () => {
    if (!canAddToCart || !selectedVariant?.id) {
      toast.error(statusMessage || UNAVAILABLE_COMBINATION_MESSAGE);
      return;
    }

    const variantDescription = buildVariantDescription(
      selectedSize || getVariantSize(selectedVariant),
      selectedColor || getVariantColor(selectedVariant),
    );
    const cartItemId = `${product.id}-${selectedVariant.id}`;

    const added = addItem({
      id: cartItemId,
      productId: String(product.id),
      variantId: selectedVariant.id,
      name: product.name,
      price: currentPrice,
      image: product.image,
      variant: variantDescription || undefined,
      maxStock: maxOrderableQuantity,
      quantity: clampedQuantity,
    });

    if (added) {
      closeVariantPicker();
    }
  };

  const handleAddToCart = () => {
    if (variants.length === 0) {
      toast.error(NO_VARIANTS_MESSAGE);
      return;
    }

    if (!hasAnyStock) {
      toast.error(UNAVAILABLE_COMBINATION_MESSAGE);
      return;
    }

    openVariantPicker();
  };

  return {
    isPickerOpen,
    selectedSize,
    selectedColor,
    quantity: clampedQuantity,
    variants,
    availableSizes,
    availableColors,
    selectedVariant,
    currentPrice,
    currentStock,
    maxOrderableQuantity,
    canAddToCart,
    hasAnyStock,
    statusMessage,
    setSelectedSize: handleSizeSelect,
    setSelectedColor: handleColorSelect,
    closeVariantPicker,
    isSizeAvailable,
    isColorAvailable,
    decreaseQuantity,
    increaseQuantity,
    addSelectedItemToCart,
    handleAddToCart,
  };
};
