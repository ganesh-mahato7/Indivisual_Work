const router = require('express').Router()
const { body } = require('express-validator')
const { register, login, refresh, logout } = require('../controllers/authController')

router.post('/register', [
  body('username').trim().isLength({ min: 3, max: 50 }).escape(),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
], register)

router.post('/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
], login)

router.post('/refresh', refresh)
router.post('/logout', logout)

module.exports = router