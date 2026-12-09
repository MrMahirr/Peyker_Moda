"use client";

import type { ReactNode } from "react";
import { LazyMotion, MotionConfig } from "framer-motion";

const motionFeaturesPromise =
  typeof window === "undefined"
    ? null
    : import("./motionFeatures").then((mod) => mod.default);

const loadMotionFeatures = () =>
  motionFeaturesPromise ??
  import("./motionFeatures").then((mod) => mod.default);

interface MotionProviderProps {
  children: ReactNode;
}

export function MotionProvider({ children }: MotionProviderProps) {
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={loadMotionFeatures} strict>
        {children}
      </LazyMotion>
    </MotionConfig>
  );
}
