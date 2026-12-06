import axios from 'axios';

export const getApiErrorMessage = (error: unknown, fallback: string): string => {
    if (axios.isAxiosError(error)) {
        const message = (error.response?.data as { message?: unknown } | undefined)?.message;
        if (typeof message === 'string' && message.trim().length > 0) {
            return message;
        }
        if (Array.isArray(message)) {
            const firstString = message.find(
                (item): item is string => typeof item === 'string' && item.trim().length > 0,
            );
            if (firstString) return firstString;
        }
    }

    if (typeof error === 'object' && error !== null && 'response' in error) {
        const response = (error as { response?: { data?: { message?: unknown } } }).response;
        const message = response?.data?.message;
        if (typeof message === 'string' && message.trim().length > 0) {
            return message;
        }
        if (Array.isArray(message) && typeof message[0] === 'string' && message[0].trim().length > 0) {
            return message[0];
        }
    }

    return fallback;
};
