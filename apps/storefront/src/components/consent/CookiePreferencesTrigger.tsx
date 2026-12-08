"use client";

import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConsent } from "./ConsentProvider";

interface CookiePreferencesTriggerProps {
  label?: string;
  className?: string;
}

export function CookiePreferencesTrigger({
  label = "Çerez Tercihlerini Yönet",
  className = "",
}: CookiePreferencesTriggerProps) {
  const { openPreferences } = useConsent();

  return (
    <Button
      type="button"
      variant="outline"
      onClick={openPreferences}
      className={`no-print min-h-[44px] gap-2 border-amber-500/70 bg-amber-50/70 text-amber-950 hover:bg-amber-100 focus-visible:ring-2 focus-visible:ring-amber-500 ${className}`}
    >
      <SlidersHorizontal className="h-4 w-4 text-amber-700" aria-hidden="true" />
      <span>{label}</span>
    </Button>
  );
}
