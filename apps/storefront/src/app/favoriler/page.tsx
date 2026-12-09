import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import FavoritesContent from "@/components/profile/FavoritesContent";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";

export const metadata = buildPageMetadata({
  title: "Favorilerim",
  path: "/favoriler",
  noindex: true,
});

export default function FavoritesPage() {
    return (
        <div className="min-h-screen bg-stone-50 font-sans text-stone-900 flex flex-col">
            <Header />
            <main
                id="main-content"
                tabIndex={-1}
                className="container mx-auto px-4 py-24 md:py-32 flex-grow outline-none"
            >
                <FavoritesContent />
            </main>
            <Footer />
        </div>
    );
}
