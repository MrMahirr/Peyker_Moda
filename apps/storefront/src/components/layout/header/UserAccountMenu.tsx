import Link from "next/link";
import { LogOut, User } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StoreCustomer } from "@/lib/api";

interface UserAccountMenuProps {
  mounted: boolean;
  isLoggedIn: boolean;
  user: StoreCustomer | null;
  onLogout: () => void;
}

export function UserAccountMenu({
  mounted,
  isLoggedIn,
  user,
  onLogout,
}: UserAccountMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex items-center gap-2 transition-colors hover:text-amber-500 focus:outline-none">
        <User className="h-5 w-5" />
        <span className="hidden text-sm font-medium lg:inline">
          {mounted
            ? isLoggedIn
              ? user?.firstName || "Hesabım"
              : "Giriş"
            : "Giriş"}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-56 border-stone-200 bg-white/95 backdrop-blur-md"
      >
        {mounted && isLoggedIn ? (
          <LoggedInMenu user={user} onLogout={onLogout} />
        ) : (
          <GuestMenu />
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function LoggedInMenu({
  user,
  onLogout,
}: {
  user: StoreCustomer | null;
  onLogout: () => void;
}) {
  return (
    <>
      <DropdownMenuLabel>
        Merhaba, {user?.firstName || "Kullanıcı"}
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem asChild>
        <Link href="/profil" className="w-full cursor-pointer font-semibold">
          Profilim
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <Link
          href="/profil?tab=orders"
          className="w-full cursor-pointer font-semibold"
        >
          Siparişlerim
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <Link href="/favoriler" className="w-full cursor-pointer font-semibold">
          Favorilerim
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <Link
          href="/profil?tab=security"
          className="w-full cursor-pointer font-semibold"
        >
          Güvenlik
        </Link>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        onClick={onLogout}
        className="cursor-pointer text-rose-600 focus:text-rose-600"
      >
        <LogOut className="mr-2 h-4 w-4" />
        Çıkış Yap
      </DropdownMenuItem>
    </>
  );
}

function GuestMenu() {
  return (
    <>
      <DropdownMenuLabel>Hesap</DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem asChild>
        <Link href="/giris" className="w-full cursor-pointer font-semibold">
          Giriş Yap
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <Link href="/kayit" className="w-full cursor-pointer">
          Kayıt Ol
        </Link>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem asChild>
        <Link
          href="/siparis-takip"
          className="w-full cursor-pointer text-stone-500"
        >
          Sipariş Takip
        </Link>
      </DropdownMenuItem>
    </>
  );
}
