import type { LegalBlock, LegalSection as LegalSectionType } from "@/lib/legal";
import { FaqAccordion } from "./FaqAccordion";
import { RichLegalText } from "./RichLegalText";

interface LegalSectionProps {
  section: LegalSectionType;
  compact?: boolean;
}

function renderBlock(
  block: LegalBlock,
  sectionId: string,
  index: number,
  compact: boolean,
) {
  switch (block.type) {
    case "paragraph":
      return (
        <p
          key={index}
          className={`leading-relaxed text-stone-700 ${
            compact ? "text-sm" : "text-[15px] leading-7"
          }`}
        >
          <RichLegalText content={block.content} />
        </p>
      );

    case "list": {
      const ListTag = block.ordered ? "ol" : "ul";
      return (
        <ListTag
          key={index}
          className={`space-y-2.5 pl-5 text-stone-700 ${
            block.ordered ? "list-decimal" : "list-disc"
          } ${compact ? "text-sm" : "text-[15px] leading-7"}`}
        >
          {block.items.map((item, itemIndex) => (
            <li key={itemIndex} className="pl-1 marker:text-amber-700/80">
              <RichLegalText content={item} />
            </li>
          ))}
        </ListTag>
      );
    }

    case "table":
      return (
        <div
          key={index}
          className="overflow-hidden rounded-xl border border-stone-200/90 bg-stone-50/70"
        >
          {block.caption && (
            <div className="border-b border-stone-200/80 bg-stone-100/70 px-4 py-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-700">
                {block.caption}
              </h3>
            </div>
          )}
          <dl
            className={`divide-y divide-stone-200/70 ${
              compact ? "text-xs sm:text-sm" : "text-sm"
            }`}
          >
            {block.rows.map((row, rowIndex) => (
              <div
                key={`${row.label}-${rowIndex}`}
                className="grid grid-cols-1 gap-1 px-4 py-2.5 sm:grid-cols-3 sm:gap-4"
              >
                <dt className="font-medium text-stone-600">{row.label}</dt>
                <dd className="break-words text-stone-900 sm:col-span-2">
                  <RichLegalText content={row.value} />
                </dd>
              </div>
            ))}
          </dl>
        </div>
      );

    case "itemsTable": {
      const colCount = Math.max(1, block.columns.length);
      return (
        <div
          key={index}
          className="overflow-x-auto rounded-xl border border-stone-200/90 bg-white"
        >
          <table className="w-full min-w-[480px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-100/80">
                {block.columns.map((column, colIndex) => (
                  <th
                    key={colIndex}
                    scope="col"
                    className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-stone-700"
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200/70">
              {block.rows.map((row, rowIndex) => (
                <tr
                  key={rowIndex}
                  className="align-top odd:bg-white even:bg-stone-50/40"
                >
                  {row.map((cell, cellIndex) => (
                    <td
                      key={cellIndex}
                      className="px-4 py-3 text-stone-700 first:font-medium first:text-stone-900"
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {block.footer.length > 0 && (
              <tfoot className="border-t border-stone-200 bg-stone-50/90">
                {block.footer.map((row, footerIndex) => {
                  const isLast = footerIndex === block.footer.length - 1;
                  return (
                    <tr
                      key={`${row.label}-${footerIndex}`}
                      className={
                        isLast
                          ? "border-t border-stone-300/80 font-semibold text-stone-950"
                          : "border-t border-stone-200/70 text-stone-700"
                      }
                    >
                      <th
                        scope="row"
                        colSpan={Math.max(1, colCount - 1)}
                        className="px-4 py-2.5 text-right text-xs font-semibold sm:text-sm"
                      >
                        {row.label}
                      </th>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap text-xs sm:text-sm">
                        {row.value}
                      </td>
                    </tr>
                  );
                })}
              </tfoot>
            )}
          </table>
        </div>
      );
    }

    case "note":
      return (
        <div
          key={index}
          className="rounded-xl border border-amber-200/90 bg-amber-50/70 px-4 py-3.5 text-sm leading-relaxed text-amber-950"
        >
          <p>
            <RichLegalText content={block.content} />
          </p>
        </div>
      );

    case "faq":
      return (
        <FaqAccordion
          key={index}
          items={block.items}
          idPrefix={`${sectionId}-${index}`}
        />
      );
  }
}

export function LegalSection({ section, compact = false }: LegalSectionProps) {
  return (
    <section
      id={section.id}
      className={`scroll-mt-28 ${
        compact ? "space-y-3" : "space-y-4"
      } break-inside-avoid-page`}
    >
      <h2
        className={`font-serif font-bold tracking-tight text-stone-900 ${
          compact ? "text-base" : "text-xl md:text-[22px]"
        }`}
      >
        {section.title}
      </h2>
      <div className={compact ? "space-y-3" : "space-y-4"}>
        {section.blocks.map((block, index) =>
          renderBlock(block, section.id, index, compact),
        )}
      </div>
    </section>
  );
}
