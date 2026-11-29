import { Suspense } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { LogOut, Store } from 'lucide-react';
import { PageLoader } from '@/components/shared/PageLoader';
import { ThemeToggle } from '@/components/shared/ThemeToggle';

export const PosLayout = () => {
  const { logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="flex flex-col h-dvh bg-background">
      {/* Compact POS Header */}
      <header className="h-14 bg-surface border-b border-zinc-200 flex items-center justify-between px-3 sm:px-6 shrink-0 shadow-sm">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary-dark flex items-center justify-center text-white text-[14px] font-black shadow-sm">
            P
          </div>
          <span className="text-zinc-900 text-[15px] font-black tracking-tight">POS EKRANI</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/')}
            aria-label="Yönetim Paneli"
            title="Yönetim Paneli"
            className="h-11 w-11 min-h-11 min-w-11 sm:w-auto sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-xl text-zinc-600 text-[13px] font-bold hover:text-zinc-900 hover:bg-zinc-100 border border-transparent motion-safe:transition-all"
          >
            <Store className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Yönetim Paneli</span>
          </button>

          <ThemeToggle className="h-11 w-11 min-h-11 min-w-11" />

          <div className="h-5 w-px bg-zinc-200 mx-0.5 sm:mx-1" />

          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/auth/login');
            }}
            aria-label="Çıkış yap"
            title="Çıkış yap"
            className="h-11 w-11 min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-zinc-500 hover:text-red-600 hover:bg-red-50 motion-safe:transition-all"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* POS Content */}
      <main className="flex-1 overflow-hidden">
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
};
