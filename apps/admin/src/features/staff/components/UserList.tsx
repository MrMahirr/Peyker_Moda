import { useState, useEffect, useCallback } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { DataGrid } from '@/components/shared/DataGrid';
import { Button } from '@/components/ui/Button';
import { Plus, Edit, Trash, Loader2, AlertCircle, RefreshCw, Calendar, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { showDeleteConfirm } from '@/utils/swal';
import { staffService, type User } from '../services/staff.service';
import { Badge } from '@/components/ui/Badge';
import { UserModal } from './UserModal';

export const UserList = () => {
    const [users, setUsers] = useState<User[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedUser, setSelectedUser] = useState<User | null>(null);

    const fetchUsers = useCallback(async () => {
        try {
            const data = await staffService.getAll();
            setUsers(data || []);
            setError(false);
        } catch (err) {
            console.error('Failed to fetch users:', err);
            setError(true);
            toast.error('Kullanıcılar yüklenemedi', { className: 'font-medium' });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchUsers();
    }, [fetchUsers]);

    const handleDelete = async (id: string) => {
        const result = await showDeleteConfirm('Personeli Sil?', 'Bu hesaba ait erişim kapatılacak.');
        if (result.isConfirmed) {
            try {
                await staffService.delete(id);
                setUsers((prev) => prev.filter((u) => u.id !== id));
                toast.success('Kullanıcı silindi', { className: 'font-medium' });
            } catch {
                toast.error('Silme işlemi başarısız', { className: 'font-medium' });
            }
        }
    };

    const handleToggleStatus = async (id: string, currentStatus: boolean) => {
        try {
            await staffService.toggleStatus(id, !currentStatus);
            setUsers((prev) =>
                prev.map((u) => (u.id === id ? { ...u, isActive: !currentStatus } : u)),
            );
            toast.success(
                !currentStatus ? 'Kullanıcı aktifleştirildi' : 'Kullanıcı pasifleştirildi',
                { className: 'font-medium py-3 px-4 shadow-xl' },
            );
        } catch {
            toast.error('Durum değiştirilemedi', { className: 'font-medium' });
        }
    };

    const handleEdit = (user: User) => {
        setSelectedUser(user);
        setIsModalOpen(true);
    };

    const columns: ColumnDef<User>[] = [
        {
            accessorKey: 'firstName',
            header: 'Personel',
            cell: ({ row }) => (
                <div className="flex flex-col py-0.5 min-w-0">
                    <span className="font-semibold text-sm text-zinc-900 truncate">
                        {row.original.firstName} {row.original.lastName}
                    </span>
                    <span className="text-xs font-medium text-zinc-500 mt-0.5 truncate">
                        {row.original.email}
                    </span>
                </div>
            ),
        },
        {
            accessorKey: 'role',
            header: 'Rol & Yetki',
            meta: { hideBelow: 'md' },
            cell: ({ row }) => {
                const role = row.original.role;
                const isAdmin = role.toLowerCase() === 'admin';
                return (
                    <Badge variant={isAdmin ? 'info' : 'neutral'} dot>
                        {staffService.getRoleLabel(role)}
                    </Badge>
                );
            },
        },
        {
            accessorKey: 'isActive',
            header: 'Durum',
            cell: ({ row }) => {
                const isActive = row.original.isActive;
                return (
                    <button
                        type="button"
                        onClick={() => handleToggleStatus(row.original.id, isActive)}
                        aria-label={isActive ? 'Kullanıcıyı pasifleştir' : 'Kullanıcıyı aktifleştir'}
                        className="min-h-11 inline-flex items-center gap-1.5 cursor-pointer hover:opacity-80 active:scale-95 motion-safe:transition-all focus-visible:outline-2 focus-visible:outline-zinc-900/40 rounded-lg px-1"
                    >
                        {isActive ? (
                            <Badge variant="success" dot>Aktif Çalışan</Badge>
                        ) : (
                            <Badge variant="error" dot>Pasif</Badge>
                        )}
                    </button>
                );
            },
        },
        {
            accessorKey: 'createdAt',
            header: 'Kayıt Tarihi',
            meta: { hideBelow: 'lg' },
            cell: ({ row }) => (
                <span className="text-[13px] font-medium text-zinc-500 whitespace-nowrap">
                    {new Date(row.original.createdAt).toLocaleDateString('tr-TR')}
                </span>
            ),
        },
        {
            id: 'actions',
            header: () => <span className="sr-only">İşlemler</span>,
            cell: ({ row }) => (
                <div className="flex justify-end gap-1 sm:opacity-70 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 motion-safe:transition-opacity">
                    <button
                        type="button"
                        aria-label={`${row.original.firstName} ${row.original.lastName} kullanıcısını düzenle`}
                        title="Düzenle"
                        onClick={() => handleEdit(row.original)}
                        className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg text-zinc-500 hover:text-amber-600 hover:bg-amber-50 motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900/40"
                    >
                        <Edit className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        aria-label={`${row.original.firstName} ${row.original.lastName} kullanıcısını sil`}
                        title="Sil"
                        onClick={() => handleDelete(row.original.id)}
                        className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg text-zinc-500 hover:text-red-600 hover:bg-red-50 motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900/40"
                    >
                        <Trash className="h-4 w-4" />
                    </button>
                </div>
            ),
        },
    ];

    if (loading) {
        return (
            <div className="bg-surface rounded-2xl border border-zinc-200/80 p-6 shadow-sm flex flex-col items-center justify-center h-64 gap-3">
                <Loader2 className="w-7 h-7 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">Personel listesi yükleniyor...</p>
            </div>
        );
    }

    if (error && users.length === 0) {
        return (
            <div className="bg-surface rounded-2xl border border-zinc-200/80 p-6 shadow-sm flex flex-col items-center justify-center py-14 text-center gap-3">
                <AlertCircle className="w-8 h-8 text-red-500" />
                <div>
                    <p className="text-sm font-semibold text-zinc-800">Personel listesi yüklenemedi</p>
                    <p className="text-xs text-zinc-500 mt-1">Lütfen tekrar deneyin.</p>
                </div>
                <Button variant="secondary" size="sm" icon={<RefreshCw className="w-4 h-4" />} onClick={fetchUsers}>
                    Tekrar Dene
                </Button>
            </div>
        );
    }

    return (
        <div className="bg-surface rounded-2xl border border-zinc-200/80 p-4 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-base sm:text-lg font-bold tracking-tight text-zinc-900">Sistem Kullanıcıları</h2>
                    <p className="text-xs text-zinc-500 mt-0.5">Toplam {users.length} kayıtlı personel</p>
                </div>
                <Button
                    variant="primary"
                    icon={<Plus className="w-4 h-4" />}
                    className="w-full sm:w-auto"
                    onClick={() => {
                        setSelectedUser(null);
                        setIsModalOpen(true);
                    }}
                >
                    Yeni Personel Ekle
                </Button>
            </div>

            <DataGrid
                columns={columns}
                data={users}
                searchKey="firstName"
                renderMobileCard={(user) => {
                    const isAdmin = user.role.toLowerCase() === 'admin';
                    return (
                        <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="font-semibold text-sm text-zinc-900 truncate">
                                        {user.firstName} {user.lastName}
                                    </p>
                                    <p className="text-xs text-zinc-500 mt-0.5 inline-flex items-center gap-1 max-w-full truncate">
                                        <Mail className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
                                        <span className="truncate">{user.email}</span>
                                    </p>
                                </div>
                                <Badge variant={isAdmin ? 'info' : 'neutral'} dot className="shrink-0">
                                    {staffService.getRoleLabel(user.role)}
                                </Badge>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100">
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => handleToggleStatus(user.id, user.isActive)}
                                        aria-label={user.isActive ? 'Kullanıcıyı pasifleştir' : 'Kullanıcıyı aktifleştir'}
                                        className="min-h-11 inline-flex items-center rounded-lg focus-visible:outline-2 focus-visible:outline-zinc-900/40"
                                    >
                                        {user.isActive ? (
                                            <Badge variant="success" dot>Aktif</Badge>
                                        ) : (
                                            <Badge variant="error" dot>Pasif</Badge>
                                        )}
                                    </button>
                                    <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
                                        <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                                        {new Date(user.createdAt).toLocaleDateString('tr-TR')}
                                    </span>
                                </div>

                                <div className="flex items-center gap-1">
                                    <button
                                        type="button"
                                        aria-label={`${user.firstName} ${user.lastName} kullanıcısını düzenle`}
                                        onClick={() => handleEdit(user)}
                                        className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg text-zinc-500 hover:text-amber-600 hover:bg-amber-50 motion-safe:transition-colors"
                                    >
                                        <Edit className="h-4 w-4" />
                                    </button>
                                    <button
                                        type="button"
                                        aria-label={`${user.firstName} ${user.lastName} kullanıcısını sil`}
                                        onClick={() => handleDelete(user.id)}
                                        className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg text-zinc-500 hover:text-red-600 hover:bg-red-50 motion-safe:transition-colors"
                                    >
                                        <Trash className="h-4 w-4" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    );
                }}
            />

            <UserModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                user={selectedUser}
                onSuccess={fetchUsers}
            />
        </div>
    );
};
