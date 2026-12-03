import { useEffect } from 'react';

export type PrintPagePreset = 'receipt-58mm' | 'a4-portrait';

export interface PrintPageConfig {
    size: string;
    margin: string;
}

export const PRINT_PAGE_PRESETS: Record<PrintPagePreset, PrintPageConfig> = {
    'receipt-58mm': {
        size: '58mm auto',
        margin: '0',
    },
    'a4-portrait': {
        size: 'A4 portrait',
        margin: '12mm',
    },
};

const STYLE_ELEMENT_ID = 'admin-print-page-style';

interface ActivePageRule {
    id: symbol;
    css: string;
}

const activeRules: ActivePageRule[] = [];

function buildPageCss(config: PrintPageConfig): string {
    return `@media print { @page { size: ${config.size}; margin: ${config.margin}; } }`;
}

function syncPrintPageStyleElement(): void {
    if (typeof document === 'undefined') return;

    const existing = document.getElementById(STYLE_ELEMENT_ID) as HTMLStyleElement | null;
    const topRule = activeRules[activeRules.length - 1];

    if (!topRule) {
        existing?.remove();
        return;
    }

    const styleEl = existing ?? document.createElement('style');
    if (!existing) {
        styleEl.id = STYLE_ELEMENT_ID;
        document.head.appendChild(styleEl);
    }

    if (styleEl.textContent !== topRule.css) {
        styleEl.textContent = topRule.css;
    }
}

/**
 * Scopes a single active `@page` rule to the mounted printable component.
 * Uses a LIFO stack backed by one `<style>` tag so only one `@page` rule
 * is ever active in `document.head` at a time.
 */
export function usePrintPageSize(page: PrintPagePreset | PrintPageConfig): void {
    const config = typeof page === 'string' ? PRINT_PAGE_PRESETS[page] : page;
    const { size, margin } = config;

    useEffect(() => {
        const id = Symbol('print-page-rule');
        const css = buildPageCss({ size, margin });
        activeRules.push({ id, css });
        syncPrintPageStyleElement();

        return () => {
            const idx = activeRules.findIndex((entry) => entry.id === id);
            if (idx !== -1) {
                activeRules.splice(idx, 1);
            }
            syncPrintPageStyleElement();
        };
    }, [size, margin]);
}

interface PrintPageStyleProps {
    page: PrintPagePreset | PrintPageConfig;
}

export const PrintPageStyle = ({ page }: PrintPageStyleProps) => {
    usePrintPageSize(page);
    return null;
};
