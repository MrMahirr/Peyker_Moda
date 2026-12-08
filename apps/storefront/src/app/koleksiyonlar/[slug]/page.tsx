"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

import { CollectionLookbookView } from "@/components/catalog/sections/CollectionLookbookView";
import Footer from "@/components/layout/Footer";
import Header from "@/components/layout/Header";
import { isApiError, storeApi, type CollectionData } from "@/lib/api";

interface CollectionState {
  resolvedKey: string;
  collection: CollectionData | null;
  error: string | null;
}

export default function DynamicCollectionPage() {
  const params = useParams();
  const slug = typeof params.slug === "string" ? params.slug : "";
  const [retryNonce, setRetryNonce] = useState(0);
  const [state, setState] = useState<CollectionState>({
    resolvedKey: "",
    collection: null,
    error: null,
  });

  const requestKey = `${slug}::${retryNonce}`;

  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    let cancelled = false;

    const loadCollection = async () => {
      try {
        const data = await storeApi.getCollectionBySlug(slug, {
          signal: controller.signal,
        });
        if (cancelled) return;
        setState({ resolvedKey: requestKey, collection: data, error: null });
      } catch (caughtError) {
        if (cancelled || controller.signal.aborted) return;
        console.error("Failed to fetch collection metadata:", caughtError);
        const message =
          isApiError(caughtError) && caughtError.message
            ? caughtError.message
            : "Koleksiyon bilgileri yüklenirken bir hata oluştu.";
        setState({ resolvedKey: requestKey, collection: null, error: message });
      }
    };

    void loadCollection();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [requestKey, slug]);

  const loading = Boolean(slug) && state.resolvedKey !== requestKey;

  return (
    <div className="min-h-screen bg-[#F8F5F2] font-sans text-stone-900 selection:bg-stone-300">
      <Header />
      <main id="main-content" tabIndex={-1} className="outline-none">
        <CollectionLookbookView
          collection={state.collection}
          loading={loading}
          error={state.error}
          onRetry={() => setRetryNonce((prev) => prev + 1)}
        />
      </main>
      <Footer />
    </div>
  );
}
