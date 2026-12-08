"use client";

import { useEffect, useState } from "react";

import { storeApi } from "@/lib/api";

import type { CatalogPageHeaderData } from "../types";

export interface UseCatalogHeaderOptions {
  pageHeaderSlug?: string;
  categoryQuery?: string;
}

export function useCatalogHeader({
  pageHeaderSlug,
  categoryQuery,
}: UseCatalogHeaderOptions) {
  const [headerState, setHeaderState] = useState<{
    slug: string;
    data: CatalogPageHeaderData | null;
  }>({ slug: pageHeaderSlug ?? "", data: null });

  const [categoryState, setCategoryState] = useState<{
    slug: string;
    title: string | null;
  }>({ slug: categoryQuery ?? "", title: null });

  useEffect(() => {
    if (!pageHeaderSlug) {
      return;
    }

    let active = true;
    const loadHeader = async () => {
      try {
        const data = await storeApi.getPageHeader(pageHeaderSlug);
        if (active) {
          setHeaderState({
            slug: pageHeaderSlug,
            data: data && data.isActive ? data : null,
          });
        }
      } catch (err) {
        console.error("Failed to fetch header:", err);
      }
    };

    void loadHeader();
    return () => {
      active = false;
    };
  }, [pageHeaderSlug]);

  useEffect(() => {
    if (!categoryQuery) {
      return;
    }

    let active = true;
    const loadCategory = async () => {
      try {
        const category = await storeApi.getCategoryBySlug(categoryQuery);
        if (active) {
          setCategoryState({
            slug: categoryQuery,
            title: category?.name || null,
          });
        }
      } catch {
        if (active) {
          setCategoryState({ slug: categoryQuery, title: null });
        }
      }
    };

    void loadCategory();
    return () => {
      active = false;
    };
  }, [categoryQuery]);

  const headerData =
    pageHeaderSlug && headerState.slug === pageHeaderSlug
      ? headerState.data
      : null;

  const categoryTitle =
    categoryQuery && categoryState.slug === categoryQuery
      ? categoryState.title
      : null;

  return { headerData, categoryTitle };
}
