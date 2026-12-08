import { Fragment } from "react";
import Link from "next/link";
import {
  isInternalLegalHref,
  isSafeLegalHref,
  type LegalInline,
} from "@/lib/legal";

interface LegalPlaceholderBadgeProps {
  label: string;
}

export function LegalPlaceholderBadge({ label }: LegalPlaceholderBadgeProps) {
  return (
    <span className="inline-block rounded border border-amber-300/90 bg-amber-50 px-1.5 py-0.5 text-[0.9em] font-medium text-amber-900">
      [{label}]
    </span>
  );
}

interface RichLegalTextProps {
  content: LegalInline[];
}

const LEGAL_LINK_CLASS =
  "font-medium text-amber-800 underline decoration-amber-500/70 underline-offset-4 transition-colors hover:text-amber-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-sm";

export function RichLegalText({ content }: RichLegalTextProps) {
  return (
    <>
      {content.map((inline, index) => {
        switch (inline.type) {
          case "text":
            return <Fragment key={index}>{inline.value}</Fragment>;

          case "strong":
            return (
              <strong key={index} className="font-semibold text-stone-900">
                {inline.value}
              </strong>
            );

          case "placeholder":
            return (
              <LegalPlaceholderBadge key={index} label={inline.label} />
            );

          case "link": {
            const href = inline.href.trim();
            if (!isSafeLegalHref(href)) {
              return <Fragment key={index}>{inline.label}</Fragment>;
            }

            if (isInternalLegalHref(href)) {
              return (
                <Link key={index} href={href} className={LEGAL_LINK_CLASS}>
                  {inline.label}
                </Link>
              );
            }

            return (
              <a key={index} href={href} className={LEGAL_LINK_CLASS}>
                {inline.label}
              </a>
            );
          }
        }
      })}
    </>
  );
}
