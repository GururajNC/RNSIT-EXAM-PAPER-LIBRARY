import crypto from 'node:crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import { ResetRequest } from '../models/ResetRequest.js';
import { User } from '../models/User.js';
import { sendResetEmail } from '../utils/email.js';
import { authLimiter, plainBody } from '../middleware/security.js';
import { CLIENT_ORIGIN, isProduction } from '../config/env.js';

const router = express.Router();
router.use(plainBody);

router.post('/request', authLimiter, async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: 'Email is required' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ message: 'No account found with this email' });
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    await ResetRequest.findOneAndUpdate(
      { email },
      { email, otp: token, expiresAt, verified: false }, // Store token in 'otp' field
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const resetLink = `${CLIENT_ORIGIN}/?token=${token}&email=${encodeURIComponent(email)}`;
    if (!isProduction) {
      console.log(`DEV ONLY: reset link for ${email}: ${resetLink}`);
    }

    const emailSent = await sendResetEmail(email, resetLink);
    if (!emailSent) {
      return res.status(500).json({ message: 'Failed to send reset link.' });
    }

    res.json({ message: 'Reset link sent to your email.' });
  } catch (error) {
    console.error('Reset request error:', error);
    res.status(500).json({ message: 'Failed to send reset link.' });
  }
});

router.post('/confirm', authLimiter, async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;

    if (!email || !otp || !newPassword) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const request = await ResetRequest.findOne({ email });

    if (!request) {
      return res.status(400).json({ message: "Invalid or expired request" });
    }

    if (request.otp !== otp) {
      return res.status(400).json({ message: "Invalid OTP" });
    }

    if (new Date() > request.expiresAt) {
      return res.status(400).json({ message: "OTP has expired" });
    }

    // Update User Password
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await user.save();

    // Delete the request
    await ResetRequest.deleteOne({ email });

    res.json({ message: "Password reset successfully. You can now login." });

  } catch (error) {
    console.error("Confirm reset error:", error);
    res.status(500).json({ message: "Failed to reset password" });
  }
});

export default router;
