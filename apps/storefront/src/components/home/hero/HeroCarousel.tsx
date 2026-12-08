"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Autoplay from "embla-carousel-autoplay";

import {
  Carousel,
  CarouselContent,
  type CarouselApi,
} from "@/components/ui/carousel";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

import { HeroCarouselControls } from "./HeroCarouselControls";
import { HeroCarouselSlide } from "./HeroCarouselSlide";
import { HeroSlide } from "./types";

type HeroCarouselProps = {
  slides: HeroSlide[];
  firstFallbackSlideId?: number | string;
};

export function HeroCarousel({
  slides,
  firstFallbackSlideId,
}: HeroCarouselProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [api, setApi] = useState<CarouselApi>();
  const [isPlaying, setIsPlaying] = useState<boolean | null>(null);

  const autoplayPlugin = useMemo(
    () =>
      Autoplay({
        delay: 5000,
        stopOnInteraction: true,
        stopOnMouseEnter: true,
        stopOnFocusIn: true,
        playOnInit: !prefersReducedMotion,
      }),
    [prefersReducedMotion],
  );

  const plugins = useMemo(() => [autoplayPlugin], [autoplayPlugin]);

  const handleSetApi = useCallback((nextApi: CarouselApi) => {
    setApi(nextApi);
    const autoplay = nextApi?.plugins()?.autoplay;
    if (autoplay) {
      setIsPlaying(autoplay.isPlaying());
    }
  }, []);

  useEffect(() => {
    if (!api) return;

    const handlePlay = () => setIsPlaying(true);
    const handleStop = () => setIsPlaying(false);
    const handleReInit = () => {
      const autoplay = api.plugins()?.autoplay;
      if (autoplay) {
        setIsPlaying(autoplay.isPlaying());
      }
    };

    api.on("autoplay:play", handlePlay);
    api.on("autoplay:stop", handleStop);
    api.on("reInit", handleReInit);

    return () => {
      api.off("autoplay:play", handlePlay);
      api.off("autoplay:stop", handleStop);
      api.off("reInit", handleReInit);
    };
  }, [api]);

  useEffect(() => {
    if (!prefersReducedMotion) return;
    const autoplay = api?.plugins()?.autoplay;
    if (autoplay?.isPlaying()) {
      autoplay.stop();
    }
  }, [api, prefersReducedMotion]);

  const handleTogglePause = () => {
    const autoplay = api?.plugins()?.autoplay;
    if (!autoplay) return;

    if (autoplay.isPlaying()) {
      autoplay.stop();
    } else {
      autoplay.play();
    }
  };

  const isPaused = !(isPlaying ?? !prefersReducedMotion);

  return (
    <Carousel
      plugins={plugins}
      setApi={handleSetApi}
      aria-label="Öne çıkanlar"
      className="h-full w-full"
    >
      <CarouselContent className="h-full">
        {slides.map((slide, index) => (
          <HeroCarouselSlide
            key={slide.id}
            slide={slide}
            slideIndex={index}
            totalSlides={slides.length}
            priority={slide.id === 1 || slide.id === firstFallbackSlideId}
            isInitialSlide={index === 0}
          />
        ))}
      </CarouselContent>
      <HeroCarouselControls
        isPaused={isPaused}
        showAutoplayControl={slides.length > 1}
        onTogglePause={handleTogglePause}
      />
    </Carousel>
  );
}
