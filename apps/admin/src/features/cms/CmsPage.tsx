import { useState } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { cn } from '@/lib/utils';
import { FileText, HelpCircle, Image, LayoutTemplate, Rss } from 'lucide-react';
import { PageHeaderManager } from '../crm/components/PageHeaderManager';
import { SliderManager } from '../crm/components/SliderManager';
import { BlogManager } from './components/BlogManager';
import { FaqManager } from './components/FaqManager';
import { PageManager } from './components/PageManager';

type Tab = 'slider' | 'page-headers' | 'blog' | 'pages' | 'faq';

const tabs: { key: Tab; label: string; icon: typeof Image }[] = [
    { key: 'slider', label: 'Slider', icon: Image },
    { key: 'page-headers', label: 'Kategori Banner', icon: LayoutTemplate },
    { key: 'blog', label: 'Blog', icon: Rss },
    { key: 'pages', label: 'Sayfalar', icon: FileText },
    { key: 'faq', label: 'S.S.S.', icon: HelpCircle },
];

export const CmsPage = () => {
    const [activeTab, setActiveTab] = useState<Tab>('slider');

    return (
        <div className="space-y-6">
            <PageHeader
                title="İçerik Yönetimi (CMS)"
                subtitle="Ana sayfa slider, kategori bannerları, blog yazıları, sabit sayfalar ve S.S.S. yönetimi."
            />

            <div
                role="tablist"
                aria-label="İçerik yönetimi sekmeleri"
                className="flex items-center gap-1 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-xl border border-zinc-200/80 bg-zinc-100/70 p-1"
            >
                {tabs.map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.key;
                    return (
                        <button
                            key={tab.key}
                            role="tab"
                            type="button"
                            aria-selected={isActive}
                            onClick={() => setActiveTab(tab.key)}
                            className={cn(
                                'snap-start min-h-11 inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 motion-safe:transition-colors motion-safe:duration-150',
                                isActive
                                    ? 'bg-white text-zinc-900 shadow-sm border border-zinc-200/70'
                                    : 'text-zinc-500 hover:text-zinc-800 hover:bg-zinc-50 border border-transparent',
                            )}
                        >
                            <Icon className="w-4 h-4 shrink-0" />
                            <span>{tab.label}</span>
                        </button>
                    );
                })}
            </div>

            <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm min-h-[360px]">
                {activeTab === 'slider' && (
                    <div className="p-4 sm:p-6">
                        <SliderManager />
                    </div>
                )}
                {activeTab === 'page-headers' && (
                    <div className="p-4 sm:p-6">
                        <PageHeaderManager />
                    </div>
                )}
                {activeTab === 'blog' && <BlogManager />}
                {activeTab === 'pages' && <PageManager />}
                {activeTab === 'faq' && <FaqManager />}
            </div>
        </div>
    );
};
