import {
    AxiosHeaders,
    type AxiosResponseHeaders,
    type RawAxiosResponseHeaders,
} from 'axios';

export type RetryAfterHeaders =
    | RawAxiosResponseHeaders
    | AxiosResponseHeaders
    | Record<string, unknown>
    | undefined;

export const parseRetryAfterValue = (value: unknown): number | null => {
    if (typeof value === 'number' && Number.isFinite(value)) {
        return value > 0 ? Math.ceil(value) : null;
    }

    if (typeof value !== 'string') {
        return null;
    }

    const trimmed = value.trim();
    if (!trimmed) {
        return null;
    }

    if (/^\d+(\.\d+)?$/.test(trimmed)) {
        const seconds = Math.ceil(Number(trimmed));
        return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
    }

    const parsedDateMs = Date.parse(trimmed);
    if (!Number.isNaN(parsedDateMs)) {
        const diffSeconds = Math.ceil((parsedDateMs - Date.now()) / 1000);
        return diffSeconds > 0 ? diffSeconds : null;
    }

    return null;
};

export const getRetryAfterSeconds = (
    headers: RetryAfterHeaders,
    headerNames: readonly string[],
): number | null => {
    if (!headers) {
        return null;
    }

    const normalized = AxiosHeaders.from(headers as Record<string, string>);
    for (const headerName of headerNames) {
        const parsed = parseRetryAfterValue(normalized.get(headerName));
        if (parsed !== null) {
            return parsed;
        }
    }

    return null;
};
