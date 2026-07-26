const router = require('express').Router()
const { protect } = require('../middleware/authMiddleware')
const { uploadMedia } = require('../middleware/uploadMiddleware')
const ctrl = require('../controllers/messageController')

router.get('/search',           protect, ctrl.searchMessages)
router.get('/:conversationId',  protect, ctrl.getMessages)
// uploadMedia validates + uploads file before sendMediaMessage runs
router.post('/media',           protect, uploadMedia, ctrl.sendMediaMessage)
router.delete('/:id',           protect, ctrl.deleteMessage)

module.exports = router