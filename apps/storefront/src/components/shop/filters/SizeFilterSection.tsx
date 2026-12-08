import { useId } from "react";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

type SizeFilterSectionProps = {
  sizes: string[];
  selectedSizes: string[];
  onSizeChange: (size: string, checked: boolean) => void;
};

export function SizeFilterSection({
  sizes,
  selectedSizes,
  onSizeChange,
}: SizeFilterSectionProps) {
  const idPrefix = useId();

  return (
    <AccordionItem value="size" className="border-stone-200">
      <AccordionTrigger className="font-medium text-stone-800 hover:text-amber-600 hover:no-underline">
        Beden
      </AccordionTrigger>
      <AccordionContent>
        <fieldset className="pt-2">
          <legend className="sr-only">Beden filtresi</legend>
          <div className="grid grid-cols-4 gap-2 p-1">
            {sizes.map((size, index) => {
              const inputId = `${idPrefix}-size-${index}`;
              return (
                <div
                  key={size}
                  className="relative flex items-center justify-center"
                >
                  <input
                    type="checkbox"
                    id={inputId}
                    className="peer sr-only"
                    checked={selectedSizes.includes(size)}
                    onChange={(event) =>
                      onSizeChange(size, event.target.checked)
                    }
                  />
                  <label
                    htmlFor={inputId}
                    className="flex min-h-11 w-full cursor-pointer items-center justify-center rounded-md border border-stone-200 text-sm text-stone-700 transition-all hover:border-amber-500 peer-checked:border-stone-900 peer-checked:bg-stone-900 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-amber-500 peer-focus-visible:ring-offset-2"
                  >
                    {size}
                  </label>
                </div>
              );
            })}
          </div>
        </fieldset>
      </AccordionContent>
    </AccordionItem>
  );
}
