import React from 'react';
import { cn } from '../../lib/utils';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: React.ReactNode;
  error?: string;
  icon?: React.ReactNode;
  suffix?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, icon, suffix, className, id, ...props }, ref) => {
    const inputId = id || (typeof label === 'string' ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

    return (
      <div className="space-y-1.5">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-zinc-700">
            {label}
          </label>
        )}
        <div className="relative">
          {icon && (
            <div className="pointer-events-none z-10 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400">
              {icon}
            </div>
          )}
          <input
            ref={ref}
            id={inputId}
            className={cn(
              "w-full min-h-11 sm:min-h-0 h-10 rounded-lg border border-zinc-200 bg-white text-base sm:text-sm text-zinc-800 placeholder:text-zinc-400",
              "focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 motion-safe:transition-all",
              icon ? "pl-10" : "pl-4",
              suffix ? "pr-10" : "pr-4",
              error && "border-red-300 focus:ring-red-200 focus:border-red-400",
              className
            )}
            {...props}
          />
          {suffix && (
            <div className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 flex items-center justify-center">
              {suffix}
            </div>
          )}
        </div>
        {error && (
          <p className="text-xs text-red-500 mt-1">{error}</p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
