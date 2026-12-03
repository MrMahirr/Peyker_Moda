import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ProductFormStep {
  id: number;
  title: string;
}

interface ProductFormStepperProps {
  steps: readonly ProductFormStep[];
  currentStep: number;
}

export const ProductFormStepper = ({ steps, currentStep }: ProductFormStepperProps) => {
  return (
    <nav
      aria-label="Ürün ekleme adımları"
      className="bg-surface border border-zinc-200/80 rounded-xl px-3.5 py-3.5 sm:px-6 sm:py-4 shadow-sm"
    >
      <ol className="flex items-center justify-between gap-2 sm:gap-4 min-w-0">
        {steps.map((step, index) => {
          const isActive = currentStep === step.id;
          const isCompleted = currentStep > step.id;

          return (
            <li
              key={step.id}
              aria-current={isActive ? 'step' : undefined}
              className={cn(
                'flex items-center min-w-0',
                index < steps.length - 1 && 'flex-1',
              )}
            >
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0">
                <span
                  className={cn(
                    'flex items-center justify-center w-8 h-8 rounded-full text-xs font-bold shrink-0 motion-safe:transition-colors motion-safe:duration-200',
                    isActive
                      ? 'bg-zinc-900 text-white shadow-sm'
                      : isCompleted
                        ? 'bg-zinc-900 text-white'
                        : 'bg-zinc-100 text-zinc-400 border border-zinc-200',
                  )}
                >
                  {isCompleted ? <Check className="w-4 h-4" aria-hidden="true" /> : step.id}
                </span>

                <span
                  className={cn(
                    'text-xs sm:text-[13px] font-semibold truncate max-w-[140px] sm:max-w-none motion-safe:transition-colors motion-safe:duration-200',
                    isActive ? 'inline text-zinc-900' : 'hidden sm:inline',
                    !isActive && (isCompleted ? 'text-zinc-700' : 'text-zinc-400'),
                  )}
                >
                  {step.title}
                </span>
              </div>

              {index < steps.length - 1 && (
                <div
                  className="flex-1 h-0.5 mx-2 sm:mx-4 bg-zinc-100 rounded-full overflow-hidden min-w-3"
                  aria-hidden="true"
                >
                  <div
                    className={cn(
                      'h-full bg-zinc-900 motion-safe:transition-all motion-safe:duration-300',
                      isCompleted ? 'w-full' : 'w-0',
                    )}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
