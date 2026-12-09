"use client";

import * as React from "react";
import { AppImage } from "@/components/ui/app-image";
import { Loader2, Minus, Plus, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { OrderItem } from "./types";

export interface OrderReturnSubmitItem {
  variantId: string;
  quantity: number;
  reason: string;
}

export interface OrderReturnSubmitPayload {
  reason: string;
  items: OrderReturnSubmitItem[];
}

export interface OrderReturnDialogProps {
  open: boolean;
  orderNumber: string;
  items: OrderItem[];
  isSubmitting: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (payload: OrderReturnSubmitPayload) => Promise<void>;
}

interface ItemSelectionState {
  selected: boolean;
  quantityDraft: string;
}

function clampReturnQuantity(value: number, maxQuantity: number): number {
  return Math.max(1, Math.min(maxQuantity, Math.floor(value)));
}

function parseQuantityDraft(draft: string): number | null {
  const trimmed = draft.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return null;
  return Math.floor(parsed);
}

function buildInitialSelections(
  items: OrderItem[],
): Record<string, ItemSelectionState> {
  const initial: Record<string, ItemSelectionState> = {};
  for (const item of items) {
    initial[item.id] = {
      selected: true,
      quantityDraft: String(item.returnableQuantity),
    };
  }
  return initial;
}

interface OrderReturnFormProps {
  orderNumber: string;
  items: OrderItem[];
  isSubmitting: boolean;
  onCancel: () => void;
  onSubmit: (payload: OrderReturnSubmitPayload) => Promise<void>;
}

function OrderReturnForm({
  orderNumber,
  items,
  isSubmitting,
  onCancel,
  onSubmit,
}: OrderReturnFormProps) {
  const formId = React.useId();
  const reasonId = `${formId}-reason`;
  const reasonErrorId = `${formId}-reason-error`;
  const itemsHeadingId = `${formId}-items-heading`;
  const itemsErrorId = `${formId}-items-error`;

  const reasonRef = React.useRef<HTMLTextAreaElement | null>(null);
  const quantityInputRefs = React.useRef<Map<string, HTMLInputElement>>(
    new Map(),
  );

  const [reason, setReason] = React.useState("");
  const [selections, setSelections] = React.useState<
    Record<string, ItemSelectionState>
  >(() => buildInitialSelections(items));
  const [reasonError, setReasonError] = React.useState<string | null>(null);
  const [itemsError, setItemsError] = React.useState<string | null>(null);
  const [quantityErrors, setQuantityErrors] = React.useState<
    Record<string, string>
  >({});

  const clearItemQuantityError = (itemId: string) => {
    setQuantityErrors((prev) => {
      if (!(itemId in prev)) return prev;
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  };

  const toggleItem = (itemId: string, checked: boolean) => {
    setSelections((prev) => {
      const current = prev[itemId];
      if (!current) return prev;
      return {
        ...prev,
        [itemId]: {
          ...current,
          selected: checked,
        },
      };
    });
    if (!checked) {
      clearItemQuantityError(itemId);
    }
    if (checked && itemsError) {
      setItemsError(null);
    }
  };

  const updateItemQuantityDraft = (itemId: string, nextDraft: string) => {
    setSelections((prev) => {
      const current = prev[itemId];
      if (!current) return prev;
      return {
        ...prev,
        [itemId]: {
          ...current,
          quantityDraft: nextDraft,
        },
      };
    });
    if (nextDraft.trim()) {
      clearItemQuantityError(itemId);
    }
    if (itemsError) {
      setItemsError(null);
    }
  };

  const stepItemQuantity = (
    itemId: string,
    maxQuantity: number,
    delta: number,
  ) => {
    setSelections((prev) => {
      const current = prev[itemId];
      if (!current) return prev;
      const parsed = parseQuantityDraft(current.quantityDraft);
      const base = parsed ?? (delta > 0 ? 0 : 1);
      const safeQuantity = clampReturnQuantity(base + delta, maxQuantity);
      return {
        ...prev,
        [itemId]: {
          ...current,
          quantityDraft: String(safeQuantity),
        },
      };
    });
    clearItemQuantityError(itemId);
    if (itemsError) {
      setItemsError(null);
    }
  };

  const commitItemQuantityBlur = (itemId: string, maxQuantity: number) => {
    setSelections((prev) => {
      const current = prev[itemId];
      if (!current) return prev;
      if (!current.quantityDraft.trim()) {
        return prev;
      }
      const parsed = parseQuantityDraft(current.quantityDraft);
      const clamped =
        parsed !== null ? clampReturnQuantity(parsed, maxQuantity) : 1;
      const nextDraft = String(clamped);
      if (nextDraft === current.quantityDraft) return prev;
      return {
        ...prev,
        [itemId]: {
          ...current,
          quantityDraft: nextDraft,
        },
      };
    });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmedReason = reason.trim();
    const selectedItems: OrderReturnSubmitItem[] = [];
    const nextQuantityErrors: Record<string, string> = {};
    const clampedDraftUpdates: Record<string, string> = {};
    let firstInvalidItemId: string | null = null;
    let selectedItemCount = 0;

    for (const item of items) {
      const state = selections[item.id];
      if (!state?.selected || !item.variantId) {
        continue;
      }

      selectedItemCount += 1;
      const trimmedDraft = state.quantityDraft.trim();
      if (!trimmedDraft) {
        nextQuantityErrors[item.id] = "İade adedi boş bırakılamaz.";
        firstInvalidItemId ??= item.id;
        continue;
      }

      const parsed = parseQuantityDraft(trimmedDraft);
      if (parsed === null) {
        nextQuantityErrors[item.id] = "Geçerli bir iade adedi girin.";
        firstInvalidItemId ??= item.id;
        continue;
      }

      if (parsed < 1) {
        nextQuantityErrors[item.id] = "İade adedi en az 1 olmalıdır.";
        firstInvalidItemId ??= item.id;
        continue;
      }

      const clamped = clampReturnQuantity(parsed, item.returnableQuantity);
      const clampedDraft = String(clamped);
      if (clampedDraft !== state.quantityDraft) {
        clampedDraftUpdates[item.id] = clampedDraft;
      }

      selectedItems.push({
        variantId: item.variantId,
        quantity: clamped,
        reason: trimmedReason,
      });
    }

    if (Object.keys(clampedDraftUpdates).length > 0) {
      setSelections((prev) => {
        const next = { ...prev };
        for (const [itemId, quantityDraft] of Object.entries(
          clampedDraftUpdates,
        )) {
          const current = next[itemId];
          if (current) {
            next[itemId] = { ...current, quantityDraft };
          }
        }
        return next;
      });
    }

    const nextReasonError = trimmedReason ? null : "İade nedeni girmelisiniz.";
    const nextItemsError =
      selectedItemCount > 0 ? null : "En az bir ürün seçmelisiniz.";

    setReasonError(nextReasonError);
    setItemsError(nextItemsError);
    setQuantityErrors(nextQuantityErrors);

    if (firstInvalidItemId) {
      quantityInputRefs.current.get(firstInvalidItemId)?.focus();
      return;
    }

    if (nextReasonError) {
      reasonRef.current?.focus();
      return;
    }

    if (nextItemsError) {
      return;
    }

    await onSubmit({
      reason: trimmedReason,
      items: selectedItems,
    });
  };

  const selectedCount = items.filter((item) => selections[item.id]?.selected)
    .length;

  return (
    <form onSubmit={(event) => void handleSubmit(event)} noValidate>
      <div className="flex items-start justify-between gap-4 border-b border-stone-200 px-5 py-4 sm:px-6">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-700">
            <RotateCcw className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <DialogTitle className="font-serif text-lg leading-snug font-bold text-stone-900">
              İade Talebi Oluştur
            </DialogTitle>
            <DialogDescription className="text-sm leading-relaxed text-stone-600">
              #{orderNumber} numaralı siparişiniz için iade etmek istediğiniz
              ürünleri seçip iade nedeninizi paylaşın.
            </DialogDescription>
          </div>
        </div>

        <DialogClose
          aria-label="Kapat"
          disabled={isSubmitting}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:pointer-events-none disabled:opacity-50"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </DialogClose>
      </div>

      <div className="max-h-[65vh] space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
        {/* İade edilecek ürünler */}
        <div
          role="group"
          aria-labelledby={itemsHeadingId}
          aria-describedby={itemsError ? itemsErrorId : undefined}
          className="space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              id={itemsHeadingId}
              className="text-sm font-semibold text-stone-900"
            >
              İade Edilecek Ürünler
            </span>
            <span className="text-xs text-stone-500">
              {selectedCount} / {items.length} seçili
            </span>
          </div>

          <div className="space-y-2.5">
            {items.map((item) => {
              const state = selections[item.id] ?? {
                selected: false,
                quantityDraft: String(item.returnableQuantity),
              };
              const parsedQuantity = parseQuantityDraft(state.quantityDraft);
              const itemQuantityError = quantityErrors[item.id];
              const checkboxId = `${formId}-item-${item.id}`;
              const quantityErrorId = `${formId}-item-qty-error-${item.id}`;
              const variantSummary = [item.size, item.color]
                .filter(Boolean)
                .join(" · ");

              return (
                <div
                  key={item.id}
                  className={cn(
                    "flex flex-col gap-3 rounded-xl border p-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between",
                    state.selected
                      ? "border-amber-300 bg-amber-50/40"
                      : "border-stone-200 bg-white",
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <div className="flex min-h-[44px] min-w-[44px] -m-2 items-center justify-center">
                      <Checkbox
                        id={checkboxId}
                        checked={state.selected}
                        disabled={isSubmitting}
                        onCheckedChange={(checked) =>
                          toggleItem(item.id, checked === true)
                        }
                        className="size-5 border-stone-300 bg-white data-[state=checked]:border-stone-900 data-[state=checked]:bg-stone-900"
                      />
                    </div>

                    {item.image && (
                      <div className="relative h-14 w-11 shrink-0 overflow-hidden rounded-md bg-stone-100">
                        <AppImage
                          src={item.image}
                          alt={item.name}
                          fill
                          sizes="44px"
                          className="object-cover"
                        />
                      </div>
                    )}

                    <Label
                      htmlFor={checkboxId}
                      className="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-1 leading-snug"
                    >
                      <span className="line-clamp-2 text-sm font-medium text-stone-900">
                        {item.name}
                      </span>
                      {variantSummary && (
                        <span className="text-xs font-normal text-stone-500">
                          {variantSummary}
                        </span>
                      )}
                      <span className="text-xs font-normal text-stone-500">
                        İade edilebilir: {item.returnableQuantity} adet
                      </span>
                    </Label>
                  </div>

                  <div className="flex flex-col items-end gap-1 pl-8 sm:pl-0">
                    <div className="flex items-center justify-end gap-1.5">
                      <span className="mr-1 text-xs text-stone-500 sm:hidden">
                        Adet:
                      </span>
                      <button
                        type="button"
                        disabled={
                          isSubmitting ||
                          !state.selected ||
                          parsedQuantity === null ||
                          parsedQuantity <= 1
                        }
                        onClick={() =>
                          stepItemQuantity(item.id, item.returnableQuantity, -1)
                        }
                        aria-label={`${item.name} iade adedini azalt`}
                        className="flex h-11 w-11 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 transition-colors hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <input
                        ref={(el) => {
                          if (el) {
                            quantityInputRefs.current.set(item.id, el);
                          } else {
                            quantityInputRefs.current.delete(item.id);
                          }
                        }}
                        type="number"
                        min={1}
                        max={item.returnableQuantity}
                        value={state.quantityDraft}
                        disabled={isSubmitting || !state.selected}
                        onChange={(event) =>
                          updateItemQuantityDraft(item.id, event.target.value)
                        }
                        onBlur={() =>
                          commitItemQuantityBlur(
                            item.id,
                            item.returnableQuantity,
                          )
                        }
                        aria-label={`${item.name} iade adedi`}
                        aria-invalid={Boolean(itemQuantityError)}
                        aria-describedby={
                          itemQuantityError ? quantityErrorId : undefined
                        }
                        className={cn(
                          "h-11 w-14 rounded-lg border bg-white px-2 text-center text-sm font-medium text-stone-900 focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-stone-50 disabled:text-stone-400",
                          itemQuantityError
                            ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/25"
                            : "border-stone-200 focus:border-amber-500 focus:ring-amber-500/30",
                        )}
                      />
                      <button
                        type="button"
                        disabled={
                          isSubmitting ||
                          !state.selected ||
                          (parsedQuantity !== null &&
                            parsedQuantity >= item.returnableQuantity)
                        }
                        onClick={() =>
                          stepItemQuantity(item.id, item.returnableQuantity, 1)
                        }
                        aria-label={`${item.name} iade adedini artır`}
                        className="flex h-11 w-11 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 transition-colors hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    {itemQuantityError && (
                      <p
                        id={quantityErrorId}
                        role="alert"
                        className="text-right text-xs font-medium text-rose-600"
                      >
                        {itemQuantityError}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {itemsError && (
            <p
              id={itemsErrorId}
              role="alert"
              className="text-xs font-medium text-rose-600"
            >
              {itemsError}
            </p>
          )}
        </div>

        {/* İade nedeni */}
        <div className="space-y-2">
          <Label htmlFor={reasonId} className="text-sm font-semibold text-stone-900">
            İade Nedeni
          </Label>
          <textarea
            ref={reasonRef}
            id={reasonId}
            rows={3}
            value={reason}
            disabled={isSubmitting}
            onChange={(event) => {
              setReason(event.target.value);
              if (reasonError && event.target.value.trim()) {
                setReasonError(null);
              }
            }}
            placeholder="Ürün bedeni uymadı, beklediğim gibi değil vb..."
            aria-invalid={Boolean(reasonError)}
            aria-describedby={reasonError ? reasonErrorId : undefined}
            className={cn(
              "w-full resize-none rounded-xl border bg-stone-50 px-3.5 py-3 text-sm leading-relaxed text-stone-900 placeholder:text-stone-500 transition-colors focus:bg-white focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60",
              reasonError
                ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                : "border-stone-200 focus:border-amber-500 focus:ring-amber-500/25",
            )}
          />
          {reasonError && (
            <p
              id={reasonErrorId}
              role="alert"
              className="text-xs font-medium text-rose-600"
            >
              {reasonError}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2.5 border-t border-stone-200 bg-stone-50 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting}
          onClick={onCancel}
          className="min-h-[44px] border-stone-300 bg-white text-stone-800 hover:bg-stone-100"
        >
          İptal
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting}
          className="min-h-[44px] gap-2 bg-stone-900 text-white hover:bg-amber-600"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Gönderiliyor...</span>
            </>
          ) : (
            <span>Talebi Gönder</span>
          )}
        </Button>
      </div>
    </form>
  );
}

export function OrderReturnDialog({
  open,
  orderNumber,
  items,
  isSubmitting,
  onOpenChange,
  onSubmit,
}: OrderReturnDialogProps) {
  const [prevOpen, setPrevOpen] = React.useState(open);
  const [formSessionKey, setFormSessionKey] = React.useState(0);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setFormSessionKey((prevKey) => prevKey + 1);
    }
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (isSubmitting) return;
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={(event) => {
          if (isSubmitting) event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          if (isSubmitting) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (isSubmitting) event.preventDefault();
        }}
        className="no-print max-w-[min(32rem,calc(100%-2rem))] gap-0 overflow-hidden rounded-2xl border-stone-200 bg-white p-0 shadow-2xl"
      >
        <OrderReturnForm
          key={formSessionKey}
          orderNumber={orderNumber}
          items={items}
          isSubmitting={isSubmitting}
          onCancel={() => handleOpenChange(false)}
          onSubmit={onSubmit}
        />
      </DialogContent>
    </Dialog>
  );
}
