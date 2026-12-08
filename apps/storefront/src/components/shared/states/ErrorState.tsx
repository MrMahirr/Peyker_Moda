"use client";

import { AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title,
  message,
  onRetry,
  retryLabel = "Tekrar Dene",
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-rose-200/80 bg-rose-50/70 px-6 py-8 text-center",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600"
      >
        <AlertCircle className="h-5 w-5" />
      </div>
      {title && (
        <h3 className="mb-1 font-serif text-lg font-bold text-stone-900">
          {title}
        </h3>
      )}
      <p className="max-w-md text-sm font-medium leading-relaxed text-rose-800">
        {message}
      </p>
      {onRetry && (
        <Button
          type="button"
          variant="outline"
          onClick={onRetry}
          className="mt-5 min-h-[44px] gap-2 border-rose-200 bg-white text-rose-700 hover:bg-rose-100 hover:text-rose-800"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>{retryLabel}</span>
        </Button>
      )}
    </div>
  );
}
