import type * as React from "react";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  variant?: "plain" | "card" | "dashed";
  headingRef?: React.Ref<HTMLHeadingElement>;
  className?: string;
}

const VARIANT_CLASSES: Record<
  NonNullable<EmptyStateProps["variant"]>,
  string
> = {
  plain: "px-4 py-16",
  card: "rounded-2xl border border-stone-200/80 bg-white px-6 py-12 shadow-sm",
  dashed:
    "rounded-2xl border border-dashed border-stone-200 bg-stone-50/80 px-6 py-16",
};

export function EmptyState({
  icon,
  title,
  description,
  action,
  variant = "plain",
  headingRef,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        VARIANT_CLASSES[variant],
        className,
      )}
    >
      {icon && (
        <div
          aria-hidden="true"
          className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-stone-100 text-stone-400"
        >
          {icon}
        </div>
      )}
      <h3
        ref={headingRef}
        tabIndex={headingRef ? -1 : undefined}
        className="font-serif text-xl font-bold text-stone-900 focus:outline-none"
      >
        {title}
      </h3>
      {description && (
        <p className="mt-2 max-w-md text-sm leading-relaxed text-stone-500">
          {description}
        </p>
      )}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
