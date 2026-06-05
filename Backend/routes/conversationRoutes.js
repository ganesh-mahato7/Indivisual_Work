const router = require('express').Router()
const { protect } = require('../middleware/authMiddleware')
const { uploadAvatar } = require('../middleware/uploadMiddleware')
const ctrl = require('../controllers/conversationController')

router.get('/',                              protect, ctrl.getConversations)
router.post('/',                             protect, ctrl.createConversation)
router.post('/group',                        protect, uploadAvatar, ctrl.createGroup)
router.get('/group/:id/members',             protect, ctrl.getGroupMembers)
router.put('/group/:id',                     protect, uploadAvatar, ctrl.updateGroup)
router.post('/group/:id/members',            protect, ctrl.addGroupMember)
router.delete('/group/:id/members/:uid',     protect, ctrl.removeGroupMember)
router.delete('/group/:id/leave',            protect, ctrl.leaveGroup)

module.exports = router