"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";
import { LegalDocument } from "@/components/legal";
import { Button } from "@/components/ui/button";
import {
  CART_ITEMS_UNAVAILABLE_CODE,
  extractUnavailableItemsFromApiError,
} from "@/components/checkout/utils/checkoutPayload";
import { isApiError } from "@/lib/api/apiError";
import { clearAuthSession, redirectToLogin } from "@/lib/api/authStorage";
import type { CartUnavailableItem } from "@/lib/api/types";
import {
  STORE_LEGAL_INFO_INCOMPLETE_CODE,
  STORE_LEGAL_INFO_INCOMPLETE_MESSAGE,
} from "@/lib/api/companyService";
import { fetchCheckoutLegalPreview } from "@/lib/api/legalService";
import {
  formatLegalVersionDate,
  type LegalCheckoutPreviewPayload,
  type LegalCheckoutPreviewResponse,
} from "@/lib/legal";

export type CheckoutLegalTab = "preInformation" | "distanceSales";

interface CheckoutLegalModalProps {
  open: boolean;
  activeTab: CheckoutLegalTab;
  onTabChange: (tab: CheckoutLegalTab) => void;
  onOpenChange: (open: boolean) => void;
  onAcceptAndClose: (version: string) => void;
  onVersionResolved?: (version: string) => void;
  onStoreOrdersBlocked?: (message: string) => void;
  onCartItemsUnavailable?: (
    message: string,
    items: CartUnavailableItem[],
  ) => void;
  previewPayload: LegalCheckoutPreviewPayload;
  legalVersion: string;
}

interface CheckoutLegalModalBodyProps {
  activeTab: CheckoutLegalTab;
  onTabChange: (tab: CheckoutLegalTab) => void;
  onClose: () => void;
  onAcceptAndClose: (version: string) => void;
  onVersionResolved?: (version: string) => void;
  onStoreOrdersBlocked?: (message: string) => void;
  onCartItemsUnavailable?: (
    message: string,
    items: CartUnavailableItem[],
  ) => void;
  previewPayload: LegalCheckoutPreviewPayload;
  legalVersion: string;
}

const TAB_TITLES: Record<CheckoutLegalTab, string> = {
  preInformation: "Ön Bilgilendirme Formu",
  distanceSales: "Mesafeli Satış Sözleşmesi",
};

function CheckoutLegalModalBody({
  activeTab,
  onTabChange,
  onClose,
  onAcceptAndClose,
  onVersionResolved,
  onStoreOrdersBlocked,
  onCartItemsUnavailable,
  previewPayload,
  legalVersion,
}: CheckoutLegalModalBodyProps) {
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [preview, setPreview] = useState<LegalCheckoutPreviewResponse | null>(
    null,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isCartUnavailableError, setIsCartUnavailableError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [viewedTabs, setViewedTabs] = useState<
    Record<CheckoutLegalTab, boolean>
  >({
    preInformation: false,
    distanceSales: false,
  });

  const activeTabRef = useRef<CheckoutLegalTab>(activeTab);
  const payloadRef = useRef<LegalCheckoutPreviewPayload>(previewPayload);
  const onVersionResolvedRef = useRef(onVersionResolved);
  const onStoreOrdersBlockedRef = useRef(onStoreOrdersBlocked);
  const onCartItemsUnavailableRef = useRef(onCartItemsUnavailable);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    payloadRef.current = previewPayload;
  }, [previewPayload]);

  useEffect(() => {
    onVersionResolvedRef.current = onVersionResolved;
  }, [onVersionResolved]);

  useEffect(() => {
    onStoreOrdersBlockedRef.current = onStoreOrdersBlocked;
  }, [onStoreOrdersBlocked]);

  useEffect(() => {
    onCartItemsUnavailableRef.current = onCartItemsUnavailable;
  }, [onCartItemsUnavailable]);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    const loadPreview = async () => {
      try {
        const result = await fetchCheckoutLegalPreview(
          payloadRef.current,
          controller.signal,
        );
        if (cancelled) return;

        setPreview(result);
        setErrorMessage(null);
        setIsCartUnavailableError(false);
        setStatus("ready");
        setViewedTabs((prev) => ({
          ...prev,
          [activeTabRef.current]: true,
        }));
        onVersionResolvedRef.current?.(result.version);
      } catch (caught: unknown) {
        if (cancelled || controller.signal.aborted) return;

        if (isApiError(caught) && caught.status === 401) {
          clearAuthSession();
          redirectToLogin("/odeme");
          return;
        }

        if (
          isApiError(caught) &&
          caught.code === STORE_LEGAL_INFO_INCOMPLETE_CODE
        ) {
          onStoreOrdersBlockedRef.current?.(
            caught.message || STORE_LEGAL_INFO_INCOMPLETE_MESSAGE,
          );
        }

        if (
          isApiError(caught) &&
          caught.code === CART_ITEMS_UNAVAILABLE_CODE
        ) {
          const unavailable = extractUnavailableItemsFromApiError(caught);
          const unavailableMsg =
            caught.message ||
            "Sepetinizdeki bazı ürünler artık satın alınamıyor.";
          setIsCartUnavailableError(true);
          onCartItemsUnavailableRef.current?.(unavailableMsg, unavailable);
        } else {
          setIsCartUnavailableError(false);
        }

        const message = isApiError(caught)
          ? caught.message
          : caught instanceof Error && caught.message
            ? caught.message
            : "Sözleşme metinleri şu anda yüklenemedi. Lütfen tekrar deneyin.";
        setErrorMessage(message);
        setStatus("error");
      }
    };

    void loadPreview();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [retryCount]);

  const handleTabSelect = (tab: CheckoutLegalTab) => {
    onTabChange(tab);
    if (status === "ready") {
      setViewedTabs((prev) => (prev[tab] ? prev : { ...prev, [tab]: true }));
    }
  };

  const handleRetry = () => {
    setStatus("loading");
    setErrorMessage(null);
    setRetryCount((prev) => prev + 1);
  };

  const activeDocument = preview ? preview.documents[activeTab] : null;
  const resolvedVersion = preview?.version || legalVersion;
  const formattedVersionDate = formatLegalVersionDate(resolvedVersion);
  const hasViewedBoth = viewedTabs.preInformation && viewedTabs.distanceSales;
  const canAccept = status === "ready" && Boolean(preview) && hasViewedBoth;
  const otherTab: CheckoutLegalTab =
    activeTab === "preInformation" ? "distanceSales" : "preInformation";

  return (
    <>
      {/* Header */}
      <div className="flex items-start justify-between gap-4 border-b border-stone-200 px-5 py-4 sm:px-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-amber-700">
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-[0.16em]">
              Sipariş Sözleşmeleri
              {formattedVersionDate ? ` • Yürürlük ${formattedVersionDate}` : ""}
            </span>
          </div>
          <DialogPrimitive.Title className="font-serif text-xl font-bold text-stone-900">
            {activeDocument?.title || TAB_TITLES[activeTab]}
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="text-xs text-stone-500">
            Metin mevcut sepet, teslimat ve sunucu tarafından hesaplanan tutar
            bilgilerinizle oluşturulmuştur.
          </DialogPrimitive.Description>
        </div>

        <DialogPrimitive.Close
          aria-label="Kapat"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </DialogPrimitive.Close>
      </div>

      {/* Document Switcher Tabs */}
      <div
        role="tablist"
        aria-label="Sözleşme belgeleri"
        className="grid grid-cols-2 gap-2 border-b border-stone-200 bg-stone-50 px-5 py-2.5 sm:px-6"
      >
        {(["preInformation", "distanceSales"] as const).map((tab) => {
          const isSelected = activeTab === tab;
          const isViewed = viewedTabs[tab];
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => handleTabSelect(tab)}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:text-sm ${
                isSelected
                  ? "bg-stone-900 text-white shadow-xs"
                  : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
              }`}
            >
              <span>{TAB_TITLES[tab]}</span>
              {isViewed && (
                <Check
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isSelected ? "text-amber-300" : "text-emerald-600"
                  }`}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
        {status === "loading" && (
          <div
            role="status"
            aria-live="polite"
            className="flex min-h-[240px] flex-col items-center justify-center gap-3 text-center"
          >
            <Loader2
              className="h-7 w-7 animate-spin text-amber-600"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-stone-700">
              Sözleşme metinleri hazırlanıyor...
            </p>
            <p className="text-xs text-stone-500">
              Güncel sepet ve tutar bilgileriniz sunucudan doğrulanıyor.
            </p>
          </div>
        )}

        {status === "error" && (
          <div
            role="alert"
            className="flex min-h-[240px] flex-col items-center justify-center gap-3 text-center"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="font-serif text-base font-semibold text-stone-900">
                Sözleşme metinleri yüklenemedi
              </p>
              <p className="max-w-md text-sm text-stone-600">
                {errorMessage ||
                  "Lütfen bağlantınızı kontrol edip tekrar deneyin."}
              </p>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
              {isCartUnavailableError && (
                <Button
                  asChild
                  className="min-h-[44px] gap-2 bg-stone-900 text-white hover:bg-amber-600"
                >
                  <Link href="/sepet" onClick={onClose}>
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    <span>Sepete Dön</span>
                  </Link>
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={handleRetry}
                className="min-h-[44px] gap-2 border-stone-300 bg-white text-stone-800 hover:border-amber-500 hover:bg-amber-50/50"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Tekrar Dene</span>
              </Button>
            </div>
          </div>
        )}

        {status === "ready" && activeDocument && (
          <LegalDocument document={activeDocument} compact />
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex flex-col gap-3 border-t border-stone-200 bg-stone-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="text-xs text-stone-600" aria-live="polite">
          {status === "ready" && !hasViewedBoth ? (
            <button
              type="button"
              onClick={() => handleTabSelect(otherTab)}
              className="rounded-sm text-left font-medium text-amber-800 underline decoration-amber-500/70 underline-offset-4 transition-colors hover:text-amber-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              Diğer belgeyi de okuyun ({TAB_TITLES[otherTab]})
            </button>
          ) : status === "ready" ? (
            <span className="font-medium text-emerald-700">
              Her iki belge görüntülendi.
            </span>
          ) : null}
        </div>

        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="min-h-[44px] border-stone-300 bg-white text-stone-800 hover:bg-stone-100"
          >
            Kapat
          </Button>
          <Button
            type="button"
            disabled={!canAccept}
            onClick={() => {
              if (preview && canAccept) {
                onAcceptAndClose(preview.version);
              }
            }}
            className="min-h-[44px] gap-2 bg-stone-900 text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>Okudum, Onaylıyorum</span>
          </Button>
        </div>
      </div>
    </>
  );
}

export function CheckoutLegalModal({
  open,
  activeTab,
  onTabChange,
  onOpenChange,
  onAcceptAndClose,
  onVersionResolved,
  onStoreOrdersBlocked,
  onCartItemsUnavailable,
  previewPayload,
  legalVersion,
}: CheckoutLegalModalProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="no-print fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content className="no-print fixed top-1/2 left-1/2 z-50 flex max-h-[88vh] w-[calc(100%-1.5rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl focus:outline-none">
          {open && (
            <CheckoutLegalModalBody
              activeTab={activeTab}
              onTabChange={onTabChange}
              onClose={() => onOpenChange(false)}
              onAcceptAndClose={onAcceptAndClose}
              onVersionResolved={onVersionResolved}
              onStoreOrdersBlocked={onStoreOrdersBlocked}
              onCartItemsUnavailable={onCartItemsUnavailable}
              previewPayload={previewPayload}
              legalVersion={legalVersion}
            />
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
