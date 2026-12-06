"use client";

import { useCallback, useRef } from "react";

function createUuid(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const value = char === "x" ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function useIdempotencyKey() {
  const entryRef = useRef<{ signature: string; key: string } | null>(null);

  const getOrCreateKey = useCallback((signature: string): string => {
    if (entryRef.current && entryRef.current.signature === signature) {
      return entryRef.current.key;
    }

    const nextKey = createUuid();
    entryRef.current = { signature, key: nextKey };
    return nextKey;
  }, []);

  const resetKey = useCallback(() => {
    entryRef.current = null;
  }, []);

  return { getOrCreateKey, resetKey };
}
