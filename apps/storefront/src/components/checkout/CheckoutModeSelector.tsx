"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, LogIn, Sparkles, UserCheck } from "lucide-react";

type CheckoutModeOption = "login" | "guest";

interface CheckoutModeSelectorProps {
  onContinueAsGuest: () => void;
}

/**
 * Giriş yapmamış kullanıcılar için ödeme sayfasının üst kısmında
 * "Giriş yap" veya "Misafir olarak devam et" seçimini sunar.
 */
export function CheckoutModeSelector({
  onContinueAsGuest,
}: CheckoutModeSelectorProps) {
  const router = useRouter();
  const [selectedMode, setSelectedMode] = useState<CheckoutModeOption>("guest");
  const loginOptionRef = useRef<HTMLButtonElement | null>(null);
  const guestOptionRef = useRef<HTMLButtonElement | null>(null);

  const handleSelectLogin = () => {
    setSelectedMode("login");
    router.push("/giris?returnUrl=/odeme");
  };

  const handleSelectGuest = () => {
    setSelectedMode("guest");
    onContinueAsGuest();
  };

  const handleRadioKeyDown = (
    current: CheckoutModeOption,
    event: KeyboardEvent<HTMLButtonElement>,
  ) => {
    if (
      event.key === "ArrowRight" ||
      event.key === "ArrowDown" ||
      event.key === "ArrowLeft" ||
      event.key === "ArrowUp"
    ) {
      event.preventDefault();
      const next: CheckoutModeOption = current === "guest" ? "login" : "guest";
      setSelectedMode(next);
      if (next === "login") {
        loginOptionRef.current?.focus();
      } else {
        guestOptionRef.current?.focus();
      }
    }
  };

  const isLoginSelected = selectedMode === "login";
  const isGuestSelected = selectedMode === "guest";

  return (
    <section
      aria-labelledby="checkout-mode-heading"
      className="mb-8 rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-amber-700">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Hızlı Ödeme Seçenekleri</span>
          </p>
          <h2
            id="checkout-mode-heading"
            className="mt-1 font-serif text-xl font-bold text-stone-900"
          >
            Nasıl devam etmek istersiniz?
          </h2>
        </div>
        <span className="text-xs text-stone-500">
          Üyelik oluşturmadan da güvenle sipariş verebilirsiniz.
        </span>
      </div>

      <div
        role="radiogroup"
        aria-labelledby="checkout-mode-heading"
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-2"
      >
        <button
          ref={loginOptionRef}
          type="button"
          role="radio"
          aria-checked={isLoginSelected}
          tabIndex={isLoginSelected ? 0 : -1}
          onClick={handleSelectLogin}
          onKeyDown={(e) => handleRadioKeyDown("login", e)}
          className={`group flex min-h-[72px] items-center justify-between gap-4 rounded-xl p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
            isLoginSelected
              ? "border-2 border-amber-500 bg-amber-50/50 hover:bg-amber-50"
              : "border border-stone-200 bg-stone-50/70 hover:border-stone-400 hover:bg-stone-100/70"
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors ${
                isLoginSelected
                  ? "bg-amber-600 text-white shadow-xs"
                  : "bg-white text-stone-700 ring-1 ring-stone-200 group-hover:bg-stone-900 group-hover:text-white group-hover:ring-stone-900"
              }`}
            >
              <LogIn className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-sm font-semibold text-stone-900">
                Giriş yap
              </span>
              <span className="mt-0.5 block text-xs leading-relaxed text-stone-500">
                Kayıtlı adresleriniz ve sipariş geçmişinizle hızlıca tamamlayın.
              </span>
            </div>
          </div>
          <ArrowRight
            className="h-4 w-4 shrink-0 text-stone-400 transition-transform group-hover:translate-x-0.5 group-hover:text-stone-900"
            aria-hidden="true"
          />
        </button>

        <button
          ref={guestOptionRef}
          type="button"
          role="radio"
          aria-checked={isGuestSelected}
          tabIndex={isGuestSelected ? 0 : -1}
          onClick={handleSelectGuest}
          onKeyDown={(e) => handleRadioKeyDown("guest", e)}
          className={`group flex min-h-[72px] items-center justify-between gap-4 rounded-xl p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
            isGuestSelected
              ? "border-2 border-amber-500 bg-amber-50/50 hover:bg-amber-50"
              : "border border-stone-200 bg-stone-50/70 hover:border-stone-400 hover:bg-stone-100/70"
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors ${
                isGuestSelected
                  ? "bg-amber-600 text-white shadow-xs"
                  : "bg-white text-stone-700 ring-1 ring-stone-200 group-hover:bg-stone-900 group-hover:text-white group-hover:ring-stone-900"
              }`}
            >
              <UserCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="flex items-center gap-2 text-sm font-semibold text-stone-900">
                <span>Misafir olarak devam et</span>
                {isGuestSelected && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Aktif
                  </span>
                )}
              </span>
              <span className="mt-0.5 block text-xs leading-relaxed text-stone-600">
                Aşağıdaki bilgileri doldurarak üye olmadan hemen sipariş verin.
              </span>
            </div>
          </div>
        </button>
      </div>
    </section>
  );
}
