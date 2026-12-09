import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import { getEnv } from './config/env.js';
import { isAiConfigured } from './services/aiClient.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import lostItemRoutes from './routes/lostItemRoutes.js';
import foundItemRoutes from './routes/foundItemRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import itemRoutes from './routes/itemRoutes.js';
import detectiveRoutes from './routes/detectiveRoutes.js';
import matchRoutes from './routes/matchRoutes.js';
import claimRoutes from './routes/claimRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import adminRoutes from './routes/adminRoutes.js';

export function createApp() {
  const env = getEnv();
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' }
    })
  );
  app.use(
    cors({
      origin: env.frontendUrl,
      credentials: true
    })
  );
  app.use(express.json({ limit: '1mb' }));

  // Serve ONLY EXIF-stripped public image derivatives; never expose /uploads/originals
  const publicUploadDir = path.join(env.uploadDir, 'public');
  fs.mkdirSync(publicUploadDir, { recursive: true });
  app.use('/uploads/public', express.static(publicUploadDir));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'lost-and-found-detective',
      ai_provider: env.aiProvider,
      ai_configured: isAiConfigured(),
      location_scale: env.locationScale
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/lost-items', lostItemRoutes);
  app.use('/api/found-items', foundItemRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/items', itemRoutes);
  app.use('/api/detective', detectiveRoutes);
  app.use('/api/matches', matchRoutes);
  app.use('/api/claims', claimRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
