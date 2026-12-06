import type { Variants } from "framer-motion";
import type { PaymentResultCopy, PaymentResultViewState } from "./types";

export const POLL_INTERVAL_MS = 3000;
export const MAX_POLL_ATTEMPTS = 20;

export const paymentResultCardVariants: Variants = {
  hidden: { opacity: 0, y: 16, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] },
  },
};

export const paymentResultIconVariants: Variants = {
  hidden: { opacity: 0, scale: 0.85 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] },
  },
};

export const paymentResultContentVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.25, ease: [0.22, 1, 0.36, 1] },
  },
};

export const PAYMENT_RESULT_COPY: Record<
  PaymentResultViewState,
  PaymentResultCopy
> = {
  loading: {
    badgeLabel: "Doğrulama",
    title: "Ödemeniz Doğrulanıyor",
    description:
      "Ödeme durumunuz sunucumuzda kontrol ediliyor. Lütfen sayfayı kapatmayın.",
  },
  pending: {
    badgeLabel: "İşlemde",
    title: "Ödemeniz Doğrulanıyor",
    description:
      "Ödeme kuruluşundan onay bekleniyor. Durumunuz birkaç saniye içinde otomatik olarak güncellenecektir.",
  },
  pending_timeout: {
    badgeLabel: "Doğrulama Sürüyor",
    title: "Ödemeniz Hâlâ Doğrulanıyor",
    description:
      "Ödemeniz hâlâ doğrulanıyor. Siparişlerim sayfasından takip edebilirsiniz.",
  },
  paid: {
    badgeLabel: "Onaylandı",
    title: "Ödemeniz Başarıyla Tamamlandı",
    description:
      "Siparişiniz onaylandı ve hazırlanma aşamasına alındı. Sipariş detaylarını hesabınızdan takip edebilirsiniz.",
  },
  failed: {
    badgeLabel: "Başarısız",
    title: "Ödeme Tamamlanamadı",
    description:
      "Ödeme işlemi onaylanamadı. Sepetiniz korundu; uygun durumdaysa ödemeyi tekrar deneyebilir veya sepetinize dönebilirsiniz.",
  },
  cancelled: {
    badgeLabel: "İptal Edildi",
    title: "Sipariş İptal Edildi",
    description:
      "Sipariş iptal edildi veya ödeme rezervasyon süresi doldu. Sepetinize dönerek işleminizi yeniden başlatabilirsiniz.",
  },
  unauthenticated: {
    badgeLabel: "Oturum Gerekli",
    title: "Ödeme Sonucunu Görüntülemek İçin Giriş Yapın",
    description:
      "Sipariş ve ödeme durumunuzu güvenle görüntüleyebilmek için hesabınıza giriş yapmanız gerekmektedir.",
  },
  missing_order: {
    badgeLabel: "Bilgilendirme",
    title: "Sipariş Bilgisi Bulunamadı",
    description:
      "Görüntülenecek bir sipariş bağlantısı bulunamadı. Mevcut siparişlerinizin durumunu Siparişlerim sayfasından kontrol edebilirsiniz.",
  },
  error: {
    badgeLabel: "Durum Alınamadı",
    title: "Ödeme Durumu Kontrol Edilemedi",
    description:
      "Siparişin ödeme durumu şu anda doğrulanamadı. Tekrar kontrol edebilir veya Siparişlerim sayfasından güncel durumunuzu inceleyebilirsiniz.",
  },
};

export function getLoadingHintDescription(statusHint: string | null): string {
  if (statusHint === "success") {
    return "Ödeme onayınız sunucumuzda doğrulanıyor. Lütfen sayfayı kapatmayın.";
  }
  if (statusHint === "failure") {
    return "Ödeme işleminizin sonucu sunucumuzda kontrol ediliyor. Lütfen bekleyin.";
  }
  return PAYMENT_RESULT_COPY.loading.description;
}
