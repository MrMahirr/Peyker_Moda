import { useState } from 'react';
import axios from 'axios';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { useAuth } from '@/context/AuthContext';
import { getRetryAfterSeconds } from '@/lib/retryAfter';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

const loginSchema = z.object({
    email: z.string().email('Geçerli bir e-posta adresi giriniz'),
    password: z.string().min(6, 'Şifre en az 6 karakter olmalıdır'),
});

type LoginFormData = z.infer<typeof loginSchema>;

const LOGIN_RETRY_AFTER_HEADERS = [
    'retry-after',
    'retry-after-auth',
    'retry-after-default',
    'retry-after-refresh-token',
] as const;

export const LoginForm = () => {
    const { login } = useAuth();
    const navigate = useNavigate();
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm<LoginFormData>({
        resolver: zodResolver(loginSchema),
    });

    const onSubmit = async (data: LoginFormData) => {
        setIsLoading(true);
        setError(null);
        try {
            await login(data);
            toast.success('Giriş başarılı!', { duration: 2000 });
            navigate('/');
        } catch (err) {
            if (axios.isAxiosError(err) && err.response?.status === 429) {
                const retryAfter = getRetryAfterSeconds(
                    err.response?.headers,
                    LOGIN_RETRY_AFTER_HEADERS,
                );
                const message =
                    retryAfter !== null
                        ? `Çok fazla giriş denemesi. Lütfen ${retryAfter} saniye sonra tekrar deneyin.`
                        : 'Çok fazla giriş denemesi. Lütfen biraz sonra tekrar deneyin.';
                toast.error(message);
                setError(message);
            } else if (axios.isAxiosError(err) && err.response?.status === 401) {
                toast.error('Giriş başarısız. Bilgilerinizi kontrol edin.');
                setError('Geçersiz e-posta veya şifre.');
            } else {
                const message = 'Giriş yapılamadı. Lütfen tekrar deneyin.';
                toast.error(message);
                setError(message);
            }
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="w-full bg-surface rounded-2xl shadow-xl border border-white/10 p-6 sm:p-8">
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                <Input
                    label="E-posta"
                    type="email"
                    placeholder="ornek@peyker.com"
                    error={errors.email?.message}
                    {...register('email')}
                />
                
                <div className="space-y-1">
                    <PasswordInput
                        label="Şifre"
                        placeholder="••••••"
                        error={errors.password?.message}
                        {...register('password')}
                    />
                    <div className="flex justify-end pt-1">
                        <span className="text-xs text-zinc-400 font-medium cursor-not-allowed" title="Şu an devre dışı">
                            Şifremi unuttum
                        </span>
                    </div>
                </div>

                {error && (
                    <div className="p-3 text-sm text-red-600 bg-red-50 rounded-lg font-medium">
                        {error}
                    </div>
                )}

                <Button type="submit" className="w-full mt-2" size="lg" loading={isLoading}>
                    Giriş Yap
                </Button>
            </form>
        </div>
    );
};
