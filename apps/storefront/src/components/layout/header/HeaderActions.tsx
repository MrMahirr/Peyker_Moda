import { Heart, Search, ShoppingBag } from "lucide-react";
import { StoreUser } from "@/lib/api";
import { HeaderIconLink } from "./HeaderIconLink";
import { UserAccountMenu } from "./UserAccountMenu";

interface HeaderActionsProps {
  shouldApplyScrolledStyle: boolean;
  mounted: boolean;
  itemCount: number;
  favoriteCount: number;
  isLoggedIn: boolean;
  user: StoreUser | null;
  onSearchClick: () => void;
  onLogout: () => void;
}

export function HeaderActions({
  shouldApplyScrolledStyle,
  mounted,
  itemCount,
  favoriteCount,
  isLoggedIn,
  user,
  onSearchClick,
  onLogout,
}: HeaderActionsProps) {
  return (
    <div
      className={`-mr-2 flex items-center gap-0 sm:gap-1 md:gap-2 ${
        shouldApplyScrolledStyle ? "text-stone-900" : "text-white"
      }`}
    >
      <button
        type="button"
        onClick={onSearchClick}
        className="hidden h-11 w-11 cursor-pointer items-center justify-center rounded-md transition-colors hover:text-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:inline-flex"
        aria-label="Arama aç"
      >
        <Search className="h-5 w-5" aria-hidden="true" />
      </button>

      <UserAccountMenu
        mounted={mounted}
        isLoggedIn={isLoggedIn}
        user={user}
        onLogout={onLogout}
      />

      <HeaderIconLink
        href="/favoriler"
        icon={<Heart className="w-5 h-5" aria-hidden="true" />}
        count={favoriteCount}
        countClassName="bg-rose-500"
        mounted={mounted}
        label="Favoriler"
      />

      <HeaderIconLink
        href="/sepet"
        icon={<ShoppingBag className="w-5 h-5" aria-hidden="true" />}
        count={itemCount}
        countClassName="bg-amber-500"
        mounted={mounted}
        label="Sepet"
      />
    </div>
  );
}
