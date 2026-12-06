"use client";

import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useConsent } from "@/components/consent";
import { getRoutesByFooterGroup, type FooterLinkGroup } from "@/lib/site/siteConfig";

interface ColumnDef {
  id: FooterLinkGroup;
  title: string;
}

const FOOTER_COLUMNS: readonly ColumnDef[] = [
  { id: "corporate", title: "Kurumsal" },
  { id: "help", title: "Yardım" },
  { id: "legal", title: "Yasal" },
];

export function FooterLinkColumns() {
  const { openPreferences } = useConsent();

  return (
    <>
      {/* Desktop Columns */}
      <div className="hidden gap-8 md:grid md:grid-cols-3">
        {FOOTER_COLUMNS.map((column) => {
          const routes = getRoutesByFooterGroup(column.id);
          return (
            <div key={column.id} className="space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-300/90">
                {column.title}
              </h3>
              <ul className="space-y-1.5">
                {routes.map((route) => (
                  <li key={route.slug}>
                    <Link
                      href={route.slug}
                      className="inline-flex min-h-[36px] items-center rounded-sm text-sm text-stone-300 transition-colors hover:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    >
                      {route.title}
                    </Link>
                  </li>
                ))}
                {column.id === "legal" && (
                  <li>
                    <button
                      type="button"
                      onClick={openPreferences}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-sm text-left text-sm text-stone-300 transition-colors hover:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    >
                      <SlidersHorizontal
                        className="h-3.5 w-3.5 text-amber-400/90"
                        aria-hidden="true"
                      />
                      <span>Çerez Tercihleri</span>
                    </button>
                  </li>
                )}
              </ul>
            </div>
          );
        })}
      </div>

      {/* Mobile Accordion */}
      <div className="md:hidden">
        <Accordion type="multiple" className="w-full divide-y divide-stone-800 border-y border-stone-800">
          {FOOTER_COLUMNS.map((column) => {
            const routes = getRoutesByFooterGroup(column.id);
            return (
              <AccordionItem
                key={column.id}
                value={column.id}
                className="border-stone-800"
              >
                <AccordionTrigger className="min-h-[48px] py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-amber-300/90 hover:no-underline [&>svg]:text-stone-400">
                  {column.title}
                </AccordionTrigger>
                <AccordionContent className="pb-4">
                  <ul className="space-y-1">
                    {routes.map((route) => (
                      <li key={route.slug}>
                        <Link
                          href={route.slug}
                          className="flex min-h-[44px] items-center rounded-md px-1 text-sm text-stone-300 transition-colors hover:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                        >
                          {route.title}
                        </Link>
                      </li>
                    ))}
                    {column.id === "legal" && (
                      <li>
                        <button
                          type="button"
                          onClick={openPreferences}
                          className="flex min-h-[44px] w-full items-center gap-2 rounded-md px-1 text-left text-sm text-stone-300 transition-colors hover:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                        >
                          <SlidersHorizontal
                            className="h-3.5 w-3.5 text-amber-400/90"
                            aria-hidden="true"
                          />
                          <span>Çerez Tercihleri</span>
                        </button>
                      </li>
                    )}
                  </ul>
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
      </div>
    </>
  );
}
