import type { FC, ReactNode } from 'react';
import { designTokens } from '@/config/design.config';

interface PageHeaderProps {
    /** Sayfa ana başlığı (h1) */
    title: string;
    /** Opsiyonel açıklama metni */
    subtitle?: string;
    /** Başlığın sağ tarafına yerleştirilecek aksiyonlar (butonlar vb.) */
    actions?: ReactNode;
}

/**
 * Tüm admin sayfalarında kullanılan standart sayfa başlığı.
 * Stil merkezi config'den (design.config.ts) beslenir.
 */
export const PageHeader: FC<PageHeaderProps> = ({ title, subtitle, actions }) => {
    return (
        <div className={designTokens.pageHeader.wrapper}>
            <div className="min-w-0">
                <h1 className={designTokens.pageHeader.title}>{title}</h1>
                {subtitle && (
                    <p className={designTokens.pageHeader.subtitle}>{subtitle}</p>
                )}
            </div>
            {actions && (
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto [&>button]:w-full sm:[&>button]:w-auto [&>a]:w-full sm:[&>a]:w-auto">
                    {actions}
                </div>
            )}
        </div>
    );
};
