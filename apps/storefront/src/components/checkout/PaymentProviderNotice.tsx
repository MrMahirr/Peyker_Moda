import { Lock } from "lucide-react";

export function PaymentProviderNotice() {
  return (
    <div className="space-y-3 rounded-xl border border-stone-200/90 bg-stone-50/90 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-800">
          <Lock className="h-4 w-4 text-amber-700" aria-hidden="true" />
          Güvenli kart ödemesi
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600">
          3D Secure destekli ödeme
        </span>
      </div>
      <p className="text-sm leading-relaxed text-stone-600">
        Ödemeniz lisanslı ödeme kuruluşunun güvenli sayfasında alınır; kart bilgileriniz bize ulaşmaz.
      </p>
    </div>
  );
}
