import { AppImage } from "@/components/ui/app-image";

import { CarouselItem } from "@/components/ui/carousel";

import { HeroSlideContent } from "./HeroSlideContent";
import { HeroSlide } from "./types";

type HeroCarouselSlideProps = {
  slide: HeroSlide;
  slideIndex: number;
  totalSlides: number;
  preload?: boolean;
  isInitialSlide?: boolean;
};

export function HeroCarouselSlide({
  slide,
  slideIndex,
  totalSlides,
  preload = slideIndex === 0,
  isInitialSlide = false,
}: HeroCarouselSlideProps) {
  return (
    <CarouselItem
      aria-label={`${slideIndex + 1} / ${totalSlides}`}
      className="relative h-screen w-full"
    >
      <AppImage
        src={slide.image}
        alt={slide.title}
        fill
        sizes="100vw"
        className="object-cover brightness-[0.7]"
        preload={preload}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-stone-900/40 via-transparent to-transparent" />
      <HeroSlideContent slide={slide} isInitialSlide={isInitialSlide} />
    </CarouselItem>
  );
}
