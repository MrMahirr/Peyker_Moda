import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, UserCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export const UserMenu = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleLogout = () => {
    setIsOpen(false);
    logout();
    navigate('/auth/login');
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Kullanıcı menüsü"
        aria-expanded={isOpen}
        aria-haspopup="menu"
        className="flex items-center gap-3 pl-1 hover:bg-zinc-100 p-1 sm:p-1.5 rounded-xl transition-colors text-left"
      >
        <div className="text-right hidden lg:block">
          <p className="text-[13px] font-bold text-zinc-900 leading-none">
            {user?.firstName} {user?.lastName}
          </p>
          <p className="text-[11px] font-bold text-zinc-500 uppercase tracking-widest mt-1">
            {user?.role === 'admin' ? 'Sistem Yöneticisi' : user?.role || 'Kullanıcı'}
          </p>
        </div>
        <div className="h-10 w-10 rounded-xl bg-zinc-800 flex items-center justify-center text-white text-sm font-black shadow-sm uppercase overflow-hidden">
          {user?.avatar ? (
            <img
              src={user.avatar}
              alt={`${user.firstName} ${user.lastName}`}
              className="h-full w-full object-cover"
            />
          ) : (
            user?.firstName?.charAt(0) || 'U'
          )}
        </div>
      </button>

      {isOpen && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-zinc-200 py-2 z-50 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-2"
        >
          <div className="px-4 py-3 border-b border-zinc-100 mb-1 lg:hidden">
            <p className="text-sm font-bold text-zinc-900">
              {user?.firstName} {user?.lastName}
            </p>
            <p className="text-xs text-zinc-500 uppercase mt-0.5">
              {user?.role === 'admin' ? 'Sistem Yöneticisi' : user?.role || 'Kullanıcı'}
            </p>
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setIsOpen(false);
              navigate('/settings/profile');
            }}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 transition-colors"
          >
            <UserCheck className="h-4 w-4" />
            Profilim
          </button>
          <div className="h-px bg-zinc-100 my-1" />
          <button
            type="button"
            role="menuitem"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors"
          >
            <LogOut className="h-4 w-4" />
            Çıkış Yap
          </button>
        </div>
      )}
    </div>
  );
};
