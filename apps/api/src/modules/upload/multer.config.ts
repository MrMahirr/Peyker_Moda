import { diskStorage } from 'multer';
import * as os from 'os';
import * as path from 'path';

export const createDiskMulterOptions = (maxSizeBytes: number) => ({
  storage: diskStorage({
    destination: os.tmpdir(),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname);
      cb(
        null,
        `${Date.now()}-${Math.random().toString(36).substring(2, 8)}${ext}`,
      );
    },
  }),
  limits: { fileSize: maxSizeBytes },
});
