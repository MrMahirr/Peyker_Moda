import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { ForgotPasswordContent } from "./ForgotPasswordContent";

export const metadata = buildPageMetadata({
  title: "Şifremi Unuttum",
  description: "Peyker Moda hesabınız için şifre sıfırlama bağlantısı isteyin.",
  path: "/sifremi-unuttum",
  noindex: true,
});

export default function ForgotPasswordPage() {
  return <ForgotPasswordContent />;
}
