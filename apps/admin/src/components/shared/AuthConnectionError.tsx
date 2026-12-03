import { RefreshCw, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

interface AuthConnectionErrorProps {
    message?: string;
    isRetrying?: boolean;
    onRetry: () => void;
}

export const AuthConnectionError = ({
    message = 'Sunucuya ulaşılamıyor',
    isRetrying = false,
    onRetry,
}: AuthConnectionErrorProps) => {
    return (
        <div className="min-h-screen flex items-center justify-center bg-background p-4">
            <Card className="w-full max-w-md text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-600">
                    <WifiOff className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="text-base font-semibold text-zinc-900">{message}</h2>
                <p className="mt-2 text-sm text-zinc-500">
                    Oturumunuz doğrulanamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.
                </p>
                <div className="mt-6 flex justify-center">
                    <Button
                        type="button"
                        onClick={onRetry}
                        loading={isRetrying}
                        icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
                    >
                        Tekrar dene
                    </Button>
                </div>
            </Card>
        </div>
    );
};
