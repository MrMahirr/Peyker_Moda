import { Clock, RefreshCw, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { AuthErrorKind } from '@/context/AuthContext';

interface AuthConnectionErrorProps {
    message?: string;
    kind?: AuthErrorKind;
    retryAfterSeconds?: number | null;
    isRetrying?: boolean;
    onRetry: () => void;
}

export const AuthConnectionError = ({
    message = 'Sunucuya ulaşılamıyor',
    kind = 'connection',
    retryAfterSeconds = null,
    isRetrying = false,
    onRetry,
}: AuthConnectionErrorProps) => {
    const isRateLimited = kind === 'rate-limit';
    const hasCooldown = typeof retryAfterSeconds === 'number' && retryAfterSeconds > 0;

    const description = isRateLimited
        ? hasCooldown
            ? `Oturum doğrulama istek sınırı aşıldı. ${retryAfterSeconds} saniye sonra tekrar deneyebilirsiniz.`
            : 'Oturum doğrulama istek sınırı aşıldı. Kısa bir süre bekleyip tekrar deneyin.'
        : 'Oturumunuz doğrulanamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.';

    const buttonLabel = hasCooldown ? `Tekrar dene (${retryAfterSeconds}s)` : 'Tekrar dene';

    return (
        <div className="min-h-screen flex items-center justify-center bg-background p-4">
            <Card className="w-full max-w-md text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-600">
                    {isRateLimited ? (
                        <Clock className="h-6 w-6" aria-hidden="true" />
                    ) : (
                        <WifiOff className="h-6 w-6" aria-hidden="true" />
                    )}
                </div>
                <h2 className="text-base font-semibold text-zinc-900">{message}</h2>
                <p className="mt-2 text-sm text-zinc-500">{description}</p>
                <div className="mt-6 flex justify-center">
                    <Button
                        type="button"
                        onClick={onRetry}
                        loading={isRetrying}
                        disabled={hasCooldown}
                        icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
                    >
                        {buttonLabel}
                    </Button>
                </div>
            </Card>
        </div>
    );
};
