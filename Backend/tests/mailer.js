// Manual mock of config/mailer.js — no real SMTP call ever happens in tests.
module.exports = {
  sendVerificationEmail: jest.fn().mockResolvedValue(true),
  sendPasswordResetEmail: jest.fn().mockResolvedValue(true),
}