import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowLeftRight, ArrowUpRight, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { usePos } from "@/context/PosContext";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { ordersService } from "@/features/sales/services/orders.service";
import { useAuth } from "@/context/AuthContext";
import { formatCurrency } from "@/utils/formatters";
import {
  type PaymentMethod,
  type PosReturn,
  posService,
} from "../services/pos.service";
import {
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

const VALID_REFUND_METHODS = new Set<PaymentMethod>([
  "CASH",
  "CREDIT_CARD",
  "DEBIT_CARD",
  "BANK_TRANSFER",
  "OTHER",
]);

const resolveOrderDefaultMethod = (order: OrderDetail): PaymentMethod => {
  const chargePayments = (order.payments || []).filter(
    (p) => p.kind !== "REFUND",
  );
  const completed = chargePayments.filter((p) => p.status === "COMPLETED");
  const candidate = (completed[0] ?? chargePayments[0])?.method as
    | PaymentMethod
    | undefined;
  if (candidate && VALID_REFUND_METHODS.has(candidate)) {
    return candidate;
  }
  return "CASH";
};

const ReturnExchangeModalContent = ({
  onClose,
  hasCurrentSession,
}: ReturnExchangeModalContentProps) => {
  const navigate = useNavigate();
  const { cart, exchangeCredits, addExchangeCredit } = usePos();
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
  const canViewApprovals =
    normalizedRole === "admin" || normalizedRole === "manager";

  useEffect(() => {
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

  // Onaylı veya tamamlanmış, henüz para iadesi yapılmamış ve değişim kredisi olarak kullanılmamış iadeler
  const usableExchangeReturns = useMemo(() => {
    const orderPayments = foundOrder?.payments || [];
    const appliedIds = new Set(exchangeCredits.map((c) => c.returnId));

    return existingReturns.filter((ret) => {
      if (ret.status !== "APPROVED" && ret.status !== "COMPLETED") {
        return false;
      }
      if (ret.creditedOrderId) {
        return false;
      }
      if (appliedIds.has(ret.id)) {
        return false;
      }
      const hasPaidRefund = orderPayments.some(
        (payment) =>
          payment.kind === "REFUND" &&
          payment.status === "COMPLETED" &&
          payment.reference === ret.id,
      );
      if (hasPaidRefund) {
        return false;
      }
      return Number(ret.refundAmount || 0) > 0;
    });
  }, [exchangeCredits, existingReturns, foundOrder?.payments]);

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

      const detail = (await ordersService.getById(order.id)) as OrderDetail;
      const returns = await posService.getReturns({
        orderNumber: detail.orderNumber,
        limit: 50,
      });

      setFoundOrder(detail);
      setExistingReturns(returns);
      setRefundMethod(resolveOrderDefaultMethod(detail));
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

  const handleApplyExchangeReturn = (ret: PosReturn) => {
    if (!foundOrder) return;

    const itemSummary = (ret.items || [])
      .map((item) => {
        const name = item.variant?.product?.name || "Ürün";
        return `${name} × ${item.quantity}`;
      })
      .join(", ");

    addExchangeCredit({
      returnId: ret.id,
      orderId: foundOrder.id,
      orderNumber: foundOrder.orderNumber,
      amount: Number(ret.refundAmount || 0),
      status: ret.status === "COMPLETED" ? "COMPLETED" : "APPROVED",
      itemSummary: itemSummary || undefined,
    });

    toast.success(
      `${formatCurrency(Number(ret.refundAmount || 0))} değişim kredisi sepete eklendi.`,
      { className: "font-medium" },
    );
    onClose();
  };

  const handleGoToApprovals = () => {
    onClose();
    navigate("/sales/returns/approvals");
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

    setSubmitting(true);
    try {
      await posService.createReturn({
        orderId: foundOrder.id,
        reason: returnReason,
        refundMethod:
          returnType === "EXCHANGE" ? "STORE_CREDIT" : refundMethod,
        notes: [
          `POS ${RETURN_TYPE_LABELS[returnType]} talebi`,
          reference.trim() ? `Ref: ${reference.trim()}` : "",
        ]
          .filter(Boolean)
          .join(" - "),
        items: selectedItems.map((line) => ({
          orderItemId: line.item.id,
          variantId: line.item.variantId,
          quantity: line.quantity,
          reason: line.reason,
        })),
      });

      toast.success(
        returnType === "EXCHANGE"
          ? "Değişim iade talebi oluşturuldu. İade Onayları ekranından onaylandıktan sonra değişim kredisi olarak sepete ekleyebilirsiniz."
          : "İade talebi oluşturuldu. Onay işlemi yalnızca İade Onayları ekranından yapılır.",
        { className: "font-medium" },
      );

      onClose();
    } catch (err) {
      console.error("POS return request creation failed:", err);
      const apiMessage = axios.isAxiosError(err)
        ? (err.response?.data as { message?: string | string[] } | undefined)
            ?.message
        : undefined;
      const msg = Array.isArray(apiMessage) ? apiMessage[0] : apiMessage;
      toast.error(msg || "İade talebi oluşturulamadı.", {
        className: "font-medium",
      });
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

      <div className="flex-1 p-4 sm:p-5 bg-white space-y-4">
        {/* Approval policy banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-600">
          <span>
            İade onayları yalnızca <strong>İade Onayları</strong> ekranından
            yapılır. Buradan yeni talep oluşturabilir veya onaylı değişim
            iadelerini kredi olarak sepete ekleyebilirsiniz.
          </span>
          {canViewApprovals && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleGoToApprovals}
              icon={<ArrowUpRight className="h-3.5 w-3.5" />}
              className="shrink-0"
            >
              İade Onayları
            </Button>
          )}
        </div>

        {loading ? (
          <div className="min-h-[220px] flex flex-col items-center justify-center text-center">
            <Loader2 className="h-6 w-6 animate-spin text-zinc-900" />
            <p className="text-zinc-500 text-sm font-medium mt-3">
              Sipariş aranıyor...
            </p>
          </div>
        ) : foundOrder ? (
          <div className="space-y-5">
            {returnType === "EXCHANGE" && usableExchangeReturns.length > 0 && (
              <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                <div className="flex items-center gap-2">
                  <ArrowLeftRight className="h-4 w-4 text-emerald-700" />
                  <h4 className="text-sm font-bold text-emerald-950">
                    Kullanılabilir Değişim Kredileri
                  </h4>
                </div>
                <p className="text-xs text-emerald-800">
                  Bu siparişe ait onaylı/tamamlanmış iadeleri yeni satışta
                  değişim kredisi olarak doğrudan sepete ekleyebilirsiniz.
                </p>
                <div className="space-y-2">
                  {usableExchangeReturns.map((ret) => (
                    <div
                      key={ret.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl bg-white border border-emerald-200/80 p-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-zinc-900">
                            #{ret.id.slice(0, 8)}
                          </span>
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                            {ret.status === "COMPLETED"
                              ? "Tamamlandı"
                              : "Onaylandı"}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-600 mt-0.5 truncate">
                          {ret.reason} ·{" "}
                          {(ret.items || []).reduce(
                            (sum, item) => sum + item.quantity,
                            0,
                          )}{" "}
                          adet
                        </p>
                      </div>
                      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                        <span className="font-mono text-base font-black text-emerald-700 tabular-nums">
                          {formatCurrency(Number(ret.refundAmount || 0))}
                        </span>
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => handleApplyExchangeReturn(ret)}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          Sepete Ekle
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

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
