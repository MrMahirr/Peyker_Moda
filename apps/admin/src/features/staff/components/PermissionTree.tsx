import { useMemo, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/Input';
import { useMediaQuery } from '@/hooks/useMediaQuery';

export interface PermissionNode {
    id: string;
    label: string;
    description?: string;
}

export interface PermissionGroup {
    id: string;
    label: string;
    permissions: PermissionNode[];
}

interface PermissionTreeProps {
    groups?: PermissionGroup[];
    value?: string[];
    onChange?: (value: string[]) => void;
}

const DEFAULT_GROUPS: PermissionGroup[] = [
    {
        id: 'catalog',
        label: 'Katalog',
        permissions: [
            { id: 'catalog.view', label: 'Ürünleri görüntüle' },
            { id: 'catalog.create', label: 'Ürün ekle' },
            { id: 'catalog.update', label: 'Ürün güncelle' },
            { id: 'catalog.delete', label: 'Ürün sil' },
        ],
    },
    {
        id: 'orders',
        label: 'Siparişler',
        permissions: [
            { id: 'orders.view', label: 'Siparişleri görüntüle' },
            { id: 'orders.update', label: 'Durum güncelle' },
            { id: 'orders.refund', label: 'İade işlemi' },
        ],
    },
    {
        id: 'crm',
        label: 'Müşteriler',
        permissions: [
            { id: 'crm.view', label: 'Müşteri listesi' },
            { id: 'crm.update', label: 'Müşteri güncelle' },
            { id: 'crm.note', label: 'Müşteri notu' },
        ],
    },
    {
        id: 'accounting',
        label: 'Muhasebe',
        permissions: [
            { id: 'accounting.view', label: 'Raporları görüntüle' },
            { id: 'accounting.edit', label: 'Kasa işlemleri' },
        ],
    },
];

export const PermissionTree = ({ groups = DEFAULT_GROUPS, value, onChange }: PermissionTreeProps) => {
    const [internalSelected, setInternalSelected] = useState<string[]>(() => value ?? []);
    const [searchQuery, setSearchQuery] = useState('');
    const [expandedOverrides, setExpandedOverrides] = useState<Record<string, boolean>>({});
    const isDesktop = useMediaQuery('(min-width: 768px)');

    const selected = value ?? internalSelected;

    const selectedSet = useMemo(() => new Set(selected), [selected]);

    // Savunmacı tekilleştirme: grup ve izin ID'leri benzersiz olsun
    const uniqueGroups = useMemo<PermissionGroup[]>(() => {
        const groupMap = new Map<string, PermissionGroup>();
        groups.forEach((group) => {
            const existing = groupMap.get(group.id);
            const permMap = new Map<string, PermissionNode>();
            existing?.permissions.forEach((perm) => permMap.set(perm.id, perm));
            group.permissions.forEach((perm) => {
                if (!permMap.has(perm.id)) {
                    permMap.set(perm.id, perm);
                }
            });
            groupMap.set(group.id, {
                id: group.id,
                label: group.label,
                permissions: Array.from(permMap.values()),
            });
        });
        return Array.from(groupMap.values());
    }, [groups]);

    const filteredGroups = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return uniqueGroups;
        return uniqueGroups
            .map((group) => {
                if (group.label.toLowerCase().includes(q)) return group;
                const matchingPerms = group.permissions.filter(
                    (perm) =>
                        perm.label.toLowerCase().includes(q) ||
                        perm.id.toLowerCase().includes(q) ||
                        perm.description?.toLowerCase().includes(q),
                );
                if (matchingPerms.length === 0) return null;
                return { ...group, permissions: matchingPerms };
            })
            .filter((group): group is PermissionGroup => group !== null);
    }, [uniqueGroups, searchQuery]);

    const commitSelection = (next: string[]) => {
        const uniqueNext = Array.from(new Set(next));
        if (value === undefined) {
            setInternalSelected(uniqueNext);
        }
        onChange?.(uniqueNext);
    };

    const togglePermission = (id: string) => {
        const next = selectedSet.has(id)
            ? selected.filter((item) => item !== id)
            : [...selected, id];
        commitSelection(next);
    };

    const toggleGroup = (group: PermissionGroup) => {
        const groupIds = group.permissions.map((perm) => perm.id);
        const isAllSelected = groupIds.length > 0 && groupIds.every((id) => selectedSet.has(id));
        const next = isAllSelected
            ? selected.filter((id) => !groupIds.includes(id))
            : [...selected, ...groupIds];
        commitSelection(next);
    };

    const isGroupExpanded = (groupId: string) => {
        if (searchQuery.trim().length > 0) return true;
        return expandedOverrides[groupId] ?? isDesktop;
    };

    const toggleExpanded = (groupId: string) => {
        const currentlyExpanded = isGroupExpanded(groupId);
        setExpandedOverrides((prev) => ({ ...prev, [groupId]: !currentlyExpanded }));
    };

    const allExpanded =
        filteredGroups.length > 0 && filteredGroups.every((group) => isGroupExpanded(group.id));

    const handleToggleAllExpanded = () => {
        const nextState = !allExpanded;
        const nextOverrides: Record<string, boolean> = {};
        uniqueGroups.forEach((group) => {
            nextOverrides[group.id] = nextState;
        });
        setExpandedOverrides(nextOverrides);
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                    <h3 className="text-base font-bold text-zinc-900">Yetki Ağacı</h3>
                    <p className="text-xs text-zinc-500">Rol için modüllere göre izinleri seçin.</p>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-2">
                    <span className="text-xs font-semibold text-zinc-600 bg-white border border-zinc-200 px-2.5 py-1 rounded-full">
                        {selectedSet.size} izin seçili
                    </span>
                    <button
                        type="button"
                        onClick={handleToggleAllExpanded}
                        className="min-h-11 sm:min-h-9 px-3 rounded-lg text-xs font-semibold text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-50 motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900/40"
                    >
                        {allExpanded ? 'Tümünü Daralt' : 'Tümünü Aç'}
                    </button>
                </div>
            </div>

            <Input
                icon={<Search className="h-4 w-4 text-zinc-400" />}
                placeholder="Modül veya izin ara..."
                aria-label="Modül veya izin ara"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
            />

            {filteredGroups.length === 0 ? (
                <div className="rounded-xl border border-zinc-200/80 bg-white p-6 text-center text-sm text-zinc-500">
                    Aramanızla eşleşen izin bulunamadı.
                </div>
            ) : (
                <div className="space-y-2.5">
                    {filteredGroups.map((group) => {
                        const totalCount = group.permissions.length;
                        const selectedCount = group.permissions.filter((perm) =>
                            selectedSet.has(perm.id),
                        ).length;
                        const allSelected = totalCount > 0 && selectedCount === totalCount;
                        const partialSelected = selectedCount > 0 && selectedCount < totalCount;
                        const expanded = isGroupExpanded(group.id);

                        return (
                            <div
                                key={group.id}
                                className="bg-white rounded-xl border border-zinc-200/80 shadow-xs overflow-hidden"
                            >
                                <div className="flex items-center justify-between gap-2 px-3 py-1.5 sm:px-4">
                                    <label className="min-h-11 flex items-center gap-2.5 text-sm font-semibold text-zinc-900 cursor-pointer flex-1 min-w-0">
                                        <input
                                            type="checkbox"
                                            checked={allSelected}
                                            onChange={() => toggleGroup(group)}
                                            className="h-4 w-4 shrink-0 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
                                        />
                                        <span className="truncate">{group.label}</span>
                                    </label>

                                    <div className="flex items-center gap-2 shrink-0">
                                        <span
                                            className={cn(
                                                'text-xs font-semibold px-2 py-0.5 rounded-full border',
                                                allSelected
                                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                    : partialSelected
                                                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                                                        : 'bg-zinc-50 text-zinc-500 border-zinc-200',
                                            )}
                                        >
                                            {selectedCount}/{totalCount}
                                        </span>
                                        <button
                                            type="button"
                                            aria-expanded={expanded}
                                            aria-label={`${group.label} izinlerini ${expanded ? 'gizle' : 'göster'}`}
                                            onClick={() => toggleExpanded(group.id)}
                                            className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900/40"
                                        >
                                            <ChevronDown
                                                className={cn(
                                                    'h-4 w-4 motion-safe:transition-transform motion-safe:duration-200',
                                                    expanded && 'rotate-180',
                                                )}
                                            />
                                        </button>
                                    </div>
                                </div>

                                {expanded && (
                                    <div className="border-t border-zinc-100 px-3 py-3 sm:px-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {group.permissions.map((perm) => {
                                            const isChecked = selectedSet.has(perm.id);
                                            return (
                                                <label
                                                    key={`${group.id}::${perm.id}`}
                                                    className={cn(
                                                        'min-h-11 flex items-center gap-2.5 rounded-lg border px-3 py-2 text-[13px] cursor-pointer motion-safe:transition-colors',
                                                        isChecked
                                                            ? 'bg-zinc-50 border-zinc-300 text-zinc-900 font-medium'
                                                            : 'bg-white border-zinc-200/70 text-zinc-700 hover:bg-zinc-50/70',
                                                    )}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={isChecked}
                                                        onChange={() => togglePermission(perm.id)}
                                                        className="h-4 w-4 shrink-0 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
                                                    />
                                                    <div className="min-w-0 flex-1">
                                                        <p className="truncate">{perm.label}</p>
                                                        {perm.description && (
                                                            <p className="text-[11px] text-zinc-400 font-mono truncate">
                                                                {perm.description}
                                                            </p>
                                                        )}
                                                    </div>
                                                </label>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};
