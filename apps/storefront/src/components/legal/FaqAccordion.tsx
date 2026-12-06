"use client";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import type { LegalFaqItem } from "@/lib/legal";
import { RichLegalText } from "./RichLegalText";

interface FaqAccordionProps {
  items: LegalFaqItem[];
  idPrefix?: string;
}

export function FaqAccordion({ items, idPrefix = "faq" }: FaqAccordionProps) {
  if (items.length === 0) return null;

  return (
    <Accordion
      type="single"
      collapsible
      className="divide-y divide-stone-200/80 rounded-xl border border-stone-200/90 bg-stone-50/50 px-4 sm:px-6"
    >
      {items.map((item, index) => {
        const value = `${idPrefix}-${index}`;
        return (
          <AccordionItem
            key={value}
            value={value}
            className="border-stone-200/80"
          >
            <AccordionTrigger className="min-h-[52px] py-4 text-left text-[15px] font-medium text-stone-900 hover:text-amber-800 hover:no-underline focus-visible:ring-2 focus-visible:ring-amber-500">
              {item.question}
            </AccordionTrigger>
            <AccordionContent className="pb-5 text-sm leading-7 text-stone-600">
              <RichLegalText content={item.answer} />
            </AccordionContent>
          </AccordionItem>
        );
      })}
    </Accordion>
  );
}
