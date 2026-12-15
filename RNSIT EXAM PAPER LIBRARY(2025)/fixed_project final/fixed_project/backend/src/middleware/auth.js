import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { ADMIN_EMAIL, JWT_SECRET } from '../config/env.js';

export const adminUser = {
  id: 'admin',
  name: 'Administrator',
  email: ADMIN_EMAIL,
  role: 'ADMIN'
};

export const sanitizeUser = (userDoc) => ({
  id: userDoc._id.toString(),
  name: userDoc.name,
  email: userDoc.email,
  role: userDoc.role
});

// Sets req.user from the login cookie, or responds with 401.
export const requireAuth = async (req, res, next) => {
  const token = req.cookies.token;
  if (!token) {
    return res.status(401).json({ message: 'Please log in to continue.' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch {
    res.clearCookie('token');
    return res.status(401).json({ message: 'Your session has expired. Please log in again.' });
  }

  try {
    if (decoded.id === adminUser.id) {
      req.user = adminUser;
      return next();
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      res.clearCookie('token');
      return res.status(401).json({ message: 'Account not found.' });
    }
    req.user = sanitizeUser(user);
    next();
  } catch (error) {
    console.error('Session check error:', error);
    res.status(500).json({ message: 'Failed to check session' });
  }
};

export const requireAdmin = (req, res, next) => {
  if (req.user?.role !== 'ADMIN') {
    return res.status(403).json({ message: 'Admin access required.' });
  }
  next();
};
