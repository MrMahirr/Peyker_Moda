import type { FC } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { User, Save } from 'lucide-react';
import { settingsService } from '../services/settings.service';
import { toast } from 'sonner';

const personalInfoSchema = z.object({
    firstName: z.string().min(2, 'Ad en az 2 karakter olmalıdır'),
    lastName: z.string().min(2, 'Soyad en az 2 karakter olmalıdır'),
    email: z.string().email('Geçerli bir e-posta adresi giriniz'),
});

type PersonalInfoValues = z.infer<typeof personalInfoSchema>;

interface PersonalInfoFormProps {
    initialData: {
        firstName: string;
        lastName: string;
        email: string;
    };
}

export const PersonalInfoForm: FC<PersonalInfoFormProps> = ({ initialData }) => {
    const {
        register,
        handleSubmit,
        formState: { errors, isSubmitting, isDirty },
    } = useForm<PersonalInfoValues>({
        resolver: zodResolver(personalInfoSchema),
        defaultValues: initialData,
    });

    const onSubmit = async (data: PersonalInfoValues) => {
        try {
            await settingsService.updateProfile({
                firstName: data.firstName,
                lastName: data.lastName,
                email: data.email,
            });
            toast.success('Profil bilgileri başarıyla güncellendi');
        } catch (error) {
            console.error('Profile update error:', error);
            toast.error('Profil güncellenirken bir hata oluştu');
        }
    };

    const initials = `${initialData.firstName?.charAt(0) ?? ''}${initialData.lastName?.charAt(0) ?? ''}`.toUpperCase() || 'K';

    return (
        <div className="bg-white p-4 sm:p-6 rounded-2xl border border-zinc-200/80 shadow-sm hover:shadow-md motion-safe:transition-shadow min-w-0">
            <div className="flex items-center gap-3 border-b border-zinc-100 pb-4 mb-5">
                <div className="p-2 bg-indigo-50 rounded-lg shrink-0">
                    <User className="w-5 h-5 text-indigo-600" />
                </div>
                <h3 className="font-bold text-zinc-900">Kişisel Bilgiler</h3>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-2">
                    <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-full bg-zinc-100 flex items-center justify-center text-zinc-500 text-xl sm:text-2xl font-bold border-2 border-zinc-200 shrink-0">
                        {initials}
                    </div>
                    <Button type="button" variant="secondary" size="sm" className="w-full sm:w-auto min-h-11 sm:min-h-9 font-semibold">
                        Fotoğraf Değiştir
                    </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                        label="Ad"
                        placeholder="Adınızı giriniz"
                        error={errors.firstName?.message}
                        {...register('firstName')}
                    />
                    <Input
                        label="Soyad"
                        placeholder="Soyadınızı giriniz"
                        error={errors.lastName?.message}
                        {...register('lastName')}
                    />
                </div>

                <Input
                    label="E-posta"
                    type="email"
                    placeholder="E-posta adresinizi giriniz"
                    error={errors.email?.message}
                    {...register('email')}
                />

                <div className="pt-3 flex flex-col sm:flex-row sm:justify-end">
                    <Button
                        type="submit"
                        disabled={isSubmitting || !isDirty}
                        loading={isSubmitting}
                        icon={<Save className="w-4 h-4" />}
                        className="w-full sm:w-auto font-semibold"
                    >
                        Bilgileri Kaydet
                    </Button>
                </div>
            </form>
        </div>
    );
};
