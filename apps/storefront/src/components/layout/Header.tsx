"use client";

import { motion } from "framer-motion";
import { EmailVerificationBanner } from "@/components/auth";
import SearchModal from "@/components/shared/SearchModal";
import { useCart } from "@/lib/CartContext";
import { useFavorites } from "@/lib/FavoritesContext";
import { DesktopNavigation } from "./header/DesktopNavigation";
import { HeaderActions } from "./header/HeaderActions";
import { HeaderLogo } from "./header/HeaderLogo";
import { MobileNavigation } from "./header/MobileNavigation";
import { useHeaderState } from "./header/hooks/useHeaderState";

export default function Header() {
  const { itemCount, hydrated } = useCart();
  const { favorites } = useFavorites();
  const {
    mounted,
    isLoggedIn,
    user,
    isSearchOpen,
    openSearch,
    closeSearch,
    logout,
    collections,
    shouldApplyScrolledStyle,
    hasSaleProducts,
  } = useHeaderState();

  return (
    <>
      <motion.header
        className={`fixed top-0 z-50 w-full border-b transition-all duration-500 ${
          shouldApplyScrolledStyle
            ? "border-stone-200 bg-white/70 shadow-sm backdrop-blur-md"
            : "border-transparent bg-transparent"
        }`}
        initial={{ y: -100 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
      >
        <div
          className={`container mx-auto flex items-center justify-between px-4 transition-all duration-500 md:px-8 ${
            shouldApplyScrolledStyle ? "py-3" : "py-5"
          }`}
        >
          <MobileNavigation
            collections={collections}
            shouldApplyScrolledStyle={shouldApplyScrolledStyle}
            hasSaleProducts={hasSaleProducts}
            onSearchClick={openSearch}
          />

          <HeaderLogo shouldApplyScrolledStyle={shouldApplyScrolledStyle} />

          <DesktopNavigation
            collections={collections}
            shouldApplyScrolledStyle={shouldApplyScrolledStyle}
            hasSaleProducts={hasSaleProducts}
          />

          <HeaderActions
            shouldApplyScrolledStyle={shouldApplyScrolledStyle}
            mounted={mounted && hydrated}
            itemCount={itemCount}
            favoriteCount={favorites.length}
            isLoggedIn={isLoggedIn}
            user={user}
            onSearchClick={openSearch}
            onLogout={() => void logout()}
          />
        </div>

        <EmailVerificationBanner variant="header" />
      </motion.header>

      <SearchModal isOpen={isSearchOpen} onClose={closeSearch} />
    </>
  );
}
