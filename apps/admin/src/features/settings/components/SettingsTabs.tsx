import { Link, useLocation } from 'react-router-dom';
import { Store, Printer, User } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';

interface SettingsTabItem {
    path: string;
    label: string;
    icon: typeof Store;
    adminOnly?: boolean;
}

const SETTINGS_TABS: SettingsTabItem[] = [
    { path: '/settings/general', label: 'Mağaza Ayarları', icon: Store, adminOnly: true },
    { path: '/settings/printer', label: 'Fiş & Yazıcı', icon: Printer, adminOnly: true },
    { path: '/settings/profile', label: 'Profilim', icon: User },
];

export const SettingsTabs = () => {
    const location = useLocation();
    const { user } = useAuth();
    const isAdmin = user?.role?.toLowerCase() === 'admin';

    const visibleTabs = SETTINGS_TABS.filter((tab) => !tab.adminOnly || isAdmin);

    if (visibleTabs.length <= 1) return null;

    return (
        <nav
            aria-label="Ayarlar sekmeleri"
            className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden snap-x snap-mandatory bg-zinc-100/80 p-1 rounded-xl border border-zinc-200/70 w-full sm:w-fit max-w-full"
        >
            {visibleTabs.map((tab) => {
                const isActive = location.pathname === tab.path;
                const Icon = tab.icon;
                return (
                    <Link
                        key={tab.path}
                        to={tab.path}
                        aria-current={isActive ? 'page' : undefined}
                        className={cn(
                            'shrink-0 snap-start whitespace-nowrap min-h-11 sm:min-h-10 inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg motion-safe:transition-all motion-safe:duration-200 focus-visible:outline-2 focus-visible:outline-zinc-900/40',
                            isActive
                                ? 'bg-white text-zinc-900 shadow-sm border border-zinc-200/70'
                                : 'text-zinc-500 hover:text-zinc-800 hover:bg-zinc-50 border border-transparent',
                        )}
                    >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{tab.label}</span>
                    </Link>
                );
            })}
        </nav>
    );
};
