import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

// Rejects objects and arrays in the body, so MongoDB operators such as
// {"$ne": null} can't be passed in place of plain values.
export const plainBody = (req, res, next) => {
  const isPlain = Object.values(req.body || {}).every(
    (value) => value === null || typeof value !== 'object'
  );
  if (!isPlain) {
    return res.status(400).json({ message: 'Invalid request' });
  }
  next();
};

// Limits password and code guessing. Counted per email as well as per IP,
// because everyone on the campus network can share one IP address.
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) =>
    `${ipKeyGenerator(req.ip)}|${String(req.user?.email ?? req.body?.email ?? '').toLowerCase()}`,
  message: { message: 'Too many attempts. Please try again in 15 minutes.' }
});
