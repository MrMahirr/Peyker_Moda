import { Suspense, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { navigation } from '../../router/navigation';
import { getPageTitle } from '../../router/getPageTitle';
import { PageLoader } from '../shared/PageLoader';
import { MobileSearchOverlay } from '../shared/MobileSearchOverlay';
import { AppSidebar } from './AppSidebar';
import { AppHeader } from './AppHeader';
import { useSidebarState } from './useSidebarState';

export const AdminLayout = () => {
  const location = useLocation();
  const { isCollapsed, isMobileOpen, toggle, closeMobile } = useSidebarState();
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);

  // Route değişince mobil drawer'ı render sırasında kapat (react-hooks/set-state-in-effect uyumlu)
  const [prevPathname, setPrevPathname] = useState(location.pathname);
  if (location.pathname !== prevPathname) {
    setPrevPathname(location.pathname);
    if (isMobileOpen) {
      closeMobile();
    }
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <AppSidebar
        isCollapsed={isCollapsed}
        isMobileOpen={isMobileOpen}
        onCloseMobile={closeMobile}
      />

      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <AppHeader
          pageTitle={getPageTitle(location.pathname, navigation)}
          onToggleSidebar={toggle}
          onOpenMobileSearch={() => setIsMobileSearchOpen(true)}
        />

        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-background p-4 sm:p-6 lg:p-8">
          <div className="max-w-[1400px] mx-auto w-full min-w-0">
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>

      <MobileSearchOverlay
        isOpen={isMobileSearchOpen}
        onClose={() => setIsMobileSearchOpen(false)}
      />
    </div>
  );
};
