const multer = require('multer')
const { uploadToCloudinary } = require('../config/cloudinary')

const MAX_SIZE = 10 * 1024 * 1024 // 10MB
const storage  = multer.memoryStorage()

const imageFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) return cb(null, true)
  cb(new Error('Only image files are allowed'), false)
}

const mediaFilter = (req, file, cb) => {
  const allowed = [
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'application/pdf', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ]
  if (allowed.includes(file.mimetype)) return cb(null, true)
  cb(new Error('File type not allowed'), false)
}

const _avatarParser = multer({ storage, limits: { fileSize: MAX_SIZE }, fileFilter: imageFilter }).single('avatar')
const _mediaParser  = multer({ storage, limits: { fileSize: MAX_SIZE }, fileFilter: mediaFilter }).single('media')

const uploadAvatar = (req, res, next) => {
  _avatarParser(req, res, async (err) => {
    if (err) return res.status(400).json({ message: err.message })
    if (!req.file) return next()
    try {
      const result  = await uploadToCloudinary(req.file.buffer, {
        folder:           'kura-kani/avatars',
        transformation:   [{ width: 300, height: 300, crop: 'fill' }],
        allowed_formats:  ['jpg', 'jpeg', 'png', 'webp'],
      })
      req.file.path      = result.secure_url
      req.file.cloudinary = result
      next()
    } catch (e) {
      console.error('Cloudinary avatar error:', e.message)
      res.status(500).json({ message: 'File upload failed' })
    }
  })
}

const uploadMedia = (req, res, next) => {
  _mediaParser(req, res, async (err) => {
    if (err) return res.status(400).json({ message: err.message })
    if (!req.file) return next()
    try {
      const isImage = req.file.mimetype.startsWith('image/')
      const result  = await uploadToCloudinary(req.file.buffer, {
        folder:          'kura-kani/media',
        resource_type:   isImage ? 'image' : 'raw',
        allowed_formats: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'pdf', 'doc', 'docx'],
      })
      req.file.path       = result.secure_url
      req.file.cloudinary = result
      req.file.isImage    = isImage
      next()
    } catch (e) {
      console.error('Cloudinary media error:', e.message)
      res.status(500).json({ message: 'File upload failed' })
    }
  })
}

module.exports = { uploadAvatar, uploadMedia }