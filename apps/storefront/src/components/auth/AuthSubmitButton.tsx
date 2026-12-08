"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface AuthSubmitButtonProps {
  loading: boolean;
  loadingLabel: string;
  label: string;
  disabled?: boolean;
  className?: string;
}

export function AuthSubmitButton({
  loading,
  loadingLabel,
  label,
  disabled = false,
  className,
}: AuthSubmitButtonProps) {
  return (
    <Button
      type="submit"
      className={cn(
        "h-12 w-full bg-stone-900 text-lg font-medium text-white hover:bg-amber-600",
        className,
      )}
      disabled={loading || disabled}
    >
      {loading ? (
        <>
          <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" />
          {loadingLabel}
        </>
      ) : (
        label
      )}
    </Button>
  );
}
