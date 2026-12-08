"use client";

import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { useAuth } from "@/lib/auth/AuthProvider";
import { DeleteAccountCard } from "./security/DeleteAccountCard";
import { PasswordSecurityCard } from "./security/PasswordSecurityCard";
import { SessionsSecurityCard } from "./security/SessionsSecurityCard";

export default function SecurityContent() {
  const { customer } = useAuth();

  if (!customer) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-stone-100 bg-white">
        <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-stone-100 bg-white p-6 shadow-sm md:p-8"
    >
      <div className="mb-6">
        <h2 className="font-serif text-2xl font-bold text-stone-900">
          Güvenlik
        </h2>
        <p className="mt-1 text-sm text-stone-500">
          Şifre, oturum ve hesap güvenliğinizi buradan yönetebilirsiniz.
        </p>
      </div>

      <Separator className="mb-8" />

      <div className="space-y-6">
        <PasswordSecurityCard customer={customer} />
        <SessionsSecurityCard />
        <DeleteAccountCard customer={customer} />
      </div>
    </motion.div>
  );
}
