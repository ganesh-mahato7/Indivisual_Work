const router = require('express').Router()
const { protect, adminOnly } = require('../middleware/authMiddleware')
const ctrl = require('../controllers/adminController')

router.use(protect, adminOnly)

router.get('/users',           ctrl.getAllUsers)
router.put('/users/:id/ban',   ctrl.toggleBan)
router.delete('/messages/:id', ctrl.deleteUserMessage)

module.exports = router