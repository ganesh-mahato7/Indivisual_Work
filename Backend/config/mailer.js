require('dotenv').config()
const nodemailer = require('nodemailer')

/**
 * SMTP transporter using credentials from .env
 * For Gmail: use an App Password (not your real password)
 * Google Account → Security → 2-Step Verification → App Passwords
 */
const transporter = nodemailer.createTransport({
  host:   process.env.SMTP_HOST,
  port:   parseInt(process.env.SMTP_PORT) || 587,
  secure: false, // true for port 465, false for 587 (STARTTLS)
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
})

/**
 * Send email verification link to new user.
 * Token expires in 24 hours.
 */
const sendVerificationEmail = async (email, username, token) => {
  const link = `${process.env.APP_URL}/verify-email?token=${token}`
  await transporter.sendMail({
    from:    `"Kura Kani" <${process.env.SMTP_USER}>`,
    to:      email,
    subject: 'Verify your Kura Kani account',
    html: `
      <div style="font-family:Inter,sans-serif;max-width:480px;margin:0 auto;padding:32px">
        <h2 style="color:#1D9E75">Welcome to Kura Kani, ${username}!</h2>
        <p>Click the button below to verify your email address.</p>
        <a href="${link}"
           style="display:inline-block;background:#1D9E75;color:white;padding:12px 24px;
                  border-radius:8px;text-decoration:none;font-weight:600;margin:16px 0">
          Verify Email
        </a>
        <p style="color:#999;font-size:13px">
          This link expires in 24 hours.<br>
          If you didn't create an account, ignore this email.
        </p>
      </div>
    `,
  })
}

/**
 * Send password reset link.
 * Token expires in 1 hour.
 */
const sendPasswordResetEmail = async (email, username, token) => {
  const link = `${process.env.APP_URL}/reset-password?token=${token}`
  await transporter.sendMail({
    from:    `"Kura Kani" <${process.env.SMTP_USER}>`,
    to:      email,
    subject: 'Reset your Kura Kani password',
    html: `
      <div style="font-family:Inter,sans-serif;max-width:480px;margin:0 auto;padding:32px">
        <h2 style="color:#1D9E75">Password Reset</h2>
        <p>Hi ${username}, click below to reset your password.</p>
        <a href="${link}"
           style="display:inline-block;background:#1D9E75;color:white;padding:12px 24px;
                  border-radius:8px;text-decoration:none;font-weight:600;margin:16px 0">
          Reset Password
        </a>
        <p style="color:#999;font-size:13px">
          This link expires in 1 hour.<br>
          If you didn't request this, ignore this email.
        </p>
      </div>
    `,
  })
}

module.exports = { sendVerificationEmail, sendPasswordResetEmail }