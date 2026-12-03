import { useEffect, useState, useCallback, useMemo } from 'react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Shield, Plus, Loader2, ChevronDown, Edit2, AlertCircle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { staffService } from '../services/staff.service';
import type { Role, Permission } from '../types';
import { RoleModal } from './RoleModal';
import { formatPermissionName } from '../utils/permissionLabels';
import { cn } from '@/lib/utils';

export const RoleManager = () => {
    const [roles, setRoles] = useState<Role[]>([]);
    const [permissions, setPermissions] = useState<Permission[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingRole, setEditingRole] = useState<Role | undefined>();
    const [expandedRoles, setExpandedRoles] = useState<Record<string, boolean>>({});

    const permissionById = useMemo(() => {
        const map = new Map<string, Permission>();
        permissions.forEach((perm) => map.set(perm.id, perm));
        return map;
    }, [permissions]);

    const loadData = useCallback(async () => {
        try {
            const [r, p] = await Promise.all([staffService.getRoles(), staffService.getPermissions()]);
            setRoles(r || []);
            setPermissions(p || []);
            setError(false);
        } catch {
            setError(true);
            toast.error('Yetki ve rol verileri yüklenemedi');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const openCreateModal = () => {
        setEditingRole(undefined);
        setIsModalOpen(true);
    };

    const openEditModal = (role: Role) => {
        setEditingRole(role);
        setIsModalOpen(true);
    };

    const getGroupedRolePermissions = (permIds: string[]) => {
        const uniqueMap = new Map<string, { key: string; resource: string; action: string; label: string }>();
        permIds.forEach((permId) => {
            const perm = permissionById.get(permId);
            const rawName = perm?.name || permId;
            if (!uniqueMap.has(rawName)) {
                const parsed = formatPermissionName(rawName);
                uniqueMap.set(rawName, { key: rawName, ...parsed });
            }
        });

        const grouped = new Map<string, string[]>();
        uniqueMap.forEach((item) => {
            const list = grouped.get(item.resource) ?? [];
            list.push(item.action);
            grouped.set(item.resource, list);
        });

        return {
            uniqueCount: uniqueMap.size,
            groups: Array.from(grouped.entries())
                .map(([resource, actions]) => ({
                    resource,
                    actions: actions.sort((a, b) => a.localeCompare(b, 'tr')),
                }))
                .sort((a, b) => a.resource.localeCompare(b.resource, 'tr')),
        };
    };

    if (loading) {
        return (
            <div className="bg-surface rounded-2xl border border-zinc-200/80 p-6 shadow-sm flex flex-col items-center justify-center h-64 gap-3">
                <Loader2 className="w-7 h-7 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">Roller ve yetkiler yükleniyor...</p>
            </div>
        );
    }

    if (error && roles.length === 0) {
        return (
            <div className="bg-surface rounded-2xl border border-zinc-200/80 p-6 shadow-sm flex flex-col items-center justify-center py-14 text-center gap-3">
                <AlertCircle className="w-8 h-8 text-red-500" />
                <div>
                    <p className="text-sm font-semibold text-zinc-800">Rol verileri yüklenemedi</p>
                    <p className="text-xs text-zinc-500 mt-1">Lütfen tekrar deneyin.</p>
                </div>
                <Button variant="secondary" size="sm" icon={<RefreshCw className="w-4 h-4" />} onClick={loadData}>
                    Tekrar Dene
                </Button>
            </div>
        );
    }

    return (
        <div className="bg-surface rounded-2xl border border-zinc-200/80 p-4 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-base sm:text-lg font-bold text-zinc-900">Rol & Yetki Yönetimi</h2>
                    <p className="text-xs sm:text-[13px] text-zinc-500 mt-0.5">
                        Personel rollerini ve modül bazlı erişim yetkilerini yönetin.
                    </p>
                </div>
                <Button
                    icon={<Plus className="w-4 h-4" />}
                    className="w-full sm:w-auto font-semibold shadow-sm"
                    onClick={openCreateModal}
                >
                    Yeni Rol
                </Button>
            </div>

            {roles.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-14 px-4 bg-zinc-50 rounded-2xl border border-zinc-200/80 text-center gap-2">
                    <Shield className="w-10 h-10 text-zinc-300" />
                    <p className="text-sm font-semibold text-zinc-700">Henüz tanımlı rol bulunmuyor</p>
                    <p className="text-xs text-zinc-500">Yeni bir rol ekleyerek personel izinlerini gruplayabilirsiniz.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {roles.map((role) => {
                        const { uniqueCount, groups } = getGroupedRolePermissions(role.permissions);
                        const isExpanded = Boolean(expandedRoles[role.id]);

                        return (
                            <div
                                key={role.id}
                                className="min-w-0 bg-white rounded-2xl border border-zinc-200/80 p-4 sm:p-5 shadow-xs hover:shadow-sm motion-safe:transition-shadow"
                            >
                                <div className="flex items-start justify-between gap-3 mb-4">
                                    <div className="flex items-start gap-3 min-w-0">
                                        <div className="p-2.5 bg-red-50 rounded-xl shrink-0">
                                            <Shield className="h-5 w-5 text-red-600" />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className="font-bold text-zinc-900 truncate">{role.name}</h3>
                                                {role.isSystem && <Badge variant="neutral">Sistem</Badge>}
                                            </div>
                                            {role.description && (
                                                <p className="text-xs text-zinc-500 mt-0.5 line-clamp-2">
                                                    {role.description}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => openEditModal(role)}
                                        aria-label={`${role.name} rolünü düzenle`}
                                        title="Rolü Düzenle"
                                        className="min-h-11 min-w-11 shrink-0 inline-flex items-center justify-center text-zinc-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900/40"
                                    >
                                        <Edit2 className="h-4 w-4" />
                                    </button>
                                </div>

                                <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-100">
                                    <span className="text-xs font-medium text-zinc-500">
                                        {uniqueCount} izin · {groups.length} modül
                                    </span>
                                    <button
                                        type="button"
                                        aria-expanded={isExpanded}
                                        onClick={() =>
                                            setExpandedRoles((prev) => ({
                                                ...prev,
                                                [role.id]: !prev[role.id],
                                            }))
                                        }
                                        className="min-h-11 px-2.5 -mr-2 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 hover:text-zinc-900 hover:bg-zinc-50 rounded-lg motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900/40"
                                    >
                                        <span>Yetkiler</span>
                                        <ChevronDown
                                            className={cn(
                                                'h-4 w-4 motion-safe:transition-transform motion-safe:duration-200',
                                                isExpanded && 'rotate-180',
                                            )}
                                        />
                                    </button>
                                </div>

                                {isExpanded && (
                                    <div className="mt-3 pt-3 border-t border-zinc-100 space-y-2.5">
                                        {groups.length === 0 ? (
                                            <p className="text-xs text-zinc-500">Bu role atanmış izin bulunmuyor.</p>
                                        ) : (
                                            groups.map((group) => (
                                                <div
                                                    key={`${role.id}::${group.resource}`}
                                                    className="bg-zinc-50 border border-zinc-200/70 px-3 py-2.5 rounded-xl"
                                                >
                                                    <p className="text-xs font-semibold text-zinc-800 mb-1.5">
                                                        {group.resource}
                                                    </p>
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {group.actions.map((action) => (
                                                            <span
                                                                key={`${role.id}::${group.resource}::${action}`}
                                                                className="text-[11px] font-medium text-zinc-600 bg-white border border-zinc-200 px-2 py-0.5 rounded-md"
                                                            >
                                                                {action}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            <RoleModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                permissions={permissions}
                onSuccess={loadData}
                initialRole={editingRole}
            />
        </div>
    );
};
