"use client";

import { useCallback, useRef } from "react";

type UseRestoreFocusOptions = {
  /**
   * Optional callback invoked during `onOpenAutoFocus`.
   * When provided, Radix's default auto-focus is prevented so the callback
   * can move focus to a specific element (e.g., a search input).
   */
  onOpenAutoFocus?: (event: Event) => void;
};

/**
 * Captures `document.activeElement` when a controlled Radix Dialog (without a
 * `DialogTrigger`) opens and restores focus to it in `onCloseAutoFocus`.
 *
 * Radix `DialogContentModal` calls `event.preventDefault()` and focuses
 * `triggerRef.current` (null for controlled dialogs), suppressing FocusScope's
 * built-in focus return. Passing the returned handlers to `DialogContent`
 * restores focus explicitly.
 */
export function useRestoreFocus(options?: UseRestoreFocusOptions) {
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const customOnOpenAutoFocus = options?.onOpenAutoFocus;

  const onOpenAutoFocus = useCallback(
    (event: Event) => {
      const activeElement = document.activeElement;
      if (
        activeElement instanceof HTMLElement &&
        activeElement !== document.body
      ) {
        previousFocusRef.current = activeElement;
      }

      if (customOnOpenAutoFocus) {
        event.preventDefault();
        customOnOpenAutoFocus(event);
      }
    },
    [customOnOpenAutoFocus],
  );

  const onCloseAutoFocus = useCallback((event: Event) => {
    event.preventDefault();
    const target = previousFocusRef.current;
    previousFocusRef.current = null;
    if (target && target.isConnected) {
      target.focus();
    }
  }, []);

  return {
    onOpenAutoFocus,
    onCloseAutoFocus,
  };
}
