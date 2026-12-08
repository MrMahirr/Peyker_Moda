"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { storeApi } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import {
  getCategoryHref,
  getCollectionHref,
} from "@/lib/site/categoryRoutes";
import { CollectionLink } from "../types";
import { useSaleProducts } from "@/hooks/useSaleProducts";

export function useHeaderState() {
  const router = useRouter();
  const pathname = usePathname();
  const { status, customer, logout: authLogout } = useAuth();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [collections, setCollections] = useState<CollectionLink[]>([]);
  const { hasSaleProducts } = useSaleProducts();

  const closeSearch = useCallback(() => setIsSearchOpen(false), []);
  const openSearch = useCallback(() => setIsSearchOpen(true), []);

  const logout = useCallback(async () => {
    await authLogout();
    router.push("/");
  }, [authLogout, router]);

  useEffect(() => {
    const initialSyncId = window.setTimeout(() => {
      setMounted(true);
      setIsScrolled(window.scrollY > 20);
    }, 0);

    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll);

    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "k") {
        event.preventDefault();
        openSearch();
      }
      if (event.key === "Escape") closeSearch();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.clearTimeout(initialSyncId);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [closeSearch, openSearch]);

  useEffect(() => {
    let active = true;

    const fetchCollections = async () => {
      try {
        const apiCollections = await storeApi.getCollections();
        if (!active) return;

        if (apiCollections && apiCollections.length > 0) {
          setCollections(
            apiCollections.map((collection) => ({
              slug: collection.slug,
              title: collection.name,
              href: getCollectionHref(collection.slug),
            })),
          );
          return;
        }

        const categories = await storeApi.getCategories();
        if (!active) return;

        setCollections(
          categories.map((category) => ({
            slug: category.slug,
            title: category.name,
            href: getCategoryHref(category.slug),
          })),
        );
      } catch (error) {
        console.error("Header collections fetch failed", error);
      }
    };

    void fetchCollections();

    return () => {
      active = false;
    };
  }, []);

  const isHomePage = pathname === "/";
  const shouldApplyScrolledStyle = isScrolled || !isHomePage;
  const isLoggedIn = status === "authenticated";

  return {
    mounted,
    authStatus: status,
    isLoggedIn,
    user: customer,
    isSearchOpen,
    openSearch,
    closeSearch,
    logout,
    collections,
    shouldApplyScrolledStyle,
    hasSaleProducts,
  };
}
