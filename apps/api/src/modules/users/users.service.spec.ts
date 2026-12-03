import { NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { UsersService } from './users.service';

describe('UsersService', () => {
  const prismaMock = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };

  const uploadServiceMock = {
    uploadFile: jest.fn(),
    deleteByKey: jest.fn(),
    deleteFile: jest.fn(),
    extractKeyFromUrl: jest.fn(),
  };

  let service: UsersService;

  const mockFile = (filePath = ''): Express.Multer.File => ({
    fieldname: 'file',
    originalname: 'avatar.png',
    encoding: '7bit',
    mimetype: 'image/png',
    size: 1024,
    destination: os.tmpdir(),
    filename: 'avatar.png',
    path: filePath,
    buffer: undefined as never,
    stream: undefined as never,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    service = new UsersService(prismaMock as never, uploadServiceMock as never);
  });

  describe('updateAvatar', () => {
    it('throws NotFoundException and removes temp file when user does not exist', async () => {
      const tempPath = path.join(os.tmpdir(), `missing-user-${Date.now()}.png`);
      fs.writeFileSync(tempPath, Buffer.from('test'));
      prismaMock.user.findUnique.mockResolvedValue(null);

      await expect(
        service.updateAvatar('missing-id', mockFile(tempPath)),
      ).rejects.toThrow(NotFoundException);

      expect(uploadServiceMock.uploadFile).not.toHaveBeenCalled();
      expect(fs.existsSync(tempPath)).toBe(false);
    });

    it('uploads file, persists server-owned URL, and deletes previous managed avatar', async () => {
      const oldAvatarUrl = 'http://localhost:9000/peyker-media/avatars/old.png';
      const newAvatarUrl = 'http://localhost:9000/peyker-media/avatars/new.png';
      const file = mockFile();

      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'admin@peyker.com',
        avatar: oldAvatarUrl,
      });
      uploadServiceMock.uploadFile.mockResolvedValue({
        id: 'media-new',
        key: 'avatars/new.png',
        url: newAvatarUrl,
      });
      uploadServiceMock.extractKeyFromUrl.mockReturnValue('avatars/old.png');
      uploadServiceMock.deleteByKey.mockResolvedValue({ success: true });
      prismaMock.user.update.mockResolvedValue({
        id: 'user-1',
        email: 'admin@peyker.com',
        firstName: 'Admin',
        lastName: 'User',
        phone: null,
        avatar: newAvatarUrl,
        roleId: 'role-1',
        role: { id: 'role-1', name: 'admin', displayName: 'Admin' },
        isActive: true,
        updatedAt: new Date(),
      });

      const result = await service.updateAvatar('user-1', file);

      expect(uploadServiceMock.uploadFile).toHaveBeenCalledWith(
        file,
        'avatars',
      );
      expect(prismaMock.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'user-1' },
          data: { avatar: newAvatarUrl },
        }),
      );
      expect(uploadServiceMock.extractKeyFromUrl).toHaveBeenCalledWith(
        oldAvatarUrl,
        'avatars/',
      );
      expect(uploadServiceMock.deleteByKey).toHaveBeenCalledWith(
        'avatars/old.png',
      );
      expect(result.avatar).toBe(newAvatarUrl);
    });

    it('does not attempt to delete previous avatar if URL is external or outside avatars/', async () => {
      const externalUrl = 'https://evil.example/avatars/pixel.png';
      const newAvatarUrl = 'http://localhost:9000/peyker-media/avatars/new.png';

      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'admin@peyker.com',
        avatar: externalUrl,
      });
      uploadServiceMock.uploadFile.mockResolvedValue({
        id: 'media-new',
        key: 'avatars/new.png',
        url: newAvatarUrl,
      });
      uploadServiceMock.extractKeyFromUrl.mockReturnValue(null);
      prismaMock.user.update.mockResolvedValue({
        id: 'user-1',
        email: 'admin@peyker.com',
        avatar: newAvatarUrl,
      });

      await service.updateAvatar('user-1', mockFile());

      expect(uploadServiceMock.deleteByKey).not.toHaveBeenCalled();
    });

    it('still succeeds if previous avatar deletion fails', async () => {
      const oldAvatarUrl = 'http://localhost:9000/peyker-media/avatars/old.png';
      const newAvatarUrl = 'http://localhost:9000/peyker-media/avatars/new.png';

      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'admin@peyker.com',
        avatar: oldAvatarUrl,
      });
      uploadServiceMock.uploadFile.mockResolvedValue({
        id: 'media-new',
        key: 'avatars/new.png',
        url: newAvatarUrl,
      });
      uploadServiceMock.extractKeyFromUrl.mockReturnValue('avatars/old.png');
      uploadServiceMock.deleteByKey.mockRejectedValue(
        new NotFoundException('Dosya bulunamadı'),
      );
      prismaMock.user.update.mockResolvedValue({
        id: 'user-1',
        email: 'admin@peyker.com',
        avatar: newAvatarUrl,
      });

      const result = await service.updateAvatar('user-1', mockFile());

      expect(result.avatar).toBe(newAvatarUrl);
    });

    it('rolls back newly uploaded media if database update fails', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'admin@peyker.com',
        avatar: null,
      });
      uploadServiceMock.uploadFile.mockResolvedValue({
        id: 'media-new',
        key: 'avatars/new.png',
        url: 'http://localhost:9000/peyker-media/avatars/new.png',
      });
      prismaMock.user.update.mockRejectedValue(new Error('DB error'));
      uploadServiceMock.deleteFile.mockResolvedValue({ success: true });

      await expect(service.updateAvatar('user-1', mockFile())).rejects.toThrow(
        'DB error',
      );
      expect(uploadServiceMock.deleteFile).toHaveBeenCalledWith('media-new');
    });
  });

  describe('removeAvatar', () => {
    it('clears avatar in DB and removes previous managed avatar object', async () => {
      const oldAvatarUrl = 'http://localhost:9000/peyker-media/avatars/old.png';
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'admin@peyker.com',
        avatar: oldAvatarUrl,
      });
      prismaMock.user.update.mockResolvedValue({
        id: 'user-1',
        email: 'admin@peyker.com',
        avatar: null,
      });
      uploadServiceMock.extractKeyFromUrl.mockReturnValue('avatars/old.png');
      uploadServiceMock.deleteByKey.mockResolvedValue({ success: true });

      const result = await service.removeAvatar('user-1');

      expect(prismaMock.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'user-1' },
          data: { avatar: null },
        }),
      );
      expect(uploadServiceMock.deleteByKey).toHaveBeenCalledWith(
        'avatars/old.png',
      );
      expect(result.avatar).toBeNull();
    });
  });
});
