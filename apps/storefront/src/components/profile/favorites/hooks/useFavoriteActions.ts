import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { getErrorMessage, storeApi } from "@/lib/api";
import {
  buildVariantDescription,
  getNormalizedVariantStock,
  getVariantColor,
  getVariantSize,
  MAX_CART_LINE_QUANTITY,
} from "@/lib/cart/availability";
import { useCart } from "@/lib/CartContext";
import { useFavorites } from "@/lib/FavoritesContext";
import { resolveProductImages } from "@/lib/utils";
import { FavoriteItem } from "../types";

interface UseFavoriteActionsOptions {
  onRemoved?: (id: string) => void;
}

export interface RemoveFavoriteOptions {
  onAfterRemoveClose?: () => void;
}

export function useFavoriteActions({
  onRemoved,
}: UseFavoriteActionsOptions = {}) {
  const router = useRouter();
  const { addItem } = useCart();
  const { toggleFavorite } = useFavorites();
  const { confirm, confirmDialog } = useConfirm({
    onError: (error) => {
      toast.error(getErrorMessage(error));
    },
  });

  const addToCart = async (item: FavoriteItem) => {
    try {
      const product = await storeApi.getProductBySlug(item.slug);
      const inStockVariants = (product?.variants ?? []).filter(
        (variant) => Boolean(variant.id) && getNormalizedVariantStock(variant) > 0,
      );

      if (!product || inStockVariants.length === 0) {
        toast.error("Bu ürün şu anda stokta yok.");
        return;
      }

      if (inStockVariants.length === 1) {
        const onlyVariant = inStockVariants[0];
        const variantDesc = buildVariantDescription(
          getVariantSize(onlyVariant),
          getVariantColor(onlyVariant),
        );
        const resolvedImages = resolveProductImages(product.images);

        addItem({
          id: `${product.id}-${onlyVariant.id}`,
          productId: product.id,
          variantId: onlyVariant.id,
          name: product.name,
          price: onlyVariant.price ?? product.price,
          image: resolvedImages[0] || item.image,
          variant: variantDesc || undefined,
          maxStock: Math.min(
            getNormalizedVariantStock(onlyVariant),
            MAX_CART_LINE_QUANTITY,
          ),
          quantity: 1,
        });
        return;
      }

      toast.info("Lütfen ürün sayfasından beden ve renk seçin.");
      router.push(`/urun/${item.slug}`);
    } catch {
      router.push(`/urun/${item.slug}`);
    }
  };

  const removeFavorite = async (
    item: FavoriteItem,
    options?: RemoveFavoriteOptions,
  ) => {
    let removed = false;

    await confirm({
      title: "Favorilerden kaldır",
      description: `${item.name} favori listenizden kaldırılacak.`,
      confirmLabel: "Evet, Kaldır",
      cancelLabel: "Vazgeç",
      loadingLabel: "Kaldırılıyor...",
      tone: "danger",
      onConfirm: async () => {
        await toggleFavorite(item.id, item.name);
        onRemoved?.(item.id);
        removed = true;
      },
      onCloseAutoFocus: (event) => {
        if (!removed || !options?.onAfterRemoveClose) return;
        event.preventDefault();
        options.onAfterRemoveClose();
      },
    });
  };

  return {
    addToCart,
    removeFavorite,
    confirmDialog,
  };
}
