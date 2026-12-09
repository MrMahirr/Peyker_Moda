import { AppImage } from "@/components/ui/app-image";

export function PaymentLogosBar() {
  return (
    <div className="flex items-center">
      <AppImage
        src="/images/payment/logo_band_white.svg"
        alt="iyzico ile Öde, Mastercard, Visa, American Express ve Troy ile güvenli ödeme"
        width={456}
        height={32}
        className="h-6 w-auto opacity-95 sm:h-7"
      />
    </div>
  );
}
