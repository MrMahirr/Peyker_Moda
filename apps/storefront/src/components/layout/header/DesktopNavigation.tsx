import Link from "next/link";
import { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CollectionLink } from "./types";

interface DesktopNavigationProps {
  collections: CollectionLink[];
  shouldApplyScrolledStyle: boolean;
  hasSaleProducts?: boolean;
}

export function DesktopNavigation({
  collections,
  shouldApplyScrolledStyle,
  hasSaleProducts = false,
}: DesktopNavigationProps) {
  return (
    <nav
      aria-label="Ana menü"
      className={`hidden md:flex items-center gap-8 text-sm font-medium tracking-wide ${
        shouldApplyScrolledStyle ? "text-stone-700" : "text-white"
      }`}
    >
      <NavLink href="/">Ana Sayfa</NavLink>
      <CollectionsMenu collections={collections} />
      <NavLink href="/giyim">Giyim</NavLink>
      <NavLink href="/aksesuar">Aksesuar</NavLink>
      
      {hasSaleProducts && (
        <Link
          href="/indirim"
          className="hover:text-amber-500 transition-colors relative group font-semibold text-rose-500 hover:text-rose-600"
        >
          İndirim
        </Link>
      )}
    </nav>
  );
}

function NavLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="hover:text-amber-500 transition-colors relative group"
    >
      {children}
    </Link>
  );
}

function CollectionsMenu({ collections }: { collections: CollectionLink[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex items-center gap-1 rounded-sm transition-colors hover:text-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
        Koleksiyonlar <ChevronDown className="w-4 h-4 opacity-70" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56 bg-white/95 backdrop-blur-md border-stone-100">
        <DropdownMenuItem asChild>
          <Link
            href="/koleksiyonlar/cok-satanlar"
            className="cursor-pointer w-full font-semibold text-amber-600"
          >
            Çok Satanlar
          </Link>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        {collections.map((collection) => (
          <DropdownMenuItem key={collection.slug} asChild>
            <Link href={collection.href} className="cursor-pointer w-full">
              {collection.title}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
