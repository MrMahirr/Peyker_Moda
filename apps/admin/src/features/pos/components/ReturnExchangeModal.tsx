import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { usePos } from "@/context/PosContext";
import { Modal } from "@/components/ui/Modal";
import { ordersService } from "@/features/sales/services/orders.service";
import { useAuth } from "@/context/AuthContext";
import {
  type PaymentMethod,
  type PosReturn,
  posService,
} from "../services/pos.service";
import {
  getOrderItemName,
  getOrderItemPrice,
  REFUNDABLE_STATUSES,
  RETURN_REASONS,
  RETURN_TYPE_LABELS,
  type OrderDetail,
  type OrderItem,
  type ReturnType,
} from "./returnExchange.types";
import { ReturnOrderSearch } from "./ReturnOrderSearch";
import { ReturnItemsList } from "./ReturnItemsList";
import { ExchangeItemsSection } from "./ExchangeItemsSection";
import { ReturnSummaryFooter } from "./ReturnSummaryFooter";

interface ReturnExchangeModalProps {
  isOpen: boolean;
  onClose: () => void;
  hasCurrentSession: boolean;
}

interface ReturnExchangeModalContentProps {
  onClose: () => void;
  hasCurrentSession: boolean;
}

const ReturnExchangeModalContent = ({
  onClose,
  hasCurrentSession,
}: ReturnExchangeModalContentProps) => {
  const { cart, addReturnItem } = usePos();
  const { user } = useAuth();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [foundOrder, setFoundOrder] = useState<OrderDetail | null>(null);
  const [existingReturns, setExistingReturns] = useState<PosReturn[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [returnType, setReturnType] = useState<ReturnType>("REFUND");
  const [returnReason, setReturnReason] = useState<string>(RETURN_REASONS[0]);
  const [refundMethod, setRefundMethod] = useState<PaymentMethod>("CASH");
  const [reference, setReference] = useState("");
  const [selectedQuantities, setSelectedQuantities] = useState<
    Record<string, number>
  >({});
  const [itemReasons, setItemReasons] = useState<Record<string, string>>({});

  const normalizedRole = user?.role?.toLowerCase() || "";
  const canProcessRefund =
    normalizedRole === "admin" || normalizedRole === "manager";

  useEffect(() => {
    // Modal açılır açılmaz arama kutusuna odaklan — aksi halde fiziksel
    // barkod okuyucu ile fiş taranınca hiçbir input odaklı olmadığı için
    // klavye tuşları hiçbir yere gitmiyor, taramayı sadece POS'un genel
    // (window seviyesindeki) barkod dinleyicisi yakalayıp yanlışlıkla
    // "ürün ekle" olarak yorumluyordu (bkz. usePosHotkeys.ts).
    searchInputRef.current?.focus();
  }, []);

  const returnedByVariant = useMemo(() => {
    const map = new Map<string, number>();
    for (const ret of existingReturns) {
      if (ret.status === "REJECTED") continue;
      for (const item of ret.items || []) {
        map.set(item.variantId, (map.get(item.variantId) || 0) + item.quantity);
      }
    }
    return map;
  }, [existingReturns]);

  const cartSaleItems = useMemo(
    () =>
      cart.filter(
        (item) => item.lineType === "SALE" || item.lineType === "EXCHANGE",
      ),
    [cart],
  );

  const selectedItems = useMemo(() => {
    return (foundOrder?.items || [])
      .map((item) => ({
        item,
        quantity: selectedQuantities[item.id] || 0,
        price: getOrderItemPrice(item),
        reason: itemReasons[item.id] || returnReason,
      }))
      .filter((line) => line.quantity > 0);
  }, [foundOrder?.items, itemReasons, returnReason, selectedQuantities]);

  const selectedTotal = useMemo(
    () =>
      selectedItems.reduce((sum, line) => sum + line.quantity * line.price, 0),
    [selectedItems],
  );

  const handleSearch = async () => {
    const query = searchQuery.trim();
    if (!query) {
      toast.error("Fiş numarası, barkod veya müşteri telefonu girin.", {
        className: "font-medium",
      });
      return;
    }

    setLoading(true);
    setFoundOrder(null);
    setExistingReturns([]);
    setSelectedQuantities({});
    setItemReasons({});

    try {
      // Fiş barkodu taranınca gelen değer, Order.barcodeValue alanında
      // birebir (ayrı, kalıcı bir sütun olarak) tutuluyor — bkz.
      // api/helpers.util.ts generateOrderBarcodeValue ve orders.service.ts
      // findAll'daki arama. orderNumber'ın görünen formatından (PM-...)
      // tamamen bağımsız olduğu için burada ayrıca bir string dönüştürme/
      // yeniden kurma mantığı gerekmiyor; tek bir arama isteği hem fiş
      // no'yu hem taranan barkodu hem telefon/isim eşleşmesini kapsıyor.
      const result = await ordersService.getAll({ search: query, limit: 5 });
      const orders = result.data || [];
      const order =
        orders.find(
          (candidate) =>
            candidate.orderNumber === query ||
            candidate.barcodeValue === query,
        ) || orders[0];

      if (!order) {
        toast.error("Sipariş bulunamadı.", { className: "font-medium" });
        return;
      }

      const detail = await ordersService.getById(order.id);
      const returns = await posService.getReturns({
        orderNumber: detail.orderNumber,
        limit: 50,
      });

      setFoundOrder(detail as OrderDetail);
      setExistingReturns(returns);
    } catch (err) {
      console.error("Order return search error:", err);
      toast.error("Sipariş sorgulanamadı.", { className: "font-medium" });
    } finally {
      setLoading(false);
    }
  };

  const updateSelectedQuantity = (item: OrderItem, quantity: number) => {
    const returnedQuantity = returnedByVariant.get(item.variantId) || 0;
    const maxQuantity = Math.max(0, item.quantity - returnedQuantity);
    const nextQuantity = Math.max(0, Math.min(quantity, maxQuantity));
    setSelectedQuantities((current) => ({
      ...current,
      [item.id]: nextQuantity,
    }));
  };

  const updateItemReason = (itemId: string, reason: string) => {
    setItemReasons((current) => ({
      ...current,
      [itemId]: reason,
    }));
  };

  const addSelectedReturnsToCart = () => {
    for (const line of selectedItems) {
      for (let index = 0; index < line.quantity; index += 1) {
        addReturnItem({
          id: line.item.variantId || line.item.id,
          variantId: line.item.variantId || line.item.id,
          name: getOrderItemName(line.item),
          price: line.price,
          sourceOrderId: foundOrder?.id,
          sourceOrderItemId: line.item.id,
          returnReason: line.reason,
        });
      }
    }
  };

  const handleConfirm = async () => {
    if (!foundOrder) return;

    if (!hasCurrentSession) {
      toast.error("POS iade/değişim için açık kasa oturumu gerekli.", {
        className: "font-medium",
      });
      return;
    }

    if (!REFUNDABLE_STATUSES.has(foundOrder.status)) {
      toast.error(
        "Sadece tamamlanmış veya teslim edilmiş siparişlerde iade yapılabilir.",
        { className: "font-medium" },
      );
      return;
    }

    if (selectedItems.length === 0) {
      toast.error("İade edilecek en az bir kalem seçin.", {
        className: "font-medium",
      });
      return;
    }

    if (returnType === "REFUND" && !canProcessRefund) {
      toast.error("Para iadesi için admin veya manager yetkisi gerekli.", {
        className: "font-medium",
      });
      return;
    }

    setSubmitting(true);
    try {
      const created = await posService.createReturn({
        orderId: foundOrder.id,
        reason: returnReason,
        notes: `POS ${RETURN_TYPE_LABELS[returnType]} işlemi`,
        items: selectedItems.map((line) => ({
          orderItemId: line.item.id,
          variantId: line.item.variantId,
          quantity: line.quantity,
          reason: line.reason,
        })),
      });

      const approved = await posService.approveReturn(
        created.id,
        `POS ${RETURN_TYPE_LABELS[returnType]} onayı`,
      );

      if (returnType === "REFUND") {
        await posService.refundReturn(approved.id, {
          method: refundMethod,
          amount: selectedTotal,
          reference: reference || undefined,
          notes: "POS para iadesi tamamlandı",
          restock: true,
        });
        toast.success("Para iadesi tamamlandı ve stok güncellendi.", {
          className: "font-medium",
        });
      } else {
        await posService.completeReturn(
          approved.id,
          "POS değişim iadesi tamamlandı",
        );
        addSelectedReturnsToCart();
        toast.success(
          "Değişim iadesi tamamlandı. Yeni ürünleri sepete ekleyin.",
          { className: "font-medium" },
        );
      }

      onClose();
    } catch (err) {
      console.error("POS return failed:", err);
      toast.error("İade işlemi tamamlanamadı.", { className: "font-medium" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="İade & Değişim İşlemleri"
      size="lg"
      className="overflow-hidden"
      bodyClassName="p-0 flex flex-col"
      footer={
        <ReturnSummaryFooter
          returnType={returnType}
          selectedTotal={selectedTotal}
          submitting={submitting}
          confirmDisabled={
            !foundOrder || selectedItems.length === 0 || !hasCurrentSession
          }
          onClose={onClose}
          onConfirm={handleConfirm}
        />
      }
    >
      <ReturnOrderSearch
        inputRef={searchInputRef}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        onSearch={handleSearch}
        loading={loading}
        returnType={returnType}
        onReturnTypeChange={setReturnType}
        hasCurrentSession={hasCurrentSession}
        foundOrder={foundOrder}
      />

      <div className="flex-1 p-4 sm:p-5 bg-white">
        {loading ? (
          <div className="min-h-[220px] flex flex-col items-center justify-center text-center">
            <Loader2 className="h-6 w-6 animate-spin text-zinc-900" />
            <p className="text-zinc-500 text-sm font-medium mt-3">
              Sipariş aranıyor...
            </p>
          </div>
        ) : foundOrder ? (
          <div className="space-y-5">
            <ReturnItemsList
              items={foundOrder.items || []}
              returnType={returnType}
              returnReason={returnReason}
              onReturnReasonChange={setReturnReason}
              refundMethod={refundMethod}
              onRefundMethodChange={setRefundMethod}
              reference={reference}
              onReferenceChange={setReference}
              returnedByVariant={returnedByVariant}
              selectedQuantities={selectedQuantities}
              itemReasons={itemReasons}
              onUpdateQuantity={updateSelectedQuantity}
              onUpdateItemReason={updateItemReason}
            />

            {returnType === "EXCHANGE" && (
              <ExchangeItemsSection
                selectedItems={selectedItems}
                cartSaleItems={cartSaleItems}
              />
            )}
          </div>
        ) : (
          <div className="min-h-[220px] flex flex-col items-center justify-center text-center px-4 py-6">
            <div className="w-14 h-14 bg-zinc-50 border border-zinc-200/80 rounded-2xl flex items-center justify-center mb-3.5 shadow-xs">
              <Search className="h-6 w-6 text-zinc-400" />
            </div>
            <h3 className="text-zinc-900 font-bold mb-1">
              Sipariş Bekleniyor
            </h3>
            <p className="text-zinc-500 text-sm font-medium max-w-xs leading-relaxed">
              İade veya değişim işlemi için fiş numarası, barkod ya da müşteri
              telefonu ile sorgulayın.
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
};

export const ReturnExchangeModal = ({
  isOpen,
  onClose,
  hasCurrentSession,
}: ReturnExchangeModalProps) => {
  if (!isOpen) return null;
  return (
    <ReturnExchangeModalContent
      onClose={onClose}
      hasCurrentSession={hasCurrentSession}
    />
  );
};
