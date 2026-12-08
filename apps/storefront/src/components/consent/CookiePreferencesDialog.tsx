"use client";

import { useState } from "react";
import Link from "next/link";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRestoreFocus } from "@/hooks/useRestoreFocus";
import { LEGAL_LINKS } from "@/lib/site/siteConfig";
import { useConsent } from "./ConsentProvider";
import type {
  CookieConsentState,
  OptionalConsentPreferences,
} from "./types";

interface CategoryConfig {
  key: "necessary" | keyof OptionalConsentPreferences;
  title: string;
  badge: string;
  description: string;
  locked?: boolean;
}

const CONSENT_CATEGORIES: readonly CategoryConfig[] = [
  {
    key: "necessary",
    title: "Zorunlu Çerezler ve Depolama",
    badge: "Her zaman aktif",
    description:
      "Sepet yönetimi, üye oturumu, ödeme yönlendirmesi ve tercih kaydı gibi sitenin temel işlevleri için zorunludur.",
    locked: true,
  },
  {
    key: "functional",
    title: "İşlevsel Çerezler",
    badge: "Şu an kullanılmıyor",
    description:
      "Kişiselleştirilmiş görünüm ve kullanıcı deneyimi tercihlerinin hatırlanması için kullanılır.",
  },
  {
    key: "analytics",
    title: "Analitik ve Performans Çerezleri",
    badge: "Şu an kullanılmıyor",
    description:
      "Site trafiğini ve sayfa performansını anonim istatistiklerle ölçmemize yardımcı olur.",
  },
  {
    key: "marketing",
    title: "Pazarlama ve Reklam Çerezleri",
    badge: "Şu an kullanılmıyor",
    description:
      "İlgi alanlarınıza uygun kampanya veya reklamların sunulması için kullanılır.",
  },
];

function CookiePreferencesForm({
  initialConsent,
  onSave,
  onAcceptAll,
  onRejectOptional,
  onClose,
}: {
  initialConsent: CookieConsentState | null;
  onSave: (prefs: OptionalConsentPreferences) => void;
  onAcceptAll: () => void;
  onRejectOptional: () => void;
  onClose: () => void;
}) {
  const [prefs, setPrefs] = useState<OptionalConsentPreferences>({
    functional: initialConsent?.functional ?? false,
    analytics: initialConsent?.analytics ?? false,
    marketing: initialConsent?.marketing ?? false,
  });

  const toggleCategory = (key: keyof OptionalConsentPreferences) => {
    setPrefs((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  return (
    <>
      <div className="max-h-[60vh] space-y-3 overflow-y-auto px-6 py-4">
        {CONSENT_CATEGORIES.map((category) => {
          const isChecked =
            category.key === "necessary" ? true : prefs[category.key];

          return (
            <div
              key={category.key}
              className="flex items-start justify-between gap-4 rounded-xl border border-stone-200 bg-stone-50/70 p-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-stone-900">
                    {category.title}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      category.locked
                        ? "bg-amber-100 text-amber-900"
                        : "bg-stone-200/80 text-stone-600"
                    }`}
                  >
                    {category.badge}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-stone-600">
                  {category.description}
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={isChecked}
                aria-label={category.title}
                disabled={category.locked}
                onClick={() => {
                  if (category.key !== "necessary") {
                    toggleCategory(category.key);
                  }
                }}
                className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 ${
                  isChecked
                    ? "border-stone-900 bg-stone-900"
                    : "border-stone-300 bg-stone-200"
                } ${category.locked ? "cursor-not-allowed opacity-70" : "cursor-pointer"}`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                    isChecked ? "translate-x-5" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          );
        })}

        <p className="pt-1 text-xs leading-relaxed text-stone-500">
          Kullandığımız depolama teknolojileri hakkında ayrıntılı bilgi için{" "}
          <Link
            href={LEGAL_LINKS.CEREZ_POLITIKASI}
            onClick={onClose}
            className="font-medium text-amber-800 underline underline-offset-4 hover:text-amber-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-sm"
          >
            Çerez Politikamızı
          </Link>{" "}
          inceleyebilirsiniz.
        </p>
      </div>

      <div className="flex flex-col gap-2.5 border-t border-stone-200 bg-stone-50/70 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            onClick={onRejectOptional}
            className="min-h-[44px] border border-stone-900 bg-stone-900 text-white hover:bg-stone-800 focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            Yalnız zorunlu
          </Button>
          <Button
            type="button"
            onClick={onAcceptAll}
            className="min-h-[44px] border border-stone-900 bg-stone-900 text-white hover:bg-stone-800 focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            Tümünü kabul et
          </Button>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => onSave(prefs)}
          className="min-h-[44px] border-amber-600/80 bg-amber-50 text-amber-950 hover:bg-amber-100 focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          Tercihleri kaydet
        </Button>
      </div>
    </>
  );
}

export function CookiePreferencesDialog() {
  const { onOpenAutoFocus, onCloseAutoFocus } = useRestoreFocus();
  const {
    consent,
    isPreferencesOpen,
    closePreferences,
    savePreferences,
    acceptAll,
    rejectOptional,
  } = useConsent();

  return (
    <DialogPrimitive.Root
      open={isPreferencesOpen}
      onOpenChange={(open) => {
        if (!open) closePreferences();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="no-print fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
          className="no-print fixed top-1/2 left-1/2 z-50 w-full max-w-[min(36rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl focus:outline-none"
        >
          <div className="flex items-start justify-between gap-4 border-b border-stone-200 px-6 py-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-amber-700">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span className="text-xs font-semibold uppercase tracking-[0.16em]">
                  Gizlilik Tercihleri
                </span>
              </div>
              <DialogPrimitive.Title className="font-serif text-xl font-bold text-stone-900">
                Çerez Tercihlerinizi Yönetin
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="text-sm text-stone-600">
                Hangi çerez kategorilerine izin vermek istediğinizi aşağıdan
                seçebilirsiniz.
              </DialogPrimitive.Description>
            </div>

            <DialogPrimitive.Close
              aria-label="Kapat"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>

          {isPreferencesOpen && (
            <CookiePreferencesForm
              initialConsent={consent}
              onSave={savePreferences}
              onAcceptAll={acceptAll}
              onRejectOptional={rejectOptional}
              onClose={closePreferences}
            />
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
