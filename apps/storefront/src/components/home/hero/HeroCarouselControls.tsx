import { Pause, Play } from "lucide-react";

import { CarouselNext, CarouselPrevious } from "@/components/ui/carousel";

type HeroCarouselControlsProps = {
  isPaused: boolean;
  showAutoplayControl: boolean;
  onTogglePause: () => void;
};

export function HeroCarouselControls({
  isPaused,
  showAutoplayControl,
  onTogglePause,
}: HeroCarouselControlsProps) {
  return (
    <>
      <CarouselPrevious
        aria-label="Önceki slayt"
        className="left-4 hidden size-11 border-black/50 bg-stone-900/60 text-amber-400 backdrop-blur-sm hover:bg-stone-900/80 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 md:flex"
      />
      <CarouselNext
        aria-label="Sonraki slayt"
        className="right-4 hidden size-11 border-black/50 bg-stone-900/60 text-amber-400 backdrop-blur-sm hover:bg-stone-900/80 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 md:flex"
      />
      {showAutoplayControl && (
        <button
          type="button"
          onClick={onTogglePause}
          aria-label={isPaused ? "Slaytları oynat" : "Slaytları duraklat"}
          className="absolute right-4 bottom-6 z-30 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-stone-900/75 text-white shadow-md backdrop-blur-sm transition-colors hover:bg-stone-900/95 hover:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-stone-900 md:right-8 md:bottom-8"
        >
          {isPaused ? (
            <Play className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Pause className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      )}
    </>
  );
}
