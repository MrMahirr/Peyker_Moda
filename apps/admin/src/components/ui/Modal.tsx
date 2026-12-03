import { useEffect, useId, type ReactNode } from 'react';
import { cn } from '../../lib/utils';
import { X } from 'lucide-react';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { isTopModal, pushModal, removeModal } from './modalStack';

type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'full';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  footer?: ReactNode;
  children: ReactNode;
  size?: ModalSize;
  closeButton?: boolean;
  className?: string;
  bodyClassName?: string;
}

const sizeMap: Record<ModalSize, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  full: 'max-w-6xl',
};

export const Modal = ({
  isOpen,
  onClose,
  title,
  description,
  footer,
  children,
  size = 'md',
  closeButton,
  className,
  bodyClassName,
}: ModalProps) => {
  const titleId = useId();
  const modalId = useId();

  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    pushModal(modalId);
    return () => {
      removeModal(modalId);
    };
  }, [isOpen, modalId]);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopModal(modalId)) {
        onClose();
      }
    };
    document.addEventListener('keydown', handler);
    return () => {
      document.removeEventListener('keydown', handler);
    };
  }, [isOpen, onClose, modalId]);

  if (!isOpen) return null;

  const hasHeader = Boolean(title || description);
  const showCloseButton = closeButton ?? hasHeader;
  const hasPaddingOverride = bodyClassName ? /(?:^|\s)p[xytrbl]?-/.test(bodyClassName) : false;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      {/* Overlay */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        className={cn(
          'relative w-full max-h-[92dvh] sm:max-h-[90dvh] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden',
          'motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 sm:motion-safe:slide-in-from-bottom-0 sm:motion-safe:zoom-in-95 motion-safe:duration-200',
          sizeMap[size],
          className,
        )}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
          <div className="h-1 w-10 rounded-full bg-zinc-300" />
        </div>

        {/* Header */}
        {hasHeader && (
          <div className="flex items-start justify-between gap-4 px-5 py-4 sm:px-6 sm:pt-6 sm:pb-4 border-b border-zinc-100 shrink-0">
            <div className="min-w-0">
              {title && (
                <h2 id={titleId} className="text-lg font-semibold text-zinc-800">
                  {title}
                </h2>
              )}
              {description && <p className="text-sm text-zinc-500 mt-1">{description}</p>}
            </div>
            {showCloseButton && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Kapat"
                className="size-11 sm:size-10 -mr-2 -mt-1 shrink-0 inline-flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        )}

        {!hasHeader && showCloseButton && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="absolute right-3 top-3 z-20 size-11 sm:size-10 inline-flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2"
          >
            <X className="h-5 w-5" />
          </button>
        )}

        {/* Body */}
        <div
          className={cn(
            'flex-1 overflow-y-auto overscroll-contain',
            !hasPaddingOverride && 'p-5 sm:p-6',
            bodyClassName,
          )}
        >
          {children}
        </div>

        {/* Optional Fixed Footer */}
        {footer && (
          <div className="shrink-0 border-t border-zinc-100 bg-zinc-50/70 px-5 py-4 sm:px-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
