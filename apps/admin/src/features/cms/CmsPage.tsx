import { useState } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { TabStrip, type TabStripItem } from '@/components/ui/TabStrip';
import { FileText, HelpCircle, Image, LayoutTemplate, Rss } from 'lucide-react';
import { PageHeaderManager } from '../crm/components/PageHeaderManager';
import { SliderManager } from '../crm/components/SliderManager';
import { BlogManager } from './components/BlogManager';
import { FaqManager } from './components/FaqManager';
import { PageManager } from './components/PageManager';

type Tab = 'slider' | 'page-headers' | 'blog' | 'pages' | 'faq';

const tabs: TabStripItem<Tab>[] = [
    { id: 'slider', label: 'Slider', icon: Image },
    { id: 'page-headers', label: 'Kategori Banner', icon: LayoutTemplate },
    { id: 'blog', label: 'Blog', icon: Rss },
    { id: 'pages', label: 'Sayfalar', icon: FileText },
    { id: 'faq', label: 'S.S.S.', icon: HelpCircle },
];

export const CmsPage = () => {
    const [activeTab, setActiveTab] = useState<Tab>('slider');

    return (
        <div className="space-y-6">
            <PageHeader
                title="İçerik Yönetimi (CMS)"
                subtitle="Ana sayfa slider, kategori bannerları, blog yazıları, sabit sayfalar ve S.S.S. yönetimi."
            />

            <TabStrip
                tabs={tabs}
                value={activeTab}
                onChange={setActiveTab}
                ariaLabel="İçerik yönetimi sekmeleri"
            />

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
