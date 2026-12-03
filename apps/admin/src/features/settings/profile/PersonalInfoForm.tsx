import { useEffect, useRef, useState, type ChangeEvent, type FC } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { User, Save, Camera, Trash2 } from 'lucide-react';
import { settingsService } from '../services/settings.service';
import { toast } from 'sonner';

const ALLOWED_AVATAR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_AVATAR_SIZE_BYTES = 2 * 1024 * 1024; // 2MB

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
        avatar?: string | null;
    };
    onAvatarUpdated?: (avatarUrl: string | null) => void;
}

const getApiErrorMessage = (error: unknown, fallback: string): string => {
    if (typeof error === 'object' && error !== null && 'response' in error) {
        const response = (error as { response?: { data?: { message?: unknown } } }).response;
        const message = response?.data?.message;
        if (typeof message === 'string' && message.trim()) {
            return message;
        }
        if (Array.isArray(message) && typeof message[0] === 'string' && message[0].trim()) {
            return message[0];
        }
    }
    return fallback;
};

export const PersonalInfoForm: FC<PersonalInfoFormProps> = ({ initialData, onAvatarUpdated }) => {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [avatarUrl, setAvatarUrl] = useState<string | null>(initialData.avatar ?? null);
    const [avatarLoadError, setAvatarLoadError] = useState(false);
    const [uploadingAvatar, setUploadingAvatar] = useState(false);
    const [removingAvatar, setRemovingAvatar] = useState(false);

    useEffect(() => {
        setAvatarUrl(initialData.avatar ?? null);
        setAvatarLoadError(false);
    }, [initialData.avatar]);

    const {
        register,
        handleSubmit,
        formState: { errors, isSubmitting, isDirty },
    } = useForm<PersonalInfoValues>({
        resolver: zodResolver(personalInfoSchema),
        defaultValues: {
            firstName: initialData.firstName,
            lastName: initialData.lastName,
            email: initialData.email,
        },
    });

    const handleAvatarSelect = async (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;

        if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
            toast.error('Yalnızca JPG, PNG veya WEBP formatında fotoğraf yükleyebilirsiniz.');
            return;
        }

        if (file.size > MAX_AVATAR_SIZE_BYTES) {
            toast.error('Fotoğraf boyutu en fazla 2 MB olabilir.');
            return;
        }

        setUploadingAvatar(true);
        try {
            const updatedUser = await settingsService.uploadAvatar(file);
            if (!updatedUser?.avatar) {
                throw new Error('Yüklenen fotoğraf URL bilgisi alınamadı');
            }

            setAvatarUrl(updatedUser.avatar);
            setAvatarLoadError(false);
            onAvatarUpdated?.(updatedUser.avatar);
            toast.success('Profil fotoğrafı güncellendi');
        } catch (error: unknown) {
            toast.error(getApiErrorMessage(error, 'Profil fotoğrafı yüklenemedi'));
        } finally {
            setUploadingAvatar(false);
        }
    };

    const handleAvatarRemove = async () => {
        setRemovingAvatar(true);
        try {
            await settingsService.removeAvatar();
            setAvatarUrl(null);
            setAvatarLoadError(false);
            onAvatarUpdated?.(null);
            toast.success('Profil fotoğrafı kaldırıldı');
        } catch (error: unknown) {
            toast.error(getApiErrorMessage(error, 'Profil fotoğrafı kaldırılamadı'));
        } finally {
            setRemovingAvatar(false);
        }
    };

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
                    <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-full bg-zinc-100 flex items-center justify-center text-zinc-500 text-xl sm:text-2xl font-bold border-2 border-zinc-200 shrink-0 overflow-hidden">
                        {avatarUrl && !avatarLoadError ? (
                            <img
                                src={avatarUrl}
                                alt={`${initialData.firstName} ${initialData.lastName} profil fotoğrafı`}
                                className="h-full w-full object-cover"
                                onError={() => setAvatarLoadError(true)}
                            />
                        ) : (
                            initials
                        )}
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={handleAvatarSelect}
                            aria-label="Profil fotoğrafı seç"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                loading={uploadingAvatar}
                                disabled={removingAvatar}
                                icon={<Camera className="w-4 h-4" />}
                                onClick={() => fileInputRef.current?.click()}
                                className="w-full sm:w-auto min-h-11 sm:min-h-9 font-semibold"
                            >
                                Fotoğraf Değiştir
                            </Button>
                            {avatarUrl && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    loading={removingAvatar}
                                    disabled={uploadingAvatar}
                                    icon={<Trash2 className="w-4 h-4" />}
                                    onClick={handleAvatarRemove}
                                    className="w-full sm:w-auto min-h-11 sm:min-h-9 text-zinc-600 hover:text-red-600"
                                >
                                    Kaldır
                                </Button>
                            )}
                        </div>
                        <span className="text-[11px] text-zinc-500">
                            JPG, PNG veya WEBP · En fazla 2 MB
                        </span>
                    </div>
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
