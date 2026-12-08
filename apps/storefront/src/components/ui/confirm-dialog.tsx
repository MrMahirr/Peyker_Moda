"use client";

import * as React from "react";
import { AlertTriangle, Info, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export type ConfirmDialogTone = "default" | "danger";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  loadingLabel?: string;
  tone?: ConfirmDialogTone;
  icon?: React.ReactNode;
  error?: string | null;
  loading?: boolean;
  /**
   * When true (default whenever `loading` is not externally controlled),
   * ConfirmDialog tracks async `onConfirm`, closes on success, and forwards
   * unexpected errors to `onError` while keeping the dialog open.
   */
  autoCloseOnConfirm?: boolean;
  onConfirm: () => void | Promise<void>;
  onError?: (error: unknown) => void;
  onCloseAutoFocus?: React.ComponentProps<typeof DialogContent>["onCloseAutoFocus"];
  children?: React.ReactNode;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Onayla",
  cancelLabel = "Vazgeç",
  loadingLabel = "İşleniyor...",
  tone = "default",
  icon,
  error,
  loading,
  autoCloseOnConfirm,
  onConfirm,
  onError,
  onCloseAutoFocus,
  children,
}: ConfirmDialogProps) {
  const [internalLoading, setInternalLoading] = React.useState(false);
  const isBusy = Boolean(loading || internalLoading);
  const shouldAutoClose = autoCloseOnConfirm ?? loading === undefined;

  const handleOpenChange = (nextOpen: boolean) => {
    if (isBusy) return;
    onOpenChange(nextOpen);
  };

  const handleConfirm = async () => {
    if (isBusy) return;

    if (!shouldAutoClose) {
      await onConfirm();
      return;
    }

    setInternalLoading(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (caughtError: unknown) {
      if (onError) {
        onError(caughtError);
      } else {
        console.error(caughtError);
      }
    } finally {
      setInternalLoading(false);
    }
  };

  const isDanger = tone === "danger";

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        overlayClassName="no-print bg-stone-950/60 backdrop-blur-[2px]"
        onCloseAutoFocus={onCloseAutoFocus}
        onEscapeKeyDown={(event) => {
          if (isBusy) event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          if (isBusy) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (isBusy) event.preventDefault();
        }}
        className="no-print max-w-[min(28rem,calc(100%-2rem))] gap-0 overflow-hidden rounded-2xl border-stone-200 bg-white p-0 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-stone-200 px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <div
              className={cn(
                "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                isDanger
                  ? "bg-rose-50 text-rose-600"
                  : "bg-amber-50 text-amber-600",
              )}
            >
              {icon ??
                (isDanger ? (
                  <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Info className="h-5 w-5" aria-hidden="true" />
                ))}
            </div>
            <div className="space-y-1">
              <DialogTitle className="font-serif text-lg leading-snug font-bold text-stone-900">
                {title}
              </DialogTitle>
              {description ? (
                <DialogDescription className="text-sm leading-relaxed text-stone-600">
                  {description}
                </DialogDescription>
              ) : (
                <DialogDescription className="sr-only">
                  {title}
                </DialogDescription>
              )}
            </div>
          </div>

          <DialogClose
            aria-label="Kapat"
            disabled={isBusy}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:pointer-events-none disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </DialogClose>
        </div>

        {error && (
          <div
            role="alert"
            className="mx-5 mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm leading-relaxed text-rose-700 sm:mx-6"
          >
            {error}
          </div>
        )}

        {children && <div className="px-5 py-4 sm:px-6">{children}</div>}

        <div className="flex flex-col-reverse gap-2.5 bg-stone-50 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
          <Button
            type="button"
            variant="outline"
            disabled={isBusy}
            onClick={() => handleOpenChange(false)}
            className="min-h-[44px] border-stone-300 bg-white text-stone-800 hover:bg-stone-100"
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            disabled={isBusy}
            onClick={() => void handleConfirm()}
            className={cn(
              "min-h-[44px] gap-2",
              isDanger
                ? "bg-rose-600 text-white hover:bg-rose-700"
                : "bg-stone-900 text-white hover:bg-amber-600",
            )}
          >
            {isBusy ? (
              <>
                <Loader2
                  className="h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
                <span>{loadingLabel}</span>
              </>
            ) : (
              <span>{confirmLabel}</span>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export interface ConfirmOptions {
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  loadingLabel?: string;
  tone?: ConfirmDialogTone;
  icon?: React.ReactNode;
  onConfirm?: () => void | Promise<void>;
  onError?: (error: unknown) => void;
  onCloseAutoFocus?: React.ComponentProps<typeof DialogContent>["onCloseAutoFocus"];
}

export interface UseConfirmOptions {
  onError?: (error: unknown) => void;
}

interface ConfirmDialogState {
  open: boolean;
  options: ConfirmOptions | null;
}

export function useConfirm(defaultOptions?: UseConfirmOptions) {
  const [state, setState] = React.useState<ConfirmDialogState>({
    open: false,
    options: null,
  });

  const resolverRef = React.useRef<((confirmed: boolean) => void) | null>(null);
  const confirmedRef = React.useRef(false);

  React.useEffect(() => {
    return () => {
      resolverRef.current?.(false);
      resolverRef.current = null;
    };
  }, []);

  const confirm = React.useCallback((options: ConfirmOptions): Promise<boolean> => {
    if (resolverRef.current) {
      resolverRef.current(false);
      resolverRef.current = null;
    }

    confirmedRef.current = false;
    setState({ open: true, options });

    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  const handleOpenChange = React.useCallback((nextOpen: boolean) => {
    setState((prev) => ({ ...prev, open: nextOpen }));
    if (!nextOpen) {
      const resolve = resolverRef.current;
      resolverRef.current = null;
      if (resolve && !confirmedRef.current) {
        resolve(false);
      }
      confirmedRef.current = false;
    }
  }, []);

  const handleConfirm = React.useCallback(async () => {
    const onConfirm = state.options?.onConfirm;
    if (onConfirm) {
      await onConfirm();
    }
    confirmedRef.current = true;
    const resolve = resolverRef.current;
    resolverRef.current = null;
    resolve?.(true);
  }, [state.options]);

  const confirmDialog = state.options ? (
    <ConfirmDialog
      open={state.open}
      onOpenChange={handleOpenChange}
      title={state.options.title}
      description={state.options.description}
      confirmLabel={state.options.confirmLabel}
      cancelLabel={state.options.cancelLabel}
      loadingLabel={state.options.loadingLabel}
      tone={state.options.tone}
      icon={state.options.icon}
      onConfirm={handleConfirm}
      onError={state.options.onError ?? defaultOptions?.onError}
      onCloseAutoFocus={state.options.onCloseAutoFocus}
    />
  ) : null;

  return {
    confirm,
    confirmDialog,
  };
}
