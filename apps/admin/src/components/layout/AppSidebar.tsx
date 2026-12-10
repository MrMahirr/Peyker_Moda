import { useEffect, useId, useMemo, type ElementType } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Shirt,
  ShoppingCart,
  Megaphone,
  RefreshCcw,
  Banknote,
  Settings,
  Package,
  UserCheck,
  BarChart3,
  Truck,
  Building,
  FileText,
  X,
} from 'lucide-react';
import { navigation, type NavItem } from '../../router/navigation';
import { useAuth } from '@/context/AuthContext';
import { cn } from '../../lib/utils';
import { SidebarItem } from './SidebarItem';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { isTopModal, pushModal, removeModal } from '../ui/modalStack';

const IconMap: Record<string, ElementType> = {
  dashboard: LayoutDashboard,
  users: Users,
  shirt: Shirt,
  'shopping-cart': ShoppingCart,
  megaphone: Megaphone,
  'refresh-ccw': RefreshCcw,
  banknote: Banknote,
  settings: Settings,
  package: Package,
  'user-check': UserCheck,
  'bar-chart-2': BarChart3,
  truck: Truck,
  building: Building,
  'file-text': FileText,
};

interface AppSidebarProps {
  isCollapsed: boolean;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

interface SidebarContentProps {
  isExpanded: boolean;
  showCloseButton?: boolean;
  onCloseMobile?: () => void;
}

const SidebarContent = ({ isExpanded, showCloseButton, onCloseMobile }: SidebarContentProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const userRole = user?.role?.toLowerCase() || '';

  const visibleNavigation = useMemo<NavItem[]>(() => {
    const canView = (allowedRoles?: string[]) =>
      !allowedRoles || (Boolean(userRole) && allowedRoles.includes(userRole));

    return navigation
      .filter((item) => canView(item.allowedRoles))
      .map((item) => {
        if (!item.children) return item;
        const visibleChildren = item.children.filter((child) =>
          canView(child.allowedRoles),
        );
        return { ...item, children: visibleChildren };
      })
      .filter((item) => !item.children || item.children.length > 0);
  }, [userRole]);

  return (
    <>
      <div className="h-14 sm:h-16 flex items-center justify-between px-5 border-b border-zinc-200 shrink-0">
        {isExpanded ? (
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary-dark flex items-center justify-center text-white text-sm font-black shadow-sm">
              P
            </div>
            <span className="text-[17px] font-black tracking-tight text-zinc-900">PEYKER</span>
          </div>
        ) : (
          <div className="w-8 h-8 rounded-lg bg-primary-dark flex items-center justify-center text-white text-sm font-black shadow-sm mx-auto">
            P
          </div>
        )}

        {showCloseButton && onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Menüyü kapat"
            className="size-11 sm:size-10 -mr-2 inline-flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto overscroll-contain sidebar-scroll py-6 px-4">
        <ul className="space-y-1.5">
          {visibleNavigation.map((item) => {
            const Icon = IconMap[item.icon] || LayoutDashboard;
            const isActiveParent = item.children?.some((child) =>
              location.pathname.startsWith(child.path),
            );

            return (
              <SidebarItem
                key={item.path}
                item={item}
                isSidebarOpen={isExpanded}
                Icon={Icon}
                isActiveParent={isActiveParent}
                location={location}
              />
            );
          })}
        </ul>
      </nav>

      <div className="p-4 mt-auto shrink-0">
        <button
          type="button"
          onClick={() => {
            onCloseMobile?.();
            navigate('/pos');
          }}
          aria-label={!isExpanded ? 'POS Ekranı' : undefined}
          title={!isExpanded ? 'POS Ekranı' : undefined}
          className={cn(
            'flex items-center gap-3 w-full px-3 py-3.5 rounded-xl bg-zinc-900 text-white text-[14px] font-bold shadow-lg shadow-zinc-900/20 hover:bg-zinc-800 motion-safe:hover:scale-[1.02] motion-safe:active:scale-[0.98] motion-safe:transition-all border border-zinc-800',
            !isExpanded && 'justify-center px-0',
          )}
        >
          <ShoppingCart className="h-5 w-5 shrink-0 text-white" />
          {isExpanded && <span className="tracking-wide">POS Ekranı</span>}
        </button>
      </div>
    </>
  );
};

export const AppSidebar = ({ isCollapsed, isMobileOpen, onCloseMobile }: AppSidebarProps) => {
  const modalId = useId();

  useBodyScrollLock(isMobileOpen);

  useEffect(() => {
    if (!isMobileOpen) return;
    pushModal(modalId);
    return () => {
      removeModal(modalId);
    };
  }, [isMobileOpen, modalId]);

  useEffect(() => {
    if (!isMobileOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isTopModal(modalId)) {
        onCloseMobile();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobileOpen, onCloseMobile, modalId]);

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        aria-label="Ana menü"
        className={cn(
          'hidden lg:flex bg-sidebar text-primary-dark flex-col shrink-0 transition-sidebar overflow-hidden border-r border-sidebar-hover',
          !isCollapsed ? 'w-[260px]' : 'w-[72px]',
        )}
      >
        <SidebarContent isExpanded={!isCollapsed} />
      </aside>

      {/* Mobile Drawer Backdrop */}
      <div
        onClick={onCloseMobile}
        aria-hidden="true"
        className={cn(
          'fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden motion-safe:transition-opacity motion-safe:duration-300',
          isMobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none',
        )}
      />

      {/* Mobile Off-Canvas Drawer */}
      <aside
        role="dialog"
        aria-modal={isMobileOpen ? 'true' : undefined}
        aria-label="Ana menü"
        aria-hidden={!isMobileOpen}
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-[280px] max-w-[85vw] bg-sidebar text-primary-dark flex flex-col border-r border-sidebar-hover shadow-2xl lg:hidden',
          'motion-safe:transition-[transform,visibility] motion-safe:duration-300 motion-safe:ease-out',
          isMobileOpen
            ? 'translate-x-0 visible pointer-events-auto'
            : '-translate-x-full invisible pointer-events-none',
        )}
      >
        <SidebarContent
          isExpanded
          showCloseButton
          onCloseMobile={onCloseMobile}
        />
      </aside>
    </>
  );
};
