import { useMemo, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Button } from '@/components/ui/Button';
import { PermissionTree, type PermissionGroup, type PermissionNode } from './PermissionTree';
import { toast } from 'sonner';
import { staffService } from '../services/staff.service';
import type { Permission, Role } from '../types';
import {
    deduplicatePermissions,
    formatActionLabel,
    formatResourceTitle,
    getApiErrorMessage,
} from '../utils/permissionLabels';

interface RoleModalProps {
    isOpen: boolean;
    onClose: () => void;
    permissions: Permission[];
    onSuccess: () => void;
    initialRole?: Role;
}

const normalizeRoleKey = (value: string) =>
    value
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^a-z0-9-]/g, '');

const buildInitialSelectedPermissions = (initialRole: Role | undefined, permissions: Permission[]): string[] => {
    if (!initialRole) return [];
    const permById = new Map<string, Permission>();
    permissions.forEach((p) => {
        permById.set(p.id, p);
        if (p.name) {
            permById.set(p.name, p);
        }
    });

    const uniqueNames = new Set<string>();
    initialRole.permissions.forEach((pid) => {
        const matched = permById.get(pid);
        if (matched?.name) {
            uniqueNames.add(matched.name);
        } else if (pid.includes(':')) {
            uniqueNames.add(pid);
        }
    });
    return Array.from(uniqueNames);
};

export const RoleModal = ({ isOpen, onClose, permissions, onSuccess, initialRole }: RoleModalProps) => {
    const [name, setName] = useState(() => initialRole?.name ?? '');
    const [displayName, setDisplayName] = useState(() => initialRole?.name ?? '');
    const [description, setDescription] = useState(() => initialRole?.description ?? '');
    const [selectedPermissions, setSelectedPermissions] = useState<string[]>(() =>
        buildInitialSelectedPermissions(initialRole, permissions),
    );
    const [saving, setSaving] = useState(false);

    const resetKey = `${isOpen}-${initialRole?.id ?? 'new'}-${permissions.length}`;
    const [prevResetKey, setPrevResetKey] = useState(resetKey);
    if (resetKey !== prevResetKey) {
        setPrevResetKey(resetKey);
        if (isOpen) {
            setName(initialRole?.name ?? '');
            setDisplayName(initialRole?.name ?? '');
            setDescription(initialRole?.description ?? '');
            setSelectedPermissions(buildInitialSelectedPermissions(initialRole, permissions));
        }
    }

    const permissionGroups = useMemo<PermissionGroup[]>(() => {
        const uniquePerms = deduplicatePermissions(permissions);
        const groupMap = new Map<string, Map<string, PermissionNode>>();

        uniquePerms.forEach((perm) => {
            const [resource, action] = perm.name.split(':');
            if (!resource || !action) return;
            if (!groupMap.has(resource)) {
                groupMap.set(resource, new Map<string, PermissionNode>());
            }
            const nodes = groupMap.get(resource);
            if (nodes && !nodes.has(perm.name)) {
                nodes.set(perm.name, {
                    id: perm.name,
                    label: formatActionLabel(action),
                    description: perm.name,
                });
            }
        });

        return Array.from(groupMap.entries())
            .map(([resource, nodes]) => ({
                id: resource,
                label: formatResourceTitle(resource),
                permissions: Array.from(nodes.values()).sort((a, b) =>
                    a.label.localeCompare(b.label, 'tr'),
                ),
            }))
            .sort((a, b) => a.label.localeCompare(b.label, 'tr'));
    }, [permissions]);

    const handleSubmit = async () => {
        if (!displayName.trim()) {
            toast.error('Rol adı zorunludur.', { className: 'font-medium' });
            return;
        }
        const normalizedName = name.trim() ? normalizeRoleKey(name) : normalizeRoleKey(displayName);
        if (!normalizedName) {
            toast.error('Rol anahtarı geçersiz.', { className: 'font-medium' });
            return;
        }

        const uniqueSelected = Array.from(new Set(selectedPermissions));
        const permissionPayload = uniqueSelected
            .map((perm) => {
                const [resource, action] = perm.split(':');
                if (!resource || !action) return null;
                return { resource, action };
            })
            .filter((item): item is { resource: string; action: string } => item !== null);

        try {
            setSaving(true);
            if (initialRole) {
                await staffService.updateRole(initialRole.id, {
                    displayName: displayName.trim(),
                    description: description.trim() || undefined,
                });
                await staffService.assignPermissions(initialRole.id, permissionPayload);
                toast.success('Rol başarıyla güncellendi', { className: 'font-medium' });
            } else {
                await staffService.createRole({
                    name: normalizedName,
                    displayName: displayName.trim(),
                    description: description.trim() || undefined,
                    permissions: permissionPayload,
                });
                toast.success('Yeni rol oluşturuldu', { className: 'font-medium' });
            }
            onSuccess();
            onClose();
        } catch (error: unknown) {
            toast.error(getApiErrorMessage(error, 'İşlem başarısız'), { className: 'font-medium' });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            size="xl"
            title={initialRole ? 'Rolü Düzenle' : 'Yeni Rol Ekle'}
            description="Rol detaylarını ve modül izinlerini belirleyin."
            footer={
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 [&>button]:w-full sm:[&>button]:w-auto">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
                        İptal
                    </Button>
                    <Button type="button" onClick={handleSubmit} loading={saving} className="font-semibold">
                        Kaydet
                    </Button>
                </div>
            }
        >
            <div className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input
                        label="Rol Anahtarı"
                        placeholder="Örn: editor"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        disabled={!!initialRole}
                    />
                    <Input
                        label="Rol Adı"
                        placeholder="Örn: Editör"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                    />
                </div>

                <Textarea
                    label="Açıklama"
                    placeholder="Rolün sorumluluklarını kısaca yazın."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                />

                <div className="bg-zinc-50 border border-zinc-200/70 rounded-2xl p-4">
                    {permissionGroups.length === 0 ? (
                        <p className="text-sm text-zinc-500">
                            İzin listesi bulunamadı. Önce mevcut roller veya izinler oluşturulmalıdır.
                        </p>
                    ) : (
                        <PermissionTree
                            groups={permissionGroups}
                            value={selectedPermissions}
                            onChange={setSelectedPermissions}
                        />
                    )}
                </div>
            </div>
        </Modal>
    );
};
