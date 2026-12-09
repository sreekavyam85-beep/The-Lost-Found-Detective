import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..', '..');

dotenv.config({ path: path.join(backendRoot, '.env') });

export function getEnv() {
  const jwtSecret = process.env.JWT_SECRET || '';
  if (process.env.NODE_ENV === 'production' && (!jwtSecret || jwtSecret.length < 24)) {
    throw new Error('JWT_SECRET must be set to at least 24 characters in production.');
  }

  return {
    port: Number(process.env.PORT || 5000),
    nodeEnv: process.env.NODE_ENV || 'development',
    frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
    jwtSecret: jwtSecret || 'dev_only_insecure_secret_change_in_env',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    dbPath: process.env.DB_PATH
      ? (process.env.DB_PATH === ':memory:' ? ':memory:' : path.resolve(backendRoot, process.env.DB_PATH))
      : path.join(backendRoot, 'data', 'lost_and_found.sqlite'),
    uploadDir: process.env.UPLOAD_DIR
      ? path.resolve(backendRoot, process.env.UPLOAD_DIR)
      : path.join(backendRoot, 'uploads'),
    aiProvider: (process.env.AI_PROVIDER || 'gemini').toLowerCase(),
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiTextModel: process.env.GEMINI_TEXT_MODEL || 'gemini-2.5-flash',
    geminiVisionModel: process.env.GEMINI_VISION_MODEL || 'gemini-2.5-flash',
    geminiEmbeddingModel: process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001',
    openaiApiKey: process.env.OPENAI_API_KEY || '',
    openaiBaseUrl: (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
    openaiTextModel: process.env.OPENAI_TEXT_MODEL || 'gpt-4o-mini',
    openaiVisionModel: process.env.OPENAI_VISION_MODEL || 'gpt-4o-mini',
    openaiEmbeddingModel: process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small',
    locationScale: (process.env.LOCATION_SCALE || 'CAMPUS').toUpperCase(),
    maxVerificationAttempts: Number(process.env.MAX_VERIFICATION_ATTEMPTS || 3),
    matchWeights: {
      image: Number(process.env.MATCH_WEIGHT_IMAGE || 0.35),
      description: Number(process.env.MATCH_WEIGHT_DESC || 0.25),
      characteristics: Number(process.env.MATCH_WEIGHT_ATTR || 0.15),
      location: Number(process.env.MATCH_WEIGHT_LOCATION || 0.10),
      time: Number(process.env.MATCH_WEIGHT_TIME || 0.15)
    },
    smtpHost: process.env.SMTP_HOST || '',
    smtpPort: Number(process.env.SMTP_PORT || 587),
    smtpUser: process.env.SMTP_USER || '',
    smtpPass: process.env.SMTP_PASS || '',
    smtpFrom: process.env.SMTP_FROM || 'Lost & Found Detective <noreply@lostfound.local>'
  };
}
