"use client";

import { ReactNode, useRef } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";

import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog";

type SearchModalPanelProps = {
  isOpen: boolean;
  onClose: () => void;
  onOpenAutoFocus?: () => void;
  children: ReactNode;
};

export function SearchModalPanel({
  isOpen,
  onClose,
  onOpenAutoFocus,
  children,
}: SearchModalPanelProps) {
  const previousFocusRef = useRef<HTMLElement | null>(null);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <AnimatePresence>
        {isOpen && (
          <DialogPortal key="search-modal-portal" forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm"
              />
            </DialogPrimitive.Overlay>
            <DialogPrimitive.Content
              asChild
              forceMount
              aria-modal="true"
              onOpenAutoFocus={(event) => {
                const activeElement = document.activeElement;
                if (
                  activeElement instanceof HTMLElement &&
                  activeElement !== document.body
                ) {
                  previousFocusRef.current = activeElement;
                }
                event.preventDefault();
                onOpenAutoFocus?.();
              }}
              // Controlled Dialog without DialogTrigger: Radix DialogContentModal calls
              // event.preventDefault() and triggerRef.current?.focus() (null), suppressing
              // FocusScope's built-in focus return. Restore previous focus explicitly.
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                const target = previousFocusRef.current;
                previousFocusRef.current = null;
                if (target && target.isConnected) {
                  target.focus();
                }
              }}
            >
              <motion.div
                initial={{ opacity: 0, y: -16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="fixed inset-x-4 top-4 z-[101] mx-auto w-auto max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl focus:outline-none sm:top-20"
              >
                <div className="flex items-center justify-between border-b border-stone-100 px-4 py-2.5 sm:px-5">
                  <DialogTitle className="font-serif text-base font-semibold text-stone-900">
                    Ürün Ara
                  </DialogTitle>
                  <DialogDescription className="sr-only">
                    Peyker Moda ürünlerinde arama yapın.
                  </DialogDescription>
                  <DialogClose asChild>
                    <button
                      type="button"
                      className="-mr-2 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                      aria-label="Aramayı kapat"
                    >
                      <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </DialogClose>
                </div>
                {children}
              </motion.div>
            </DialogPrimitive.Content>
          </DialogPortal>
        )}
      </AnimatePresence>
    </Dialog>
  );
}
