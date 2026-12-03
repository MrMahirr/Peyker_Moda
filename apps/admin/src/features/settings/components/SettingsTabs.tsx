import { useLocation, useNavigate } from 'react-router-dom';
import { Store, Printer, User } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { TabStrip, type TabStripItem } from '@/components/ui/TabStrip';

interface SettingsTabItem extends TabStripItem {
    adminOnly?: boolean;
}

const SETTINGS_TABS: SettingsTabItem[] = [
    { id: '/settings/general', label: 'Mağaza Ayarları', icon: Store, adminOnly: true },
    { id: '/settings/printer', label: 'Fiş & Yazıcı', icon: Printer, adminOnly: true },
    { id: '/settings/profile', label: 'Profilim', icon: User },
];

export const SettingsTabs = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { user } = useAuth();
    const isAdmin = user?.role?.toLowerCase() === 'admin';

    const visibleTabs = SETTINGS_TABS.filter((tab) => !tab.adminOnly || isAdmin);

    if (visibleTabs.length <= 1) return null;

    return (
        <TabStrip
            tabs={visibleTabs}
            value={location.pathname}
            onChange={(path) => navigate(path)}
            ariaLabel="Ayarlar sekmeleri"
        />
    );
};
