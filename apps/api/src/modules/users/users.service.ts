import {
  Injectable,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { UploadService } from '../upload/upload.service';
import { CreateUserDto, UpdateUserDto, UserQueryDto } from './dto';
import {
  getPaginationParams,
  createPaginatedResult,
  removeTempFile,
} from '../../common/utils';

const AVATAR_FOLDER = 'avatars';
const AVATAR_KEY_PREFIX = `${AVATAR_FOLDER}/`;

const USER_PROFILE_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  avatar: true,
  roleId: true,
  role: {
    select: { id: true, name: true, displayName: true },
  },
  isActive: true,
  updatedAt: true,
} as const;

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private prisma: PrismaService,
    private uploadService: UploadService,
  ) {}

  /**
   * Tüm kullanıcıları listele (sayfalama ile)
   */
  async findAll(query: UserQueryDto) {
    const { page, limit, skip } = getPaginationParams(query);

    const where: any = {};

    if (query.search) {
      where.OR = [
        { firstName: { contains: query.search, mode: 'insensitive' } },
        { lastName: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (query.role) {
      where.role = { name: query.role };
    }

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          roleId: true,
          role: {
            select: { id: true, name: true, displayName: true },
          },
          isActive: true,
          createdAt: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return createPaginatedResult(users, total, page, limit);
  }

  /**
   * Tekil kullanıcı getir
   */
  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        avatar: true,
        roleId: true,
        role: {
          select: { id: true, name: true, displayName: true },
        },
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Kullanıcı bulunamadı');
    }

    return user;
  }

  /**
   * Yeni kullanıcı oluştur
   */
  async create(createUserDto: CreateUserDto) {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: createUserDto.email },
    });

    if (existingUser) {
      throw new ConflictException('Bu email adresi zaten kullanılıyor');
    }

    const hashedPassword = await bcrypt.hash(createUserDto.password, 12);

    // Varsayılan rol: staff
    let roleId = createUserDto.roleId;
    if (!roleId) {
      const staffRole = await this.prisma.role.findUnique({
        where: { name: 'staff' },
      });
      roleId = staffRole?.id || '';
    }

    const user = await this.prisma.user.create({
      data: {
        email: createUserDto.email,
        password: hashedPassword,
        firstName: createUserDto.firstName,
        lastName: createUserDto.lastName,
        phone: createUserDto.phone,
        roleId,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        roleId: true,
        role: {
          select: { id: true, name: true, displayName: true },
        },
        isActive: true,
        createdAt: true,
      },
    });

    this.logger.log(`Yeni kullanıcı oluşturuldu: ${user.email}`);

    return user;
  }

  /**
   * Kullanıcı güncelle
   */
  async update(id: string, updateUserDto: UpdateUserDto) {
    await this.findOne(id);

    if (updateUserDto.email) {
      const existingUser = await this.prisma.user.findFirst({
        where: {
          email: updateUserDto.email,
          NOT: { id },
        },
      });

      if (existingUser) {
        throw new ConflictException('Bu email adresi zaten kullanılıyor');
      }
    }

    if (updateUserDto.password) {
      updateUserDto.password = await bcrypt.hash(updateUserDto.password, 12);
    }

    const user = await this.prisma.user.update({
      where: { id },
      data: updateUserDto,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        roleId: true,
        role: {
          select: { id: true, name: true, displayName: true },
        },
        isActive: true,
        updatedAt: true,
      },
    });

    this.logger.log(`Kullanıcı güncellendi: ${user.email}`);

    return user;
  }

  /**
   * Kullanıcının profil fotoğrafını sunucu tarafında yükleyip günceller,
   * başarılı güncelleme sonrası önceki avatar kaydını ve nesnesini temizler.
   */
  async updateAvatar(id: string, file: Express.Multer.File) {
    let existingUser: Awaited<ReturnType<UsersService['findOne']>>;
    try {
      existingUser = await this.findOne(id);
    } catch (error) {
      removeTempFile(file?.path);
      throw error;
    }

    const uploaded = await this.uploadService.uploadFile(file, AVATAR_FOLDER);

    try {
      const user = await this.prisma.user.update({
        where: { id },
        data: { avatar: uploaded.url },
        select: USER_PROFILE_SELECT,
      });

      if (existingUser.avatar && existingUser.avatar !== uploaded.url) {
        await this.cleanupPreviousAvatar(existingUser.avatar);
      }

      this.logger.log(`Kullanıcı avatarı güncellendi: ${user.email}`);

      return user;
    } catch (error) {
      try {
        await this.uploadService.deleteFile(uploaded.id);
      } catch (rollbackError) {
        const message =
          rollbackError instanceof Error
            ? rollbackError.message
            : String(rollbackError);
        this.logger.warn(
          `Başarısız avatar güncellemesi sonrası yeni dosya temizlenemedi (${uploaded.key}): ${message}`,
        );
      }
      throw error;
    }
  }

  /**
   * Kullanıcının profil fotoğrafını kaldırır ve önceki nesneyi temizler.
   */
  async removeAvatar(id: string) {
    const existingUser = await this.findOne(id);

    const user = await this.prisma.user.update({
      where: { id },
      data: { avatar: null },
      select: USER_PROFILE_SELECT,
    });

    if (existingUser.avatar) {
      await this.cleanupPreviousAvatar(existingUser.avatar);
    }

    this.logger.log(`Kullanıcı avatarı kaldırıldı: ${user.email}`);

    return user;
  }

  private async cleanupPreviousAvatar(previousAvatar: string) {
    const previousKey = this.uploadService.extractKeyFromUrl(
      previousAvatar,
      AVATAR_KEY_PREFIX,
    );

    if (!previousKey) {
      return;
    }

    try {
      await this.uploadService.deleteByKey(previousKey);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Önceki avatar temizlenemedi (${previousKey}): ${message}`,
      );
    }
  }

  /**
   * Kullanıcı sil (soft delete - isActive = false)
   */
  async remove(id: string) {
    await this.findOne(id);

    await this.prisma.user.update({
      where: { id },
      data: { isActive: false },
    });

    this.logger.log(`Kullanıcı silindi: ${id}`);

    return { message: 'Kullanıcı başarıyla silindi' };
  }
}
