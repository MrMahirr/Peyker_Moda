import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { AssignPermissionsDto } from './dto/assign-permissions.dto';

@Injectable()
export class RolesService {
  private readonly logger = new Logger(RolesService.name);

  constructor(private prisma: PrismaService) {}

  private dedupeRolePermissions<T extends { resource: string; action: string }>(
    permissions: T[],
  ): T[] {
    const unique = new Map<string, T>();
    for (const permission of permissions) {
      const key = `${permission.resource}:${permission.action}`;
      if (!unique.has(key)) {
        unique.set(key, permission);
      }
    }
    return Array.from(unique.values());
  }

  async findAllPermissions() {
    const rows = await this.prisma.permission.findMany({
      select: { resource: true, action: true },
      distinct: ['resource', 'action'],
      orderBy: [{ resource: 'asc' }, { action: 'asc' }],
    });

    return this.dedupeRolePermissions(rows).map((p) => {
      const key = `${p.resource}:${p.action}`;
      return {
        id: key,
        name: key,
        resource: p.resource,
        action: p.action,
      };
    });
  }

  async findAll() {
    const roles = await this.prisma.role.findMany({
      include: {
        permissions: {
          select: { id: true, resource: true, action: true },
        },
        _count: { select: { users: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    return roles.map((role) => ({
      ...role,
      permissions: this.dedupeRolePermissions(role.permissions),
    }));
  }

  async findOne(id: string) {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: {
        permissions: {
          select: { id: true, resource: true, action: true },
        },
        _count: { select: { users: true } },
      },
    });

    if (!role) {
      throw new NotFoundException('Rol bulunamadı');
    }

    return {
      ...role,
      permissions: this.dedupeRolePermissions(role.permissions),
    };
  }

  async create(dto: CreateRoleDto) {
    const existing = await this.prisma.role.findUnique({
      where: { name: dto.name },
    });

    if (existing) {
      throw new BadRequestException('Bu isimde bir rol zaten mevcut');
    }

    const uniquePermissions = dto.permissions
      ? this.dedupeRolePermissions(dto.permissions)
      : undefined;

    return this.prisma.role.create({
      data: {
        name: dto.name,
        displayName: dto.displayName,
        description: dto.description,
        permissions: uniquePermissions
          ? {
              create: uniquePermissions.map((p) => ({
                resource: p.resource,
                action: p.action,
              })),
            }
          : undefined,
      },
      include: {
        permissions: {
          select: { id: true, resource: true, action: true },
        },
      },
    });
  }

  async update(id: string, dto: UpdateRoleDto) {
    const role = await this.findOne(id);

    if (role.isSystem && dto.name && dto.name !== role.name) {
      throw new BadRequestException('Sistem rolünün adı değiştirilemez');
    }

    return this.prisma.role.update({
      where: { id },
      data: {
        displayName: dto.displayName,
        description: dto.description,
      },
      include: {
        permissions: {
          select: { id: true, resource: true, action: true },
        },
      },
    });
  }

  async remove(id: string) {
    const role = await this.findOne(id);

    if (role.isSystem) {
      throw new BadRequestException('Sistem rolleri silinemez');
    }

    if (role._count.users > 0) {
      throw new BadRequestException(
        'Bu role atanmış kullanıcılar var — önce kullanıcıları başka bir role atayın',
      );
    }

    await this.prisma.role.delete({ where: { id } });
    return { message: 'Rol silindi' };
  }

  async assignPermissions(id: string, dto: AssignPermissionsDto) {
    await this.findOne(id);

    const uniquePermissions = this.dedupeRolePermissions(dto.permissions);

    // Mevcut izinleri sil
    await this.prisma.permission.deleteMany({
      where: { roleId: id },
    });

    // Yeni izinleri ekle
    if (uniquePermissions.length > 0) {
      await this.prisma.permission.createMany({
        data: uniquePermissions.map((p) => ({
          roleId: id,
          resource: p.resource,
          action: p.action,
        })),
      });
    }

    this.logger.log(`Rol ${id} için ${uniquePermissions.length} izin atandı`);

    return this.findOne(id);
  }
}
