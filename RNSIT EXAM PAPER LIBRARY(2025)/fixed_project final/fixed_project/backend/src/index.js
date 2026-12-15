import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { CLIENT_ORIGIN, PORT, isProduction } from './config/env.js';
import { connectDB } from './config/db.js';

import authRoutes from './routes/auth.js';
import documentRoutes from './routes/documents.js';
import resetRoutes from './routes/reset.js';
import userRoutes from './routes/users.js';
import aiRoutes from './routes/ai.js';

const app = express();

app.disable('x-powered-by');
if (isProduction) {
  // The host's proxy sits in front of the app; this gives the visitor's real IP.
  app.set('trust proxy', 1);
}

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});
app.use(
  cors({
    origin: CLIENT_ORIGIN,
    credentials: true
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/password-resets', resetRoutes);
app.use('/api/users', userRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api', (_req, res) => {
  res.status(404).json({ message: 'Not found' });
});

// Serve the built frontend, so one service hosts the whole app.
const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
}

app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ message: 'File is too large. The limit is 15 MB.' });
  }
  const status = error.status || 500;
  if (status >= 500) console.error('Unhandled error:', error);
  res.status(status).json({ message: status >= 500 ? 'Something went wrong' : 'Invalid request' });
});

connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
});
