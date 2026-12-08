import type { Metadata } from "next";
import { ForgotPasswordContent } from "./ForgotPasswordContent";

export const metadata: Metadata = {
  title: "Şifremi Unuttum | Peyker Moda",
  description: "Peyker Moda hesabınız için şifre sıfırlama bağlantısı isteyin.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function ForgotPasswordPage() {
  return <ForgotPasswordContent />;
}
