import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface TabStripItem<T extends string = string> {
  id: T;
  label: string;
  icon?: LucideIcon;
  badge?: ReactNode;
}

interface TabStripProps<T extends string = string> {
  tabs: readonly TabStripItem<T>[];
  value: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
}

export function TabStrip<T extends string = string>({
  tabs,
  value,
  onChange,
  ariaLabel,
  className,
}: TabStripProps<T>) {
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const prevValueRef = useRef<T | null>(null);

  useEffect(() => {
    const prevValue = prevValueRef.current;
    prevValueRef.current = value;

    const activeEl = tabRefs.current[value];
    if (!activeEl) return;

    if (prevValue === null && activeEl.offsetLeft <= 24) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    activeEl.scrollIntoView({
      inline: 'nearest',
      block: 'nearest',
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }, [value]);

  const activeIndex = tabs.findIndex((tab) => tab.id === value);
  const focusableIndex = activeIndex >= 0 ? activeIndex : 0;

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (tabs.length === 0) return;

    let nextIndex: number | null = null;
    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (currentIndex + 1) % tabs.length;
        break;
      case 'ArrowLeft':
        nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = tabs.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    const nextTab = tabs[nextIndex];
    if (!nextTab) return;

    onChange(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  };

  return (
    <div
      className={cn(
        'w-full sm:w-fit max-w-full min-w-0 rounded-xl bg-zinc-100/80 border border-zinc-200/70',
        className,
      )}
    >
      <div
        role="tablist"
        aria-label={ariaLabel}
        aria-orientation="horizontal"
        className="relative flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden snap-x snap-mandatory scroll-px-4 px-4 py-1 [mask-image:linear-gradient(to_right,transparent,black_16px,black_calc(100%_-_16px),transparent)]"
      >
        {tabs.map((tab, index) => {
          const isActive = tab.id === value;
          const Icon = tab.icon;

          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              tabIndex={index === focusableIndex ? 0 : -1}
              onClick={() => onChange(tab.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={cn(
                'shrink-0 snap-start whitespace-nowrap min-h-11 sm:min-h-10 inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg text-sm font-semibold border',
                'motion-safe:transition-all motion-safe:duration-200',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-1',
                isActive
                  ? 'bg-white text-zinc-900 shadow-sm border-zinc-200/70'
                  : 'bg-transparent text-zinc-500 hover:text-zinc-800 hover:bg-zinc-50/80 border-transparent',
              )}
            >
              {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge !== null && (
                <span className="shrink-0">{tab.badge}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
