import { useRouter } from "next/navigation";
import Swal from "sweetalert2";
import { toast } from "sonner";
import { storeApi } from "@/lib/api";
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

export function useFavoriteActions({
  onRemoved,
}: UseFavoriteActionsOptions = {}) {
  const router = useRouter();
  const { addItem } = useCart();
  const { toggleFavorite } = useFavorites();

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

  const removeFavorite = async (item: FavoriteItem) => {
    const result = await Swal.fire({
      title: "Emin misiniz?",
      text: `${item.name} favorilerden silinecek!`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      cancelButtonColor: "#3085d6",
      confirmButtonText: "Evet, sil!",
      cancelButtonText: "İptal",
    });

    if (!result.isConfirmed) return;

    await toggleFavorite(item.id, item.name);
    onRemoved?.(item.id);
  };

  return {
    addToCart,
    removeFavorite,
  };
}
