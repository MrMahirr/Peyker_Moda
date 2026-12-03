import { useCallback, useEffect, useMemo, useState } from "react";
import { calculateTotals, type CartItem, usePos } from "@/context/PosContext";
import { toast } from "sonner";
import { swal } from "@/utils/swal";
import { usePosHotkeys } from "./usePosHotkeys";
import { type PosSession, posService } from "../services/pos.service";

export function usePosCartActions() {
  const {
    cart,
    taxRate,
    removeFromCart,
    updateQuantity,
    clearCart,
    totals,
    addToCart,
  } = usePos();
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
  const [isCashDrawerOpen, setIsCashDrawerOpen] = useState(false);
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);
  const [currentSession, setCurrentSession] = useState<PosSession | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);

  const saleItems = useMemo(
    () =>
      cart.filter(
        (item) => item.lineType === "SALE" || item.lineType === "EXCHANGE",
      ),
    [cart],
  );

  const saleTotals = useMemo(
    () => calculateTotals(saleItems, taxRate),
    [saleItems, taxRate],
  );

  const hasReturnItems = useMemo(
    () => cart.some((item) => item.lineType === "RETURN"),
    [cart],
  );

  const totalItemCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const hasSaleItems = saleItems.length > 0;
  const paymentDisabled = sessionLoading || !currentSession || !hasSaleItems;

  const paymentDisabledReason = useMemo(() => {
    if (sessionLoading) return "Kasa oturumu kontrol ediliyor.";
    if (!currentSession) return "Ödeme almak için açık kasa oturumu gerekli.";
    if (!hasSaleItems) return "Ödeme için en az bir satış satırı ekleyin.";
    return "";
  }, [currentSession, hasSaleItems, sessionLoading]);

  useEffect(() => {
    let isMounted = true;

    const fetchInitialSession = async () => {
      try {
        const session = await posService.getCurrentSession();
        if (isMounted) {
          setCurrentSession(session);
        }
      } catch (err) {
        console.error("POS session fetch failed:", err);
        if (isMounted) {
          setCurrentSession(null);
        }
      } finally {
        if (isMounted) {
          setSessionLoading(false);
        }
      }
    };

    void fetchInitialSession();
    return () => {
      isMounted = false;
    };
  }, []);

  const refreshCurrentSession = useCallback(async () => {
    setSessionLoading(true);
    try {
      const session = await posService.getCurrentSession();
      setCurrentSession(session);
    } catch (err) {
      console.error("POS session fetch failed:", err);
      setCurrentSession(null);
    } finally {
      setSessionLoading(false);
    }
  }, []);

  const openPayment = useCallback(() => {
    if (paymentDisabled) {
      toast.warning(paymentDisabledReason, { className: "font-medium" });
      return;
    }
    setIsPaymentModalOpen(true);
  }, [paymentDisabled, paymentDisabledReason]);

  const handleQuantityChange = useCallback(
    (item: CartItem, nextQuantity: number) => {
      if (nextQuantity <= 0) {
        updateQuantity(item.id, nextQuantity);
        return;
      }

      if (
        item.lineType !== "RETURN" &&
        typeof item.stock === "number" &&
        nextQuantity > item.stock
      ) {
        toast.warning(`Stok sınırı: ${item.stock}`, {
          className: "font-medium",
        });
        return;
      }

      updateQuantity(item.id, nextQuantity);
    },
    [updateQuantity],
  );

  const handleClearCart = useCallback(() => {
    swal
      .fire({
        title: "Sepeti temizle?",
        text: "Tüm ürünler sepetten çıkarılacak.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Evet, temizle",
        cancelButtonText: "Vazgeç",
        customClass: {
          confirmButton:
            "bg-zinc-900 border-none hover:bg-zinc-800 text-white font-medium rounded-lg px-4 py-2",
          cancelButton:
            "bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50 font-medium rounded-lg px-4 py-2 mr-2",
        },
      })
      .then((result) => {
        if (result.isConfirmed) {
          clearCart();
          toast.info("Sepet temizlendi.", {
            className: "font-medium",
          });
        }
      });
  }, [clearCart]);

  const handleOpenCashDrawer = useCallback(() => {
    // Yazıcıdan kağıt çıkarmadan kasayı açmak için, yazıcı sürücüsünün
    // "Kasa Çekmecesi" (Cash Drawer) özelliğini tetikleyen,
    // içinde görünmez karakter olan veya özel 'control' fontu kullanan bir iframe yazdırıyoruz.
    const iframe = document.createElement("iframe");
    iframe.style.display = "none";
    document.body.appendChild(iframe);

    // POS yazıcılarının sürücüleri, bir sayfa yazdırıldığında (sayfa boyutu ne olursa olsun)
    // çekmeceyi açacak şekilde yapılandırılmış olmalıdır (örn: Open Drawer Before Print).
    // Fiş kağıdı harcamamak için çok küçük (1mm) bir sayfa gönderiyoruz.
    const content = `
      <html>
        <head>
          <style>
            @page { margin: 0; size: 1mm 1mm; }
            body { margin: 0; padding: 0; font-family: 'control', sans-serif; font-size: 1px; color: white; }
          </style>
        </head>
        <body>A</body>
      </html>
    `;

    if (iframe.contentWindow) {
      iframe.contentWindow.document.open();
      iframe.contentWindow.document.write(content);
      iframe.contentWindow.document.close();

      iframe.contentWindow.focus();
      try {
        iframe.contentWindow.print();
      } catch (e) {
        console.error("Kasa açma komutu gönderilemedi:", e);
      }
    }

    setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
    }, 1000);

    toast.success("Kasa açıldı komutu gönderildi", {
      className: "font-medium",
    });
  }, []);

  const handleSearchFocus = useCallback(() => {
    const searchInput = document.querySelector(
      'input[placeholder*="ara"]',
    ) as HTMLInputElement | null;
    if (searchInput) {
      searchInput.focus();
      toast.info("Arama odaklandı (F2)", { className: "font-medium" });
    }
  }, []);

  const handleBarcodeScanned = useCallback(
    async (barcode: string) => {
      try {
        const product = await posService.getProductByBarcode(barcode);
        if (!product) {
          toast.error(`Barkod bulunamadı: ${barcode}`, {
            className: "font-medium",
          });
          return;
        }

        if (product.stock <= 0) {
          toast.error(`Stok yok: ${product.name}`, {
            className: "font-medium",
          });
          return;
        }

        const existingQuantity =
          cart.find(
            (item) => item.variantId === product.id && item.lineType === "SALE",
          )?.quantity ?? 0;
        if (existingQuantity >= product.stock) {
          toast.warning(`Stok sınırı: ${product.stock}`, {
            className: "font-medium",
          });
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
        toast.success(`Ürün eklendi: ${product.name}`, {
          className: "font-medium",
        });
      } catch (err) {
        console.error("Barcode lookup failed:", err);
        toast.error("Barkod sorgulanamadı. Bağlantıyı kontrol edin.", {
          className: "font-medium",
        });
      }
    },
    [addToCart, cart],
  );

  usePosHotkeys({
    onSearchFocus: handleSearchFocus,
    onPayment: openPayment,
    onBarcodeScanned: handleBarcodeScanned,
  });

  return {
    cart,
    taxRate,
    totals,
    saleTotals,
    hasReturnItems,
    totalItemCount,
    currentSession,
    sessionLoading,
    paymentDisabled,
    paymentDisabledReason,
    isPaymentModalOpen,
    setIsPaymentModalOpen,
    isReturnModalOpen,
    setIsReturnModalOpen,
    isCashDrawerOpen,
    setIsCashDrawerOpen,
    isMobileCartOpen,
    setIsMobileCartOpen,
    refreshCurrentSession,
    openPayment,
    removeFromCart,
    handleQuantityChange,
    handleClearCart,
    handleOpenCashDrawer,
  };
}
