import crypto from 'node:crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { User } from '../models/User.js';
import { TempUser } from '../models/TempUser.js';
import { sendOtpEmail } from '../utils/email.js';
import { adminUser, requireAuth, sanitizeUser } from '../middleware/auth.js';
import { authLimiter, plainBody } from '../middleware/security.js';
import {
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  GOOGLE_CLIENT_ID,
  JWT_SECRET,
  isProduction
} from '../config/env.js';

const router = express.Router();
router.use(plainBody);

const RNSIT_EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@rnsit\.ac\.in$/;

const client = new OAuth2Client(GOOGLE_CLIENT_ID);

async function verifyGoogleToken(token) {
  try {
    const ticket = await client.verifyIdToken({
      idToken: token,
      audience: GOOGLE_CLIENT_ID,
    });
    return ticket.getPayload();
  } catch (error) {
    console.error('Error verifying Google token:', error.message);
    return null;
  }
}

const setTokenCookie = (res, token) => {
  res.cookie('token', token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  });
};

router.post('/google', async (req, res) => {
  try {
    // Without a client ID, tokens issued to any other app would be accepted.
    if (!GOOGLE_CLIENT_ID) {
      return res.status(503).json({ message: 'Google sign-in is not set up.' });
    }

    const { token } = req.body;
    if (!token) {
      return res.status(400).json({ message: 'Token required' });
    }

    const payload = await verifyGoogleToken(token);
    if (!payload) {
      return res.status(401).json({ message: 'Invalid Google token' });
    }

    const { email, name, sub: googleId } = payload;

    if (!payload.email_verified || !RNSIT_EMAIL_REGEX.test(email)) {
      return res.status(403).json({ message: 'Only @rnsit.ac.in emails are allowed.' });
    }

    let user = await User.findOne({ email });

    if (!user) {
      // Create new student user
      user = await User.create({
        name,
        email,
        passwordHash: 'GOOGLE_AUTH_NO_PASSWORD', // Placeholder, cannot login with password
        role: 'STUDENT',
        googleId
      });
    }

    const sessionToken = jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    setTokenCookie(res, sessionToken);

    return res.json(sanitizeUser(user));
  } catch (error) {
    console.error('Google login error:', error);
    res.status(500).json({ message: 'Google login failed' });
  }
});

router.post('/login', authLimiter, async (req, res) => {
  try {
    const { email, password, isAdmin } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Missing credentials' });
    }

    if (isAdmin || email === ADMIN_EMAIL) {
      if (ADMIN_PASSWORD && email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
        const token = jwt.sign({ id: 'admin', role: 'ADMIN' }, JWT_SECRET, { expiresIn: '7d' });
        setTokenCookie(res, token);
        return res.json(adminUser);
      }
      return res.status(401).json({ message: 'Invalid admin credentials' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    setTokenCookie(res, token);

    return res.json(sanitizeUser(user));
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Failed to login' });
  }
});

router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ message: 'Logged out successfully' });
});

router.get('/verify', requireAuth, (req, res) => {
  res.json(req.user);
});

router.post('/change-password', requireAuth, authLimiter, async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;
    if (!oldPassword || !newPassword) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const user = await User.findOne({ email: req.user.email });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const isMatch = await bcrypt.compare(oldPassword, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Incorrect old password' });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await user.save();

    res.json({ message: 'Password updated successfully' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ message: 'Failed to update password' });
  }
});


// --- OTP Registration Flow ---

// Step 1: Initialize Signup (Validate inputs, check duplicates, send OTP)
router.post('/signup-init', authLimiter, async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    if (!RNSIT_EMAIL_REGEX.test(email)) {
      return res.status(400).json({ message: 'Please use a valid @rnsit.ac.in email address.' });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ message: 'User already exists' });
    }

    // Generate 6-digit OTP
    const otp = crypto.randomInt(100000, 1000000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    const passwordHash = await bcrypt.hash(password, 10);

    // Upsert TempUser (overwrite if exists)
    await TempUser.findOneAndUpdate(
      { email },
      { name, email, passwordHash, otp, expiresAt },
      { upsert: true, new: true }
    );

    if (!isProduction) {
      console.log(`DEV ONLY: OTP for ${email} is ${otp}`);
    }

    const emailSent = await sendOtpEmail(email, otp);
    if (!emailSent) {
      return res.status(500).json({ message: 'Failed to send verification email.' });
    }

    res.json({ message: 'OTP sent successfully. Please check your email.' });
  } catch (error) {
    console.error('Signup Init Error:', error);
    res.status(500).json({ message: 'Failed to initialize signup' });
  }
});

// Step 2: Complete Signup (Verify OTP, create User)
router.post('/signup-complete', authLimiter, async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ message: 'Email and OTP are required' });
    }

    const tempUser = await TempUser.findOne({ email });
    if (!tempUser) {
      return res.status(400).json({ message: 'Invalid or expired registration request.' });
    }

    if (tempUser.otp !== otp) {
      return res.status(400).json({ message: 'Invalid OTP' });
    }

    if (new Date() > tempUser.expiresAt) {
      return res.status(400).json({ message: 'OTP has expired' });
    }

    // Create real user
    const user = await User.create({
      name: tempUser.name,
      email: tempUser.email,
      passwordHash: tempUser.passwordHash,
      role: 'STUDENT'
    });

    // Delete temp user
    await TempUser.deleteOne({ _id: tempUser._id });

    // Login (Generate Token)
    const token = jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    setTokenCookie(res, token);

    return res.status(201).json(sanitizeUser(user));
  } catch (error) {
    console.error('Signup Complete Error:', error);
    res.status(500).json({ message: 'Failed to complete registration' });
  }
});

export default router;

