import { useId } from "react";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

import { FilterAttributes } from "./types";

type ColorFilterSectionProps = {
  colors: FilterAttributes["colors"];
  selectedColors: string[];
  onColorChange: (color: string) => void;
};

export function ColorFilterSection({
  colors,
  selectedColors,
  onColorChange,
}: ColorFilterSectionProps) {
  const idPrefix = useId();

  return (
    <AccordionItem value="color" className="border-stone-200">
      <AccordionTrigger className="font-medium text-stone-800 hover:text-amber-600 hover:no-underline">
        Renk
      </AccordionTrigger>
      <AccordionContent>
        <fieldset className="pt-2">
          <legend className="sr-only">Renk filtresi</legend>
          <div className="grid grid-cols-2 gap-2 p-1">
            {colors.map((color, index) => {
              const inputId = `${idPrefix}-color-${index}`;
              return (
                <div
                  key={color.name}
                  className="relative flex items-center justify-center"
                >
                  <input
                    type="checkbox"
                    id={inputId}
                    className="peer sr-only"
                    checked={selectedColors.includes(color.name)}
                    onChange={() => onColorChange(color.name)}
                  />
                  <label
                    htmlFor={inputId}
                    className="flex min-h-11 w-full cursor-pointer items-center justify-center rounded-md border border-stone-200 px-2 text-sm text-stone-700 transition-all hover:border-amber-500 peer-checked:border-stone-900 peer-checked:bg-stone-900 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-amber-500 peer-focus-visible:ring-offset-2"
                  >
                    <span>{color.name}</span>
                    <span className="sr-only"> rengini filtrele</span>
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
