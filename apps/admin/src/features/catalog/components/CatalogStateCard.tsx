import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface CatalogLoadingCardProps {
  message: string;
}

export const CatalogLoadingCard = ({ message }: CatalogLoadingCardProps) => (
  <div className="bg-surface rounded-xl border border-zinc-200/80 p-10 shadow-sm flex flex-col items-center justify-center gap-3 min-h-64">
    <Loader2 className="w-8 h-8 animate-spin text-primary" />
    <p className="text-sm font-medium text-zinc-500">{message}</p>
  </div>
);

interface CatalogErrorCardProps {
  message: string;
  description?: string;
  onRetry?: () => void;
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
}

export const CatalogErrorCard = ({
  message,
  description,
  onRetry,
  secondaryAction,
}: CatalogErrorCardProps) => (
  <div
    role="alert"
    className="bg-surface rounded-xl border border-red-200/80 p-8 shadow-sm flex flex-col items-center justify-center text-center gap-4 min-h-64"
  >
    <div className="h-11 w-11 rounded-full bg-red-50 flex items-center justify-center text-red-600">
      <AlertCircle className="h-5 w-5" />
    </div>
    <div>
      <p className="text-sm font-semibold text-zinc-900">{message}</p>
      {description && <p className="text-xs text-zinc-500 mt-1">{description}</p>}
    </div>
    {(onRetry || secondaryAction) && (
      <div className="flex flex-col-reverse sm:flex-row gap-2 w-full sm:w-auto">
        {secondaryAction && (
          <Button
            variant="secondary"
            size="sm"
            onClick={secondaryAction.onClick}
            className="w-full sm:w-auto min-h-11 sm:min-h-9"
          >
            {secondaryAction.label}
          </Button>
        )}
        {onRetry && (
          <Button
            variant={secondaryAction ? 'primary' : 'secondary'}
            size="sm"
            icon={<RefreshCw className="h-4 w-4" />}
            onClick={onRetry}
            className="w-full sm:w-auto min-h-11 sm:min-h-9"
          >
            Tekrar Dene
          </Button>
        )}
      </div>
    )}
  </div>
);
