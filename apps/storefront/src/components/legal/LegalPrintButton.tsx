"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

interface LegalPrintButtonProps {
  label?: string;
  className?: string;
}

export function LegalPrintButton({
  label = "Yazdır",
  className = "",
}: LegalPrintButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => window.print()}
      className={`no-print min-h-[44px] gap-2 border-stone-300 bg-white text-stone-800 hover:border-amber-500 hover:bg-amber-50/50 hover:text-stone-950 focus-visible:ring-2 focus-visible:ring-amber-500 ${className}`}
    >
      <Printer className="h-4 w-4 text-amber-700" aria-hidden="true" />
      <span>{label}</span>
    </Button>
  );
}
