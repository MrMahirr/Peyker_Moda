"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type AuthAlertVariant = "error" | "success" | "info";

interface AuthAlertProps {
  id?: string;
  variant?: AuthAlertVariant;
  children: ReactNode;
  className?: string;
}

const VARIANT_CLASSES: Record<AuthAlertVariant, string> = {
  error: "border-red-200 bg-red-50 text-red-700",
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  info: "border-amber-200 bg-amber-50 text-amber-900",
};

export function AuthAlert({
  id,
  variant = "error",
  children,
  className,
}: AuthAlertProps) {
  return (
    <div
      id={id}
      role={variant === "error" ? "alert" : "status"}
      aria-live={variant === "error" ? "assertive" : "polite"}
      className={cn(
        "mb-6 rounded-lg border px-4 py-3 text-sm leading-relaxed",
        VARIANT_CLASSES[variant],
        className,
      )}
    >
      {children}
    </div>
  );
}
