import 'dotenv/config';
import crypto from 'node:crypto';

const env = process.env;

export const isProduction = env.NODE_ENV === 'production';

// This password was published in the repo's history, so it must never protect a live site.
const LEAKED_ADMIN_PASSWORD = 'rnsit@2025';

if (isProduction) {
  const problems = [];
  if (!env.MONGODB_URI) problems.push('MONGODB_URI is not set');
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) {
    problems.push('JWT_SECRET must be a random string of at least 32 characters');
  }
  if (!env.ADMIN_PASSWORD) problems.push('ADMIN_PASSWORD is not set');
  if (env.ADMIN_PASSWORD === LEAKED_ADMIN_PASSWORD) {
    problems.push('ADMIN_PASSWORD is the old public default, choose a new one');
  }
  if (problems.length > 0) {
    console.error(`Cannot start:\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
} else if (!env.JWT_SECRET) {
  console.warn('JWT_SECRET is not set. Using a temporary one, so logins reset on every restart.');
}

export const PORT = env.PORT || 5000;
export const MONGODB_URI = env.MONGODB_URI || 'mongodb://127.0.0.1:27017/exam-library';
export const JWT_SECRET = env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
export const ADMIN_EMAIL = env.ADMIN_EMAIL || 'admin@rnsit.ac.in';
export const ADMIN_PASSWORD = env.ADMIN_PASSWORD;
export const GOOGLE_CLIENT_ID = env.GOOGLE_CLIENT_ID;
export const GEMINI_MODEL = env.GEMINI_MODEL || 'gemini-3.1-flash-lite';

// Render sets RENDER_EXTERNAL_URL to the site's public address.
export const CLIENT_ORIGIN = (
  env.CLIENT_ORIGIN || env.RENDER_EXTERNAL_URL || 'http://localhost:5173'
).replace(/\/+$/, '');
