import { PageHeader } from '@/components/shared/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { PersonalInfoForm } from './PersonalInfoForm';
import { PasswordChangeForm } from './PasswordChangeForm';
import { SettingsTabs } from '../components/SettingsTabs';
import { Loader2 } from 'lucide-react';

export const UserProfile = () => {
    const { user, isLoading, updateUser } = useAuth();

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-64 gap-3">
                <Loader2 className="w-6 h-6 animate-spin text-zinc-900" />
                <span className="text-sm font-medium text-zinc-500">Profil yükleniyor...</span>
            </div>
        );
    }

    if (!user) return null;

    return (
        <div className="space-y-6 max-w-5xl min-w-0">
            <PageHeader
                title="Profil Ayarları"
                subtitle="Kişisel bilgilerinizi ve hesap güvenliğinizi yönetin."
            />

            <SettingsTabs />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                <PersonalInfoForm
                    initialData={{
                        firstName: user.firstName,
                        lastName: user.lastName,
                        email: user.email,
                        avatar: user.avatar ?? null,
                    }}
                    onAvatarUpdated={(nextUrl) => {
                        updateUser({ avatar: nextUrl });
                    }}
                />

                <PasswordChangeForm />
            </div>
        </div>
    );
};
