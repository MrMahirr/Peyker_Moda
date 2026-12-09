import Image, { type ImageProps } from "next/image";

import { isOptimizableImageSrc } from "@/lib/site/imageHosts";

export function AppImage({ alt, src, unoptimized, ...rest }: ImageProps) {
  const resolvedUnoptimized =
    unoptimized ??
    (typeof src === "string" ? !isOptimizableImageSrc(src) : false);

  return (
    <Image src={src} alt={alt} unoptimized={resolvedUnoptimized} {...rest} />
  );
}
