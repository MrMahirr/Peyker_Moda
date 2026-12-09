import Link from "next/link";
import { getCategoryHref } from "@/lib/site/categoryRoutes";

export interface ProductBreadcrumbProps {
  category?: {
    name: string;
    slug: string;
  };
  productName: string;
}

export function ProductBreadcrumb({
  category,
  productName,
}: ProductBreadcrumbProps) {
  return (
    <nav
      aria-label="Breadcrumb"
      className="mb-8 text-sm text-stone-500"
    >
      <ol className="flex flex-wrap items-center gap-2">
        <li className="inline-flex items-center">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center transition-colors hover:text-stone-900"
          >
            Ana Sayfa
          </Link>
        </li>
        {category?.slug && category?.name && (
          <>
            <li aria-hidden="true" className="text-stone-400">
              ›
            </li>
            <li className="inline-flex items-center">
              <Link
                href={getCategoryHref(category.slug)}
                className="inline-flex min-h-11 items-center transition-colors hover:text-stone-900"
              >
                {category.name}
              </Link>
            </li>
          </>
        )}
        <li aria-hidden="true" className="text-stone-400">
          ›
        </li>
        <li
          aria-current="page"
          className="inline-flex min-h-11 items-center font-medium text-stone-900"
        >
          {productName}
        </li>
      </ol>
    </nav>
  );
}
