import { Heart } from "lucide-react";

type FavoriteButtonProps = {
  productName: string;
  favorited: boolean;
  onToggle: () => void;
};

export function FavoriteButton({
  productName,
  favorited,
  onToggle,
}: FavoriteButtonProps) {
  return (
    <button
      type="button"
      className="pointer-events-auto absolute right-2.5 top-2.5 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-stone-700 shadow-sm backdrop-blur-sm transition-all duration-300 hover:bg-white hover:text-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 [@media(hover:hover)]:translate-y-2 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:translate-y-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:translate-y-0 [@media(hover:hover)]:group-focus-within:opacity-100"
      onClick={onToggle}
      aria-label={`${productName} favorilere ekle`}
      aria-pressed={favorited}
    >
      <Heart
        aria-hidden="true"
        className={`h-5 w-5 ${favorited ? "fill-rose-500 text-rose-500" : ""}`}
      />
    </button>
  );
}
