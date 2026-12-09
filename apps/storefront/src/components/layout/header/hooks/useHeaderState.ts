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
  const [searchOpenedAt, setSearchOpenedAt] = useState<string | null>(null);
  const [collections, setCollections] = useState<CollectionLink[]>([]);
  const { hasSaleProducts } = useSaleProducts();

  // Route değişince açık arama modalını kapat. Render sırasında koşullu state
  // güncellemesi (React'in "önceki prop'a göre state ayarlama" deseni); effect gerekmez.
  // Radix kontrollü modda open prop'u dışarıdan değişince onOpenChange çağrılmadığı
  // için eski değeri burada temizliyoruz; aksi halde aynı sayfaya dönünce modal yeniden açılır.
  if (searchOpenedAt !== null && searchOpenedAt !== pathname) {
    setSearchOpenedAt(null);
  }
  const isSearchOpen = searchOpenedAt === pathname;

  const closeSearch = useCallback(() => setSearchOpenedAt(null), []);
  const openSearch = useCallback(() => setSearchOpenedAt(pathname), [pathname]);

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

    return () => {
      window.clearTimeout(initialSyncId);
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "k") {
        event.preventDefault();
        openSearch();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [openSearch]);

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
