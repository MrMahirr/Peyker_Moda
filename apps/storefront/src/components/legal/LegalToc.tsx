"use client";

import { useEffect, useState } from "react";
import { ChevronDown, List } from "lucide-react";
import { LegalPrintButton } from "./LegalPrintButton";

export interface TocItem {
  id: string;
  title: string;
}

interface LegalTocProps {
  items: TocItem[];
}

export function LegalToc({ items }: LegalTocProps) {
  const [activeId, setActiveId] = useState<string>(items[0]?.id ?? "");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (items.length === 0 || typeof IntersectionObserver === "undefined") {
      return;
    }

    const elements = items
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top,
          );

        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      {
        rootMargin: "-112px 0px -65% 0px",
        threshold: [0, 0.25, 0.5],
      },
    );

    elements.forEach((element) => observer.observe(element));

    return () => {
      observer.disconnect();
    };
  }, [items]);

  if (items.length === 0) return null;

  const handleLinkClick = (id: string) => {
    setActiveId(id);
    setMobileOpen(false);
  };

  return (
    <aside
      aria-label="Sayfa içindekiler"
      className="no-print lg:sticky lg:top-28 lg:self-start"
    >
      {/* Mobile collapsible TOC */}
      <div className="rounded-xl border border-stone-200 bg-white shadow-xs lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          className="flex min-h-[48px] w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-xl"
        >
          <span className="flex items-center gap-2.5">
            <List className="h-4 w-4 text-amber-700" aria-hidden="true" />
            İçindekiler ({items.length})
          </span>
          <ChevronDown
            className={`h-4 w-4 text-stone-500 transition-transform duration-200 ${
              mobileOpen ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </button>

        {mobileOpen && (
          <nav className="border-t border-stone-100 px-3 py-2">
            <ul className="space-y-1">
              {items.map((item) => {
                const isActive = activeId === item.id;
                return (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      onClick={() => handleLinkClick(item.id)}
                      className={`flex min-h-[44px] items-center rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                        isActive
                          ? "bg-amber-50 font-medium text-amber-900"
                          : "text-stone-600 hover:bg-stone-50 hover:text-stone-900"
                      }`}
                    >
                      {item.title}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </div>

      {/* Desktop sticky TOC */}
      <div className="hidden rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs lg:block">
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-stone-500">
          İçindekiler
        </p>
        <nav>
          <ul className="space-y-1 border-l border-stone-200">
            {items.map((item) => {
              const isActive = activeId === item.id;
              return (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    onClick={() => handleLinkClick(item.id)}
                    aria-current={isActive ? "location" : undefined}
                    className={`-ml-px block border-l-2 py-2 pl-3.5 pr-2 text-sm leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-r ${
                      isActive
                        ? "border-amber-600 bg-amber-50/70 font-medium text-stone-950"
                        : "border-transparent text-stone-600 hover:border-stone-400 hover:text-stone-900"
                    }`}
                  >
                    {item.title}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="mt-5 border-t border-stone-100 pt-4">
          <LegalPrintButton label="Belgeyi Yazdır" className="w-full" />
        </div>
      </div>
    </aside>
  );
}
