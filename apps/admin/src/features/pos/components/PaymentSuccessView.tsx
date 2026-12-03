import { useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, ArrowRight, CheckCircle2, Printer } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Receipt } from "@/components/shared/Receipt";
import { PrintPageStyle } from "@/hooks/usePrintPageSize";
import { DEFAULT_TAX_RATE, useTaxRate } from "@/hooks/useTaxRate";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/utils/formatters";
import type { CartItem } from "@/context/PosContext";
import type { StoreSettings } from "@/features/settings/services/settings.service";
import type { PosPaymentMethod } from "./payment.types";

interface PaymentSuccessViewProps {
  isOpen: boolean;
  onClose: () => void;
  onPrint: () => void;
  cart: CartItem[];
  total: number;
  paymentMethod: PosPaymentMethod;
  tendered?: number;
  change?: number;
  receiptNo: string;
  barcodeValue: string;
  cashierName: string;
  receiptSettings: StoreSettings | null;
}

export const PaymentSuccessView = ({
  isOpen,
  onClose,
  onPrint,
  cart,
  total,
  paymentMethod,
  tendered,
  change,
  receiptNo,
  barcodeValue,
  cashierName,
  receiptSettings,
}: PaymentSuccessViewProps) => {
  const { taxRate, status: taxRateStatus, retry: retryTaxRate } = useTaxRate();
  const [receiptDate] = useState(() => new Date());

  const receiptProps = {
    cart,
    total,
    paymentMethod,
    tendered,
    change,
    date: receiptDate,
    receiptNo,
    barcodeValue,
    cashierName,
    headerText: receiptSettings?.receiptHeader,
    address: receiptSettings?.receiptAddress,
    phone: receiptSettings?.receiptPhone,
    footerText: receiptSettings?.receiptFooter,
    taxRate,
    taxRateStatus,
    showLogo: receiptSettings?.receiptShowLogo,
    logoUrl: receiptSettings?.storeLogo,
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        size="lg"
        closeButton
        className="bg-zinc-100 border border-zinc-200/80"
        bodyClassName="p-0 flex flex-col overflow-hidden"
      >
        {/* Success Header */}
        <div className="bg-white p-5 sm:p-7 text-center shrink-0 shadow-xs border-b border-zinc-200/80 relative z-10">
          <div className="w-14 h-14 bg-emerald-50 rounded-2xl flex items-center justify-center mx-auto mb-3.5 text-emerald-600 ring-4 ring-emerald-50">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-zinc-900 tracking-tight">
            Ödeme Tamamlandı!
          </h2>
          <p className="text-sm font-medium text-zinc-500 mt-1 mb-5">
            Satış belgesi oluşturuldu ve kaydedildi.
          </p>

          {paymentMethod === "cash" && typeof tendered === "number" && (
            <div className="mb-5 grid grid-cols-2 gap-2.5 rounded-xl bg-zinc-50 border border-zinc-200/80 p-3 text-left">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Alınan
                </p>
                <p className="text-base font-black text-zinc-900 tabular-nums mt-0.5">
                  {formatCurrency(tendered)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Para Üstü
                </p>
                <p
                  className={cn(
                    "text-base font-black tabular-nums mt-0.5",
                    (change ?? 0) > 0 ? "text-emerald-600" : "text-zinc-500",
                  )}
                >
                  {formatCurrency(change ?? 0)}
                </p>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Button
              type="button"
              variant="secondary"
              onClick={onPrint}
              className="min-h-12 font-bold text-sm bg-zinc-100 border-transparent hover:bg-zinc-200 rounded-xl"
            >
              <Printer className="h-4 w-4 text-zinc-600" />
              Fişi Gör/Yazdır
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={onClose}
              className="min-h-12 font-bold text-sm bg-zinc-900 hover:bg-zinc-800 text-white border-transparent rounded-xl"
            >
              Yeni Satış
              <ArrowRight className="h-4 w-4 opacity-80" />
            </Button>
          </div>
        </div>

        {/* Receipt Preview Area (Scrollable) — sadece görsel önizleme,
            gerçek yazdırma çıktısı değil (aşağıdaki portal'a bakın). */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 flex flex-col items-center bg-zinc-100/80 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {taxRateStatus === "error" && (
            <div
              role="status"
              className="mb-3 w-full max-w-xs flex items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-amber-50/90 px-2.5 py-1.5 text-[11px] text-amber-800"
            >
              <span className="flex items-center gap-1.5 min-w-0 leading-snug">
                <AlertTriangle
                  className="h-3.5 w-3.5 shrink-0 text-amber-600"
                  aria-hidden="true"
                />
                <span>
                  KDV oranı alınamadı, varsayılan %{DEFAULT_TAX_RATE} gösteriliyor
                </span>
              </span>
              <button
                type="button"
                onClick={() => void retryTaxRate()}
                className="shrink-0 font-semibold text-amber-900 underline underline-offset-2 hover:text-amber-700 cursor-pointer"
              >
                Tekrar dene
              </button>
            </div>
          )}
          <div className="shadow-xl rounded-sm overflow-hidden pointer-events-none select-none origin-top border border-zinc-200/60 theme-light-surface">
            <Receipt {...receiptProps} />
          </div>
        </div>
      </Modal>

      {/* Gerçek yazdırma çıktısı: #print-root'a portallanır (bkz. index.html
          ve index.css @media print). Bu, yukarıdaki dekoratif önizleme
          sarmalayıcısının (scale/overflow/scroll) yazdırma sırasında yol
          açtığı kırpma/boşluk sorunlarından tamamen izole tutar. */}
      {isOpen &&
        createPortal(
          <>
            <PrintPageStyle page="receipt-58mm" />
            <Receipt {...receiptProps} />
          </>,
          document.getElementById("print-root") ?? document.body,
        )}
    </>
  );
};
