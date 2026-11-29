import { useState } from 'react';
import { UserList } from './components/UserList';
import { RoleManager } from './components/RoleManager';
import { cn } from '@/lib/utils';
import { Users, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';

type StaffTab = 'users' | 'roles';

const TABS: { key: StaffTab; label: string; icon: typeof Users }[] = [
    { key: 'users', label: 'Kullanıcılar', icon: Users },
    { key: 'roles', label: 'Roller & Yetkiler', icon: ShieldCheck },
];

export const StaffPage = () => {
    const [activeTab, setActiveTab] = useState<StaffTab>('users');

    return (
        <div className="space-y-6 min-w-0">
            <PageHeader
                title="Personel Yönetimi"
                subtitle="Çalışan hesaplarını, yöneticileri ve erişim yetkilerini yapılandırın."
            />

            <div
                role="tablist"
                aria-label="Personel yönetim sekmeleri"
                className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden snap-x snap-mandatory bg-zinc-100/80 p-1 rounded-xl border border-zinc-200/70 w-full sm:w-fit max-w-full"
            >
                {TABS.map((tab) => {
                    const isActive = activeTab === tab.key;
                    const Icon = tab.icon;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => setActiveTab(tab.key)}
                            className={cn(
                                'shrink-0 snap-start whitespace-nowrap min-h-11 sm:min-h-10 flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg motion-safe:transition-all motion-safe:duration-200 focus-visible:outline-2 focus-visible:outline-zinc-900/40 flex-1 sm:flex-initial',
                                isActive
                                    ? 'bg-white text-zinc-900 shadow-sm border border-zinc-200/70'
                                    : 'text-zinc-500 hover:text-zinc-800 hover:bg-zinc-50 border border-transparent',
                            )}
                        >
                            <Icon className="h-4 w-4 shrink-0" />
                            <span>{tab.label}</span>
                        </button>
                    );
                })}
            </div>

            <div className="min-w-0">
                {activeTab === 'users' ? <UserList /> : <RoleManager />}
            </div>
        </div>
    );
};
