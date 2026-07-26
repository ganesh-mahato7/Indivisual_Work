const router = require('express').Router()
const { protect } = require('../middleware/authMiddleware')
const { uploadAvatar } = require('../middleware/uploadMiddleware')
const ctrl = require('../controllers/userController')

// All routes require valid JWT
router.get('/search',                  protect, ctrl.searchUsers)
router.get('/friends',                 protect, ctrl.getFriends)
router.get('/friends/pending',         protect, ctrl.getPendingRequests)
router.get('/friends/sent',            protect, ctrl.getSentRequests)
router.get('/friends/status/:userId',  protect, ctrl.getFriendshipStatus)
router.post('/friends/request',        protect, ctrl.sendFriendRequest)
router.put('/friends/:id/respond',     protect, ctrl.respondFriendRequest)
router.delete('/friends/:id',          protect, ctrl.removeFriend)
router.get('/:id',                     protect, ctrl.getProfile)
// uploadAvatar middleware runs before updateProfile — validates + uploads file
router.put('/me',                      protect, uploadAvatar, ctrl.updateProfile)

module.exports = router