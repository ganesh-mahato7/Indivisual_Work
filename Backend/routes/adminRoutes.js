const router = require('express').Router()
const { protect, adminOnly } = require('../middleware/authMiddleware')
const ctrl = require('../controllers/adminController')

/**
 * Every admin route requires:
 * 1. protect     — valid JWT (proves identity)
 * 2. adminOnly   — is_admin = TRUE in DB
 *                  AND X-Admin-Secret header matches .env value
 *
 * An attacker who only breaches the DB gets is_admin = TRUE
 * but still fails the secret header check.
 *
 * An attacker who only gets the secret but no valid JWT
 * still fails the protect check.
 *
 * Both systems must be compromised simultaneously.
 */
router.use(protect, adminOnly)

router.get('/users',            ctrl.getAllUsers)
router.put('/users/:id/ban',    ctrl.toggleBan)
router.delete('/messages/:id',  ctrl.deleteUserMessage)
router.get('/audit',            ctrl.getAuditLog)

module.exports = router