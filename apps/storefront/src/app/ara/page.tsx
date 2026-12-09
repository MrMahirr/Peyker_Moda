import { Suspense } from "react";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import SearchPageContent from "./SearchPageContent";

export const metadata = buildPageMetadata({
  title: "Arama",
  path: "/ara",
  noindex: true,
});

export default function SearchPage() {
    return (
        <Suspense fallback={null}>
            <SearchPageContent />
        </Suspense>
    );
}
