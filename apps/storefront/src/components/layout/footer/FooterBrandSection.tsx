import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { BRAND_CONFIG, SOCIAL_LINKS } from "@/lib/site/siteConfig";

interface FooterBrandSectionProps {
  tradeName?: string;
}

export function FooterBrandSection({ tradeName }: FooterBrandSectionProps) {
  const displayName = (tradeName?.trim() || BRAND_CONFIG.name).toUpperCase();

  return (
    <div className="space-y-5">
      <Link
        href="/"
        className="inline-block rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      >
        <span className="bg-gradient-to-r from-amber-200 via-amber-300 to-amber-500 bg-clip-text font-serif text-2xl font-bold tracking-[0.08em] text-transparent">
          {displayName}
        </span>
      </Link>

      <p className="max-w-sm text-sm leading-relaxed text-stone-300">
        {BRAND_CONFIG.slogan}
      </p>

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        {SOCIAL_LINKS.map((link) => (
          <a
            key={link.platform}
            href={link.url}
            target={link.external ? "_blank" : undefined}
            rel={link.external ? "noopener noreferrer" : undefined}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-700/80 bg-stone-800/60 px-3.5 py-2 text-xs font-medium text-stone-200 transition-colors hover:border-amber-400/60 hover:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <span>{link.label}</span>
            {link.external && (
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </a>
        ))}
      </div>
    </div>
  );
}
