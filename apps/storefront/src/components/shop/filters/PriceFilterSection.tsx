import { useId } from "react";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Slider } from "@/components/ui/slider";
import { formatPrice } from "@/lib/utils";

type PriceFilterSectionProps = {
  min: number;
  max: number;
  value: [number, number];
  onChange: (value: number[]) => void;
  onCommit: (value: number[]) => void;
};

function snapPriceRangeToBounds(
  nextValue: number[],
  min: number,
  max: number,
  step: number,
): [number, number] {
  const rawMin = nextValue[0] ?? min;
  const rawMax = nextValue[1] ?? max;

  const snappedMin = rawMin < min + step ? min : Math.max(min, rawMin);
  const snappedMax = rawMax > max - step ? max : Math.min(max, rawMax);

  return [Math.min(snappedMin, snappedMax), Math.max(snappedMin, snappedMax)];
}

export function PriceFilterSection({
  min,
  max,
  value,
  onChange,
  onCommit,
}: PriceFilterSectionProps) {
  const rangeLabelId = useId();
  const span = Math.max(0, max - min);
  const step = span > 1000 ? 50 : span > 200 ? 25 : 10;
  const isDisabled = max <= min;

  const handleValueChange = (nextValue: number[]) => {
    onChange(snapPriceRangeToBounds(nextValue, min, max, step));
  };

  const handleValueCommit = (nextValue: number[]) => {
    onCommit(snapPriceRangeToBounds(nextValue, min, max, step));
  };

  return (
    <AccordionItem value="price" className="border-stone-200">
      <AccordionTrigger className="font-medium text-stone-800 hover:text-amber-600 hover:no-underline">
        Fiyat Aralığı
      </AccordionTrigger>
      <AccordionContent>
        <div
          className="px-2 pt-4"
          role="group"
          aria-labelledby={rangeLabelId}
        >
          <span id={rangeLabelId} className="sr-only">
            Fiyat aralığı seçimi
          </span>
          <Slider
            defaultValue={[min, max]}
            min={min}
            max={isDisabled ? min + 1 : max}
            step={step}
            value={value}
            disabled={isDisabled}
            thumbLabels={["En düşük fiyat", "En yüksek fiyat"]}
            onValueChange={handleValueChange}
            onValueCommit={handleValueCommit}
            className="mb-4"
          />
          <div className="flex justify-between text-sm font-medium text-stone-600">
            <span>{formatPrice(value[0])}</span>
            <span>{formatPrice(value[1])}</span>
          </div>
        </div>
      </AccordionContent>
    </AccordionItem>
  );
}
