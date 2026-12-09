import FavoritesContent from "@/components/profile/FavoritesContent";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";

export const metadata = buildPageMetadata({
  title: "Favorilerim",
  path: "/favoriler",
  noindex: true,
});

export default function FavoritesPage() {
    return (
        <div className="flex flex-1 flex-col bg-stone-50 font-sans text-stone-900">
            <main
                id="main-content"
                tabIndex={-1}
                className="container mx-auto px-4 py-24 md:py-32 flex-grow outline-none"
            >
                <FavoritesContent />
            </main>
        </div>
    );
}
