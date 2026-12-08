"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  FileText,
  Loader2,
} from "lucide-react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { LegalDocument, LegalPrintButton } from "@/components/legal";
import ProtectedRoute from "@/components/shared/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { isApiError } from "@/lib/api/apiError";
import { getOrderContract } from "@/lib/api/legalService";
import {
  formatDateTimeTr,
  formatLegalVersionDate,
  type OrderContractResponse,
} from "@/lib/legal";

type ContractViewTab = "distanceSales" | "preInformation";

function OrderContractContent({ orderId }: { orderId: string }) {
  const [contractData, setContractData] =
    useState<OrderContractResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] =
    useState<ContractViewTab>("distanceSales");

  useEffect(() => {
    let isMounted = true;

    const loadContract = async () => {
      try {
        const result = await getOrderContract(orderId);
        if (!isMounted) return;
        setContractData(result);
        setErrorMessage(null);
      } catch (caught: unknown) {
        if (!isMounted) return;
        if (isApiError(caught)) {
          setErrorMessage(caught.message);
        } else if (caught instanceof Error && caught.message) {
          setErrorMessage(caught.message);
        } else {
          setErrorMessage("Sipariş sözleşmesi yüklenirken bir hata oluştu.");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    void loadContract();

    return () => {
      isMounted = false;
    };
  }, [orderId]);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
        <p className="text-sm text-stone-500">
          Sipariş sözleşmesi yükleniyor...
        </p>
      </div>
    );
  }

  if (errorMessage || !contractData) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-xs">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-700">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="font-serif text-xl font-bold text-stone-900">
          Sözleşme Kaydı Görüntülenemedi
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          {errorMessage || "Bu sipariş için sözleşme kaydı bulunmamaktadır."}
        </p>
        <div className="mt-6">
          <Button
            asChild
            className="min-h-[44px] bg-stone-900 text-white hover:bg-amber-700"
          >
            <Link href="/profil?tab=orders">Siparişlerime Dön</Link>
          </Button>
        </div>
      </div>
    );
  }

  const activeDocument =
    activeTab === "distanceSales"
      ? contractData.documents.distanceSales
      : contractData.documents.preInformation;
  const formattedAcceptedAt = formatDateTimeTr(
    contractData.acceptedAt || contractData.createdAt,
  );
  const formattedVersionDate = formatLegalVersionDate(contractData.version);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Top Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/profil?tab=orders"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-sm text-sm font-medium text-stone-600 transition-colors hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Siparişlerime Dön</span>
        </Link>

        <LegalPrintButton label="Sözleşmeyi Yazdır" />
      </div>

      {/* Header Summary Card */}
      <div className="rounded-2xl border border-stone-200/90 bg-white p-6 shadow-xs sm:p-8 print:border-none print:p-0 print:shadow-none">
        <div className="flex flex-col gap-4 border-b border-stone-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-amber-700">
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-[0.18em]">
                Sipariş #{contractData.orderNumber}
              </span>
            </div>
            <h1 className="font-serif text-2xl font-bold text-stone-900 sm:text-3xl">
              {activeDocument.title}
            </h1>
            <p className="text-sm text-stone-600">
              Sipariş anında elektronik ortamda onaylanan ve dondurulan kalıcı
              sözleşme kaydıdır.
            </p>
          </div>

          <div className="flex flex-col gap-1.5 text-xs text-stone-600 sm:items-end">
            {formattedAcceptedAt && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 font-medium text-stone-800">
                <Calendar
                  className="h-3.5 w-3.5 text-amber-700"
                  aria-hidden="true"
                />
                Onay: {formattedAcceptedAt}
              </span>
            )}
            {formattedVersionDate && (
              <span className="text-stone-500">
                Metin Sürümü: {formattedVersionDate}
              </span>
            )}
          </div>
        </div>

        {/* Document Switcher */}
        <div
          role="tablist"
          aria-label="Sipariş sözleşme belgeleri"
          className="no-print my-6 grid grid-cols-1 gap-2 sm:grid-cols-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "distanceSales"}
            onClick={() => setActiveTab("distanceSales")}
            className={`min-h-[44px] rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
              activeTab === "distanceSales"
                ? "bg-stone-900 text-white shadow-xs"
                : "border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
            }`}
          >
            {contractData.documents.distanceSales.title ||
              "Mesafeli Satış Sözleşmesi"}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "preInformation"}
            onClick={() => setActiveTab("preInformation")}
            className={`min-h-[44px] rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
              activeTab === "preInformation"
                ? "bg-stone-900 text-white shadow-xs"
                : "border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
            }`}
          >
            {contractData.documents.preInformation.title ||
              "Ön Bilgilendirme Formu"}
          </button>
        </div>

        <div className="pt-2">
          <LegalDocument document={activeDocument} />
        </div>
      </div>
    </div>
  );
}

export default function OrderContractPage() {
  const params = useParams<{ id: string }>();
  const orderId = typeof params?.id === "string" ? params.id : "";

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-stone-50 font-sans text-stone-900 selection:bg-amber-200/70">
        <Header />
        <main
          id="main-content"
          tabIndex={-1}
          className="container mx-auto px-4 pt-28 pb-16 outline-none md:px-8 md:pt-32"
        >
          {orderId ? (
            <OrderContractContent orderId={orderId} />
          ) : (
            <div className="mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-8 text-center">
              <p className="text-sm text-stone-600">
                Geçersiz sipariş bağlantısı.
              </p>
            </div>
          )}
        </main>
        <Footer />
      </div>
    </ProtectedRoute>
  );
}
