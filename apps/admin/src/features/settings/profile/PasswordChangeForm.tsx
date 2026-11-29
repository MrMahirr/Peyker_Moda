import type { FC } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/Button';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Lock, RefreshCcw } from 'lucide-react';
import { settingsService } from '../services/settings.service';
import { toast } from 'sonner';

const passwordSchema = z
    .object({
        currentPassword: z.string().min(1, 'Mevcut şifre zorunludur'),
        newPassword: z.string().min(6, 'Yeni şifre en az 6 karakter olmalıdır'),
        confirmPassword: z.string().min(1, 'Şifre tekrarı zorunludur'),
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
        message: 'Şifreler eşleşmiyor',
        path: ['confirmPassword'],
    });

type PasswordValues = z.infer<typeof passwordSchema>;

const getErrorMessage = (error: unknown): string | undefined => {
    if (typeof error !== 'object' || error === null || !('response' in error)) {
        return undefined;
    }
    const response = (error as { response?: { data?: { message?: unknown } } }).response;
    return typeof response?.data?.message === 'string' ? response.data.message : undefined;
};

export const PasswordChangeForm: FC = () => {
    const {
        register,
        handleSubmit,
        reset,
        formState: { errors, isSubmitting },
    } = useForm<PasswordValues>({
        resolver: zodResolver(passwordSchema),
    });

    const onSubmit = async (data: PasswordValues) => {
        try {
            await settingsService.changePassword({
                currentPassword: data.currentPassword,
                newPassword: data.newPassword,
            });
            toast.success('Şifreniz başarıyla güncellendi');
            reset();
        } catch (error: unknown) {
            console.error('Password change error:', error);
            toast.error(getErrorMessage(error) || 'Şifre güncellenirken bir hata oluştu');
        }
    };

    return (
        <div className="bg-white p-4 sm:p-6 rounded-2xl border border-zinc-200/80 shadow-sm hover:shadow-md motion-safe:transition-shadow h-fit min-w-0">
            <div className="flex items-center gap-3 border-b border-zinc-100 pb-4 mb-5">
                <div className="p-2 bg-amber-50 rounded-lg shrink-0">
                    <Lock className="w-5 h-5 text-amber-600" />
                </div>
                <h3 className="font-bold text-zinc-900">Şifre Değiştir</h3>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <PasswordInput
                    label="Mevcut Şifre"
                    placeholder="••••••••"
                    error={errors.currentPassword?.message}
                    {...register('currentPassword')}
                />

                <div className="h-px bg-zinc-100 my-1" />

                <PasswordInput
                    label="Yeni Şifre"
                    placeholder="••••••••"
                    error={errors.newPassword?.message}
                    {...register('newPassword')}
                />

                <PasswordInput
                    label="Yeni Şifre (Tekrar)"
                    placeholder="••••••••"
                    error={errors.confirmPassword?.message}
                    {...register('confirmPassword')}
                />

                <div className="pt-3 flex flex-col sm:flex-row sm:justify-end">
                    <Button
                        type="submit"
                        variant="secondary"
                        disabled={isSubmitting}
                        loading={isSubmitting}
                        icon={<RefreshCcw className="w-4 h-4" />}
                        className="w-full sm:w-auto font-semibold"
                    >
                        Şifreyi Güncelle
                    </Button>
                </div>
            </form>
        </div>
    );
};
