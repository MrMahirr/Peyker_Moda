import { formatDateTime } from '@/utils/date';
import { useEffect, useState } from "react";
import axios from "axios";
import { ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { type CartItem, usePos } from "@/context/PosContext";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import { formatCurrency } from "@/utils/formatters";
import {
  type PaymentMethod as ApiPaymentMethod,
  posService,
} from "../services/pos.service";
import {
  settingsService,
  type StoreSettings,
} from "@/features/settings/services/settings.service";
import type { PosPaymentMethod } from "./payment.types";
import { PaymentMethodSelector } from "./PaymentMethodSelector";
import { PaymentAmountInput } from "./PaymentAmountInput";
import { PaymentSuccessView } from "./PaymentSuccessView";

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPaymentSuccess?: () => void;
  total: number;
  exchangeCreditTotal?: number;
  amountDue: number;
  exchangeReturnIds?: string[];
}

interface PaymentModalContentProps {
  onClose: () => void;
  onPaymentSuccess?: () => void;
  total: number;
  exchangeCreditTotal: number;
  amountDue: number;
  exchangeReturnIds: string[];
}

const PaymentModalContent = ({
  onClose,
  onPaymentSuccess,
  total,
  exchangeCreditTotal,
  amountDue,
  exchangeReturnIds,
}: PaymentModalContentProps) => {
  const { cart, clearCart } = usePos();
  const { user } = useAuth();
  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>("cash");
  const [receivedAmount, setReceivedAmount] = useState<string>("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [receiptSettings, setReceiptSettings] = useState<StoreSettings | null>(
    null,
  );

  const [receiptCart, setReceiptCart] = useState<CartItem[]>(() =>
    cart.filter(
      (item) => item.lineType === "SALE" || item.lineType === "EXCHANGE",
    ),
  );
  const [receiptTotal, setReceiptTotal] = useState(0);
  const [receiptNo, setReceiptNo] = useState("");
  const [receiptBarcodeValue, setReceiptBarcodeValue] = useState("");
  const [receiptTendered, setReceiptTendered] = useState<number | undefined>(
    undefined,
  );
  const [receiptChange, setReceiptChange] = useState(0);

  const isFullyCoveredByExchangeCredit =
    exchangeCreditTotal > 0 && amountDue <= 0;

  useEffect(() => {
    let isMounted = true;

    const loadReceiptSettings = async () => {
      try {
        const data = await settingsService.getSettings();
        if (isMounted) {
          setReceiptSettings(data);
        }
      } catch (err) {
        console.error("Receipt settings fetch error:", err);
        if (isMounted) {
          setReceiptSettings(null);
        }
      }
    };

    void loadReceiptSettings();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleComplete = async () => {
    setProcessing(true);

    try {
      // Return lines are never sent as negative items; exchange credits go via exchangeReturnIds
      const saleItems = cart.filter(
        (item) => item.lineType === "SALE" || item.lineType === "EXCHANGE",
      );
      if (saleItems.length === 0) {
        toast.error("Satışa uygun sepet satırı bulunmuyor.", {
          className: "font-medium",
        });
        return;
      }

      if (exchangeCreditTotal > total) {
        toast.error(
          "Değişim tutarı yeni satıştan büyük; farkı iade akışından yapın.",
          { className: "font-medium" },
        );
        return;
      }

      if (
        !isFullyCoveredByExchangeCredit &&
        paymentMethod === "cash" &&
        receivedAmount &&
        Number(receivedAmount) < amountDue
      ) {
        toast.error("Alınan tutar ödenecek kalan tutardan düşük.", {
          className: "font-medium",
        });
        return;
      }

      const apiPaymentMethod: ApiPaymentMethod =
        paymentMethod === "cash"
          ? "CASH"
          : paymentMethod === "credit_card"
            ? "CREDIT_CARD"
            : "BANK_TRANSFER";

      const submittedAmount = isFullyCoveredByExchangeCredit
        ? 0
        : paymentMethod === "cash"
          ? Number(receivedAmount) || amountDue
          : amountDue;

      const saleData = {
        items: saleItems.map((item) => ({
          variantId: item.variantId,
          quantity: item.quantity,
        })),
        payments: isFullyCoveredByExchangeCredit
          ? []
          : [
              {
                method: apiPaymentMethod,
                amount: submittedAmount,
              },
            ],
        ...(exchangeReturnIds.length > 0 ? { exchangeReturnIds } : {}),
        notes: `POS Odeme - ${formatDateTime(new Date())}`,
      };

      const result = await posService.createSale(saleData);

      setIsSuccess(true);
      const orderNo =
        result.receipt?.orderNumber ||
        result.order?.orderNumber ||
        `TR-${Math.floor(Math.random() * 100000)}`;
      const serverTotal =
        typeof result.receipt?.total === "number"
          ? result.receipt.total
          : result.order?.totalAmount !== undefined
            ? Number(result.order.totalAmount)
            : total;
      const serverReceiptItems = result.receipt?.items;
      const resolvedReceiptCart: CartItem[] =
        Array.isArray(serverReceiptItems) && serverReceiptItems.length > 0
          ? serverReceiptItems.map((serverItem, index) => {
              const matchedCartItem = saleItems.find(
                (cartItem) => cartItem.variantId === serverItem.variantId,
              );
              const variantOptions = [
                serverItem.variant?.size,
                serverItem.variant?.color,
              ]
                .filter(Boolean)
                .join(" / ");
              const fallbackName = serverItem.variant?.product?.name
                ? `${serverItem.variant.product.name}${variantOptions ? ` (${variantOptions})` : ""}`
                : "Ürün";
              return {
                id: matchedCartItem?.id ?? `${serverItem.variantId}-${index}`,
                variantId: serverItem.variantId,
                name: matchedCartItem?.name ?? fallbackName,
                price: Number(serverItem.unitPrice),
                quantity: serverItem.quantity,
                lineType: matchedCartItem?.lineType ?? "SALE",
                stock: matchedCartItem?.stock,
                image: matchedCartItem?.image,
                category: matchedCartItem?.category,
              };
            })
          : saleItems;

      setReceiptNo(orderNo);
      setReceiptBarcodeValue(
        result.receipt?.barcodeValue || result.order?.barcodeValue || "",
      );
      setReceiptCart(resolvedReceiptCart);
      setReceiptTotal(serverTotal);
      const resolvedTendered = result.receipt?.tendered ?? submittedAmount;
      const resolvedChange =
        result.receipt?.change ??
        result.change ??
        Math.max(0, Number((resolvedTendered - amountDue).toFixed(2)));
      setReceiptTendered(resolvedTendered);
      setReceiptChange(resolvedChange);

      toast.success(`Ödeme Başarılı: ${formatCurrency(serverTotal)}`, {
        className: "font-medium py-3 px-4 shadow-xl",
      });
      clearCart();
      onPaymentSuccess?.();
    } catch (error) {
      console.error("Sale creation failed:", error);
      const apiMessage = axios.isAxiosError(error)
        ? (error.response?.data as { message?: string | string[] } | undefined)
            ?.message
        : undefined;
      const displayMessage = Array.isArray(apiMessage)
        ? apiMessage[0]
        : apiMessage;
      toast.error(
        displayMessage ||
          "Satış kaydedilemedi. Lütfen ağ bağlantısını kontrol edin.",
        { className: "font-medium" },
      );
    } finally {
      setProcessing(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleSuccessClose = () => {
    onPaymentSuccess?.();
    onClose();
  };

  const change = Math.max(0, Number(receivedAmount) - amountDue);

  if (isSuccess) {
    return (
      <PaymentSuccessView
        isOpen
        onClose={handleSuccessClose}
        onPrint={handlePrint}
        cart={receiptCart}
        total={receiptTotal}
        paymentMethod={paymentMethod}
        tendered={receiptTendered}
        change={receiptChange}
        receiptNo={receiptNo}
        barcodeValue={receiptBarcodeValue}
        cashierName={user ? `${user.firstName} ${user.lastName}` : "Kasiyer"}
        receiptSettings={receiptSettings}
      />
    );
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Ödeme İşlemi"
      size="xl"
      className="overflow-hidden"
      bodyClassName="p-0"
      footer={
        <Button
          type="button"
          size="lg"
          className="w-full bg-emerald-600 hover:bg-emerald-700 focus-visible:ring-emerald-500 text-white h-13 sm:h-14 text-base sm:text-lg font-black tracking-wide shadow-md shadow-emerald-600/20 active:scale-[0.99] motion-safe:transition-all motion-safe:duration-150 rounded-xl"
          onClick={handleComplete}
          loading={processing}
        >
          {isFullyCoveredByExchangeCredit
            ? "DEĞİŞİM SATIŞINI TAMAMLA"
            : "ÖDEMEYİ TAMAMLA"}
        </Button>
      }
    >
      {isFullyCoveredByExchangeCredit ? (
        <div className="p-6 sm:p-8 bg-white text-center space-y-4">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
            <ArrowLeftRight className="h-8 w-8" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-black text-zinc-900">
              Değişim Kredisi Tutarı Tamamen Karşılıyor
            </h3>
            <p className="text-sm font-medium text-zinc-500">
              Satış toplamı ({formatCurrency(total)}) değişim kredisi (
              {formatCurrency(exchangeCreditTotal)}) ile birebir mahsuplaşacaktır.
              Ek tahsilat gerekmez.
            </p>
          </div>
          <div className="mx-auto max-w-xs rounded-xl bg-zinc-50 border border-zinc-200/80 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">
              Ödenecek Kalan Tutar
            </p>
            <p className="text-3xl font-black text-emerald-600 tabular-nums mt-1">
              {formatCurrency(0)}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col md:flex-row bg-white">
          <PaymentMethodSelector
            selectedMethod={paymentMethod}
            onSelect={setPaymentMethod}
          />
          <PaymentAmountInput
            paymentMethod={paymentMethod}
            total={amountDue}
            saleTotal={total}
            exchangeCreditTotal={exchangeCreditTotal}
            receivedAmount={receivedAmount}
            onReceivedAmountChange={setReceivedAmount}
            change={change}
          />
        </div>
      )}
    </Modal>
  );
};

export const PaymentModal = ({
  isOpen,
  onClose,
  onPaymentSuccess,
  total,
  exchangeCreditTotal = 0,
  amountDue,
  exchangeReturnIds = [],
}: PaymentModalProps) => {
  if (!isOpen) return null;
  return (
    <PaymentModalContent
      onClose={onClose}
      onPaymentSuccess={onPaymentSuccess}
      total={total}
      exchangeCreditTotal={exchangeCreditTotal}
      amountDue={amountDue}
      exchangeReturnIds={exchangeReturnIds}
    />
  );
};
