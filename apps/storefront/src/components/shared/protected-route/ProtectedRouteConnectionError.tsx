"use client";

import Link from "next/link";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ProtectedRouteConnectionErrorProps {
  isRetrying: boolean;
  onRetry: () => Promise<void> | void;
}

export function ProtectedRouteConnectionError({
  isRetrying,
  onRetry,
}: ProtectedRouteConnectionErrorProps) {
  return (
    <div
      role="alert"
      className="flex min-h-screen items-center justify-center bg-stone-50 px-4 py-24 md:px-8 md:py-32"
    >
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-700">
          <AlertCircle className="h-7 w-7" aria-hidden="true" />
        </div>

        <h1 className="font-serif text-2xl font-bold text-stone-900">
          Bağlantı Sorunu
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-stone-600">
          Oturum bilgileriniz şu anda doğrulanamadı. İnternet bağlantınızı
          kontrol edip tekrar deneyin.
        </p>

        <div className="mt-6 space-y-3">
          <Button
            type="button"
            disabled={isRetrying}
            onClick={() => void onRetry()}
            className="h-12 w-full gap-2 bg-stone-900 text-base font-medium text-white hover:bg-amber-600 disabled:opacity-70"
          >
            {isRetrying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Bağlantı kontrol ediliyor...</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Tekrar Dene</span>
              </>
            )}
          </Button>

          <Button
            asChild
            variant="outline"
            className="h-12 w-full border-stone-300 bg-white text-base font-medium text-stone-800 hover:bg-stone-100"
          >
            <Link href="/">Ana Sayfaya Dön</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
