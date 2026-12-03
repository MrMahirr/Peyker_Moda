import React from 'react';
import { cn } from '../../lib/utils';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  padding?: boolean;
  title?: string;
  description?: string;
}

export const Card = ({ children, className, padding = true, title, description }: CardProps) => {
  return (
    <div
      className={cn(
        "bg-surface rounded-xl border border-zinc-200/80 shadow-sm",
        padding && "p-4 sm:p-6",
        className
      )}
    >
      {(title || description) && (
        <CardHeader title={title || ''} description={description} />
      )}
      {children}
    </div>
  );
};

interface CardHeaderProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export const CardHeader = ({ title, description, action, className }: CardHeaderProps) => {
  return (
    <div
      className={cn(
        action
          ? "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4"
          : "flex items-start justify-between mb-4",
        className
      )}
    >
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-zinc-800">{title}</h3>
        {description && (
          <p className="text-xs text-zinc-400 mt-0.5">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
};
