const router = require('express').Router()
const { body } = require('express-validator')
const ctrl = require('../controllers/authController')

/**
 * Input validation rules using express-validator.
 * These run BEFORE the controller and reject bad input early.
 * .escape() prevents XSS by HTML-encoding special characters.
 * .normalizeEmail() lowercases and normalises the email format.
 */
router.post('/register', [
  body('username')
    .trim()
    .isLength({ min: 3, max: 50 }).withMessage('Username must be 3-50 characters')
    .escape(),
  body('email')
    .isEmail().withMessage('Valid email required')
    .normalizeEmail(),
  body('password')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
], ctrl.register)

router.post('/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty().withMessage('Password required'),
], ctrl.login)

router.post('/refresh',               ctrl.refresh)
router.post('/logout',                ctrl.logout)
router.get('/verify-email',           ctrl.verifyEmail)
router.post('/resend-verification',   ctrl.resendVerification)
router.post('/forgot-password',       ctrl.forgotPassword)
router.post('/reset-password',        ctrl.resetPassword)

module.exports = router