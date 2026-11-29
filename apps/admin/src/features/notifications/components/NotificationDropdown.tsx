import { useState, useEffect, useRef, useCallback, type MouseEvent as ReactMouseEvent } from 'react';
import { Bell, Check, Trash2, Info, CheckCircle, AlertTriangle, XCircle } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { tr } from 'date-fns/locale';
import { socket } from '../../../lib/socket';
import notificationService, { type Notification } from '../api/notificationService';
import { toast } from 'sonner';

interface NotificationItem extends Notification {
    type?: string;
}

interface NotificationPushPayload {
    type?: string;
    data?: {
        title: string;
        message: string;
        type?: string;
    };
}

export const NotificationDropdown = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [notifications, setNotifications] = useState<NotificationItem[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const dropdownRef = useRef<HTMLDivElement>(null);

    const fetchNotifications = useCallback(async () => {
        try {
            const data = await notificationService.getAll();
            setNotifications(Array.isArray(data) ? (data as NotificationItem[]) : []);
            const count = await notificationService.getUnreadCount();
            setUnreadCount(typeof count === 'number' ? count : 0);
        } catch (error) {
            console.error('Bildirimler yüklenemedi:', error);
            setNotifications([]);
        }
    }, []);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- mount'ta API'den ilk bildirim listesini çekme (dış sistem senkronizasyonu)
        fetchNotifications();

        const handleNotificationPush = (payload: NotificationPushPayload) => {
            if (payload.type === 'NOTIFICATION' && payload.data) {
                const newNotif: NotificationItem = {
                    id: Date.now().toString(),
                    title: payload.data.title,
                    message: payload.data.message,
                    isRead: false,
                    createdAt: new Date().toISOString(),
                    type: payload.data.type || 'info',
                };

                setNotifications((prev) => [newNotif, ...prev].slice(0, 50));
                setUnreadCount((prev) => prev + 1);

                toast.info(newNotif.title, {
                    description: newNotif.message,
                });
            }
        };

        socket.on('notification:push', handleNotificationPush);

        return () => {
            socket.off('notification:push', handleNotificationPush);
        };
    }, [fetchNotifications]);

    useEffect(() => {
        if (!isOpen) return;

        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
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

    const handleMarkAsRead = async (id: string) => {
        try {
            await notificationService.markAsRead(id);
            setNotifications((prev) =>
                prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
            );
            setUnreadCount((prev) => Math.max(0, prev - 1));
        } catch {
            toast.error('İşlem başarısız');
        }
    };

    const handleMarkAllAsRead = async () => {
        try {
            await notificationService.markAllAsRead();
            setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
            setUnreadCount(0);
            toast.success('Tüm bildirimler okundu olarak işaretlendi');
        } catch {
            toast.error('İşlem başarısız');
        }
    };

    const handleDelete = async (e: ReactMouseEvent, id: string) => {
        e.stopPropagation();
        try {
            await notificationService.remove(id);
            setNotifications((prev) => prev.filter((n) => n.id !== id));
            if (notifications.find((n) => n.id === id && !n.isRead)) {
                setUnreadCount((prev) => Math.max(0, prev - 1));
            }
        } catch {
            toast.error('Silme işlemi başarısız');
        }
    };

    const getIcon = (type: string) => {
        switch (type) {
            case 'success':
                return <CheckCircle className="w-4 h-4 text-emerald-500" />;
            case 'warning':
                return <AlertTriangle className="w-4 h-4 text-amber-500" />;
            case 'error':
                return <XCircle className="w-4 h-4 text-rose-500" />;
            default:
                return <Info className="w-4 h-4 text-blue-500" />;
        }
    };

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                aria-label="Bildirimler"
                aria-expanded={isOpen}
                className="cursor-pointer relative h-10 w-10 inline-flex items-center justify-center rounded-xl hover:bg-primary-light text-zinc-500 hover:text-zinc-900 border border-transparent hover:border-primary-light motion-safe:transition-all motion-safe:duration-200 active:scale-95"
            >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                    <span className="absolute top-2 right-2 w-2 h-2 bg-primary-dark rounded-full ring-2 ring-surface motion-safe:animate-pulse" />
                )}
            </button>

            {isOpen && (
                <>
                    <div
                        className="hidden sm:block absolute right-4 top-full mt-[1px] w-4 h-4 bg-surface rotate-45 border-l border-t border-zinc-200 z-[101]"
                        aria-hidden="true"
                    />

                    <div className="fixed left-2 right-2 top-14 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 bg-surface rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.16)] border border-zinc-200 overflow-hidden z-[100] transform origin-top-right motion-safe:transition-all motion-safe:duration-200 motion-safe:ease-out">
                        <div className="p-4 border-b border-zinc-200 flex items-center justify-between">
                            <h3 className="font-bold text-primary-dark flex items-center gap-2 text-sm">
                                Bildirimler
                                {unreadCount > 0 && (
                                    <span className="text-xs font-medium text-zinc-500">{unreadCount} yeni</span>
                                )}
                            </h3>
                            <button
                                type="button"
                                onClick={handleMarkAllAsRead}
                                className="cursor-pointer text-xs text-primary-dark hover:underline flex items-center gap-1 font-bold transition-colors"
                            >
                                <Check className="w-3.5 h-3.5" />
                                Hepsini Oku
                            </button>
                        </div>

                        <div className="max-h-[60dvh] overflow-y-auto overscroll-contain sidebar-scroll">
                            {notifications.length === 0 ? (
                                <div className="p-10 text-center">
                                    <Bell className="w-10 h-10 text-zinc-300 mx-auto mb-3" />
                                    <p className="text-zinc-500 text-sm font-medium">Henüz bildirim yok</p>
                                </div>
                            ) : (
                                <div className="divide-y divide-zinc-100">
                                    {notifications.map((notif) => (
                                        <div
                                            key={notif.id}
                                            onClick={() => !notif.isRead && handleMarkAsRead(notif.id)}
                                            className={`p-4 flex gap-3 hover:bg-surface-secondary transition-colors cursor-pointer relative group ${!notif.isRead ? 'bg-primary-light/40' : ''}`}
                                        >
                                            <div className="mt-1 shrink-0">
                                                {getIcon(notif.type || 'info')}
                                            </div>
                                            <div className="flex-1 min-w-0 pr-6">
                                                <div className="flex items-center justify-between gap-2 mb-1">
                                                    <p
                                                        className={`text-[13px] font-bold truncate ${notif.isRead ? 'text-zinc-500' : 'text-primary'}`}
                                                    >
                                                        {notif.title}
                                                    </p>
                                                    <span className="text-[10px] font-bold text-zinc-400 flex items-center gap-1 shrink-0 uppercase tracking-tight">
                                                        {notif.createdAt
                                                            ? formatDistanceToNow(new Date(notif.createdAt), {
                                                                  addSuffix: true,
                                                                  locale: tr,
                                                              })
                                                            : 'az önce'}
                                                    </span>
                                                </div>
                                                <p className="text-[12px] font-medium text-zinc-500 line-clamp-2 leading-relaxed">
                                                    {notif.message}
                                                </p>
                                            </div>

                                            <button
                                                type="button"
                                                onClick={(e) => handleDelete(e, notif.id)}
                                                aria-label="Bildirimi sil"
                                                className="absolute right-2 bottom-2 p-1.5 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 motion-safe:transition-all"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="p-3 border-t border-zinc-200 text-center bg-surface">
                            <button
                                type="button"
                                onClick={() => {
                                    setIsOpen(false);
                                    toast.info('Bildirimler sayfası hazırlanıyor.');
                                }}
                                className="cursor-pointer text-[12px] text-zinc-700 hover:text-primary font-bold transition-colors"
                            >
                                Tüm Bildirimleri Gör
                            </button>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};
