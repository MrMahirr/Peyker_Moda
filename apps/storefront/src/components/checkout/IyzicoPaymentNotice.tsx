import { AppImage } from "@/components/ui/app-image";
import { Lock } from "lucide-react";

export function IyzicoPaymentNotice() {
  return (
    <div className="space-y-3 rounded-xl border border-stone-200/90 bg-stone-50/90 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AppImage
          src="/images/payment/iyzico_ile_ode_colored_horizontal.svg"
          alt="iyzico ile Öde"
          width={210}
          height={31}
          className="h-7 w-auto"
        />
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600">
          <Lock className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
          3D Secure destekli ödeme
        </span>
      </div>
      <p className="text-sm leading-relaxed text-stone-600">
        Kart bilgileriniz iyzico&apos;nun güvenli ödeme sayfasında işlenir;
        sitemizde saklanmaz.
      </p>
    </div>
  );
}
