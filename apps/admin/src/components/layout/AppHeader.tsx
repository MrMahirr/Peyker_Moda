import { Menu, ChevronRight, Search } from 'lucide-react';
import { GlobalSearch } from '../shared/GlobalSearch';
import { ThemeToggle } from '../shared/ThemeToggle';
import { NotificationDropdown } from '../../features/notifications/components/NotificationDropdown';
import { UserMenu } from './UserMenu';

interface AppHeaderProps {
  pageTitle: string;
  onToggleSidebar: () => void;
  onOpenMobileSearch: () => void;
}

export const AppHeader = ({
  pageTitle,
  onToggleSidebar,
  onOpenMobileSearch,
}: AppHeaderProps) => {
  return (
    <header className="h-14 sm:h-16 bg-surface border-b border-zinc-200 flex items-center justify-between px-3 sm:px-6 shrink-0 z-10 shadow-sm">
      <div className="flex items-center gap-2 sm:gap-4 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Menüyü aç/kapat"
          className="size-11 sm:size-10 -ml-1 inline-flex items-center justify-center rounded-lg hover:bg-zinc-100 text-zinc-500 hover:text-zinc-900 transition-colors shrink-0"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Breadcrumb */}
        <div className="hidden sm:flex items-center gap-2 text-[13px] font-bold min-w-0">
          <span className="text-zinc-500 uppercase tracking-widest shrink-0">
            Yönetim Paneli
          </span>
          <ChevronRight className="h-4 w-4 text-zinc-300 shrink-0" strokeWidth={3} />
          <span className="text-zinc-900 truncate">{pageTitle}</span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {/* Mobile Search Button */}
        <button
          type="button"
          onClick={onOpenMobileSearch}
          aria-label="Ara"
          className="md:hidden size-11 sm:size-10 inline-flex items-center justify-center rounded-xl hover:bg-zinc-100 text-zinc-500 hover:text-zinc-900 transition-colors"
        >
          <Search className="h-5 w-5" />
        </button>

        {/* Desktop Search */}
        <GlobalSearch />

        {/* Theme Toggle */}
        <ThemeToggle />

        {/* Notifications */}
        <NotificationDropdown />

        {/* Divider */}
        <div className="hidden sm:block h-8 w-px bg-zinc-200 mx-1" />

        {/* User Menu */}
        <UserMenu />
      </div>
    </header>
  );
};
