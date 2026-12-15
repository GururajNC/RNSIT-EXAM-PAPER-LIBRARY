import nodemailer from 'nodemailer';

const SENDER_NAME = 'RNSIT Library';

// Sends over HTTPS. Needed on hosts that block SMTP, such as Render's free plan.
const sendWithBrevo = async ({ to, subject, html }) => {
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sender: { name: SENDER_NAME, email: process.env.EMAIL_FROM || process.env.EMAIL_USER },
      to: [{ email: to }],
      subject,
      htmlContent: html
    }),
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) {
    throw new Error(`Brevo responded with ${response.status}: ${await response.text()}`);
  }
};

const sendWithGmail = async ({ to, subject, html }) => {
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.EMAIL_USER,
      pass: (process.env.EMAIL_PASS || '').replace(/\s+/g, '')
    },
    connectionTimeout: 15000
  });
  await transporter.sendMail({
    from: `"${SENDER_NAME}" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    html
  });
};

// Returns true if the email was accepted for delivery.
const sendEmail = async (message) => {
  try {
    await (process.env.BREVO_API_KEY ? sendWithBrevo(message) : sendWithGmail(message));
    return true;
  } catch (error) {
    console.error('Error sending email:', error.message);
    return false;
  }
};

export const sendOtpEmail = (to, otp) =>
  sendEmail({
    to,
    subject: 'Your Verification OTP - RNSIT Library',
    html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #2563eb;">RNSIT Library Verification</h2>
          <p>Hello,</p>
          <p>Thank you for registering with the RNSIT Exam Paper Library. Please use the following OTP to complete your registration:</p>
          <div style="background-color: #f3f4f6; padding: 15px; border-radius: 8px; text-align: center; margin: 20px 0;">
            <h1 style="margin: 0; color: #1e3a8a; letter-spacing: 5px;">${otp}</h1>
          </div>
          <p>This OTP is valid for 10 minutes.</p>
          <p>If you did not request this, please ignore this email.</p>
        </div>
      `
  });

export const sendResetEmail = (to, resetLink) =>
  sendEmail({
    to,
    subject: 'Password Reset Link - RNSIT Library',
    html: `
          <div style="font-family: Arial, sans-serif; color: #333;">
            <h2>Password Reset Request</h2>
            <p>Click the button below to reset your password:</p>
            <a href="${resetLink}" style="display: inline-block; background-color: #4F46E5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; font-weight: bold; margin: 10px 0;">Reset Password</a>
            <p style="font-size: 12px; color: #666;">Or copy this link: ${resetLink}</p>
            <p>This link is valid for 15 minutes.</p>
          </div>
        `
  });
