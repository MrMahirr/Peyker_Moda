import Link from "next/link";
import { ReactNode } from "react";

interface HeaderIconLinkProps {
  href: string;
  icon: ReactNode;
  count?: number;
  countClassName: string;
  mounted: boolean;
  label: string;
}

export function HeaderIconLink({
  href,
  icon,
  count = 0,
  countClassName,
  mounted,
  label,
}: HeaderIconLinkProps) {
  const accessibleLabel =
    mounted && count > 0 ? `${label} (${count})` : label;

  return (
    <Link
      href={href}
      className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-md transition-colors hover:text-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
      aria-label={accessibleLabel}
    >
      <span className="relative inline-flex">
        {icon}
        {mounted && count > 0 && (
          <span
            aria-hidden="true"
            className={`absolute -right-2 -top-2 flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold text-white ${countClassName}`}
          >
            {count}
          </span>
        )}
      </span>
    </Link>
  );
}
