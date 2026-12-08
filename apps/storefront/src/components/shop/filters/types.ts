export type FilterAttributes = {
  sizes: string[];
  colors: Array<{ name: string; value: string }>;
  priceRange: [number, number];
};

export const DEFAULT_PRICE_RANGE: [number, number] = [0, 5000];
