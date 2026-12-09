import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { getEnv } from './env.js';

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const EXT_MAP = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp'
};

export function createUploadMiddleware() {
  const env = getEnv();
  const originalsDir = path.join(env.uploadDir, 'originals');
  fs.mkdirSync(originalsDir, { recursive: true });

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(originalsDir, { recursive: true });
      cb(null, originalsDir);
    },
    filename: (_req, file, cb) => {
      const ext = EXT_MAP[file.mimetype] || '.bin';
      cb(null, `${crypto.randomUUID()}${ext}`);
    }
  });

  return multer({
    storage,
    limits: {
      fileSize: 5 * 1024 * 1024, // 5MB
      files: 4
    },
    fileFilter: (req, file, cb) => {
      if (!ALLOWED_MIMES.has(file.mimetype)) {
        req.fileValidationError = 'Only JPEG, JPG, PNG, and WEBP images are allowed.';
        return cb(null, false);
      }
      cb(null, true);
    }
  });
}

export function rejectInvalidUpload(req, res, next) {
  if (req.fileValidationError) {
    return res.status(400).json({ error: req.fileValidationError });
  }
  next();
}
