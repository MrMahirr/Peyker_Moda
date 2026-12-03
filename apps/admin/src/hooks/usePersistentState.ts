import { useCallback, useState } from 'react';

interface UsePersistentStateOptions<T extends string> {
    isValid?: (value: string) => value is T;
}

/**
 * Persists a string state value in localStorage with safe fallback for
 * unavailable storage or invalid stored values.
 */
export function usePersistentState<T extends string>(
    storageKey: string,
    defaultValue: T,
    options?: UsePersistentStateOptions<T>,
): [T, (next: T | ((prev: T) => T)) => void] {
    const isValid = options?.isValid;

    const [value, setValue] = useState<T>(() => {
        if (typeof window === 'undefined') return defaultValue;
        try {
            const stored = window.localStorage.getItem(storageKey);
            if (stored === null) return defaultValue;
            if (isValid && !isValid(stored)) return defaultValue;
            return stored as T;
        } catch {
            return defaultValue;
        }
    });

    const setPersistentValue = useCallback(
        (next: T | ((prev: T) => T)) => {
            setValue((prev) => {
                const resolved = typeof next === 'function' ? next(prev) : next;
                try {
                    window.localStorage.setItem(storageKey, resolved);
                } catch {
                    // Ignore storage quota or private-mode errors
                }
                return resolved;
            });
        },
        [storageKey],
    );

    return [value, setPersistentValue];
}
