import { useState } from 'react';
import { UserList } from './components/UserList';
import { RoleManager } from './components/RoleManager';
import { Users, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { TabStrip, type TabStripItem } from '@/components/ui/TabStrip';

type StaffTab = 'users' | 'roles';

const TABS: TabStripItem<StaffTab>[] = [
    { id: 'users', label: 'Kullanıcılar', icon: Users },
    { id: 'roles', label: 'Roller & Yetkiler', icon: ShieldCheck },
];

export const StaffPage = () => {
    const [activeTab, setActiveTab] = useState<StaffTab>('users');

    return (
        <div className="space-y-6 min-w-0">
            <PageHeader
                title="Personel Yönetimi"
                subtitle="Çalışan hesaplarını, yöneticileri ve erişim yetkilerini yapılandırın."
            />

            <TabStrip
                tabs={TABS}
                value={activeTab}
                onChange={setActiveTab}
                ariaLabel="Personel yönetim sekmeleri"
            />

            <div className="min-w-0">
                {activeTab === 'users' ? <UserList /> : <RoleManager />}
            </div>
        </div>
    );
};
