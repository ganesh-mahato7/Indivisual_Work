const multer = require('multer')
const { uploadToCloudinary } = require('../config/cloudinary')

const MAX_SIZE = 10 * 1024 * 1024
const storage  = multer.memoryStorage()

const imageFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) return cb(null, true)
  cb(new Error('Only image files are allowed'), false)
}

const mediaFilter = (req, file, cb) => {
  const allowed = [
    // Images
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    // Documents
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    // Spreadsheets
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    // Presentations
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    // Text
    'text/plain',
    // Archives
    'application/zip',
    'application/x-zip-compressed',
    'application/x-rar-compressed',
    'application/x-7z-compressed',
  ]
  if (allowed.includes(file.mimetype)) return cb(null, true)
  cb(new Error(`File type not allowed: ${file.mimetype}`), false)
}

const _avatarParser = multer({
  storage,
  limits:     { fileSize: MAX_SIZE },
  fileFilter: imageFilter,
}).single('avatar')

const _mediaParser = multer({
  storage,
  limits:     { fileSize: MAX_SIZE },
  fileFilter: mediaFilter,
}).single('media')

const uploadAvatar = (req, res, next) => {
  _avatarParser(req, res, async (err) => {
    if (err) return res.status(400).json({ message: err.message })
    if (!req.file) return next()
    try {
      const result = await uploadToCloudinary(req.file.buffer, {
        folder:          'kura-kani/avatars',
        resource_type:   'image',
        type:            'private',
        transformation:  [{ width: 300, height: 300, crop: 'fill', quality: 'auto' }],
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
      })
      req.file.path       = result.secure_url
      req.file.cloudinary = result
      next()
    } catch (e) {
      console.error('Cloudinary avatar error:', e.message)
      if (e.message?.toLowerCase().includes('timeout')) {
        return res.status(504).json({ message: 'Upload timed out. Check your internet connection and try again.' })
      }
      res.status(500).json({ message: 'File upload failed' })
    }
  })
}

const uploadMedia = (req, res, next) => {
  _mediaParser(req, res, async (err) => {
    if (err) return res.status(400).json({ message: err.message })
    if (!req.file) return next()

    const isImage = req.file.mimetype.startsWith('image/')

    const originalName   = req.file.originalname || 'file'
    const nameWithoutExt = originalName
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
    const publicId = `${Date.now()}_${nameWithoutExt}`

    try {
      const result = await uploadToCloudinary(req.file.buffer, {
        folder:        'kura-kani/media',
        resource_type: isImage ? 'image' : 'raw',
        type:          'private',
        public_id:     publicId,
        // allowed_formats only for images — raw type rejects it for docs/archives
        ...(isImage && { allowed_formats: ['jpg', 'jpeg', 'png', 'gif', 'webp'] }),
      })

      req.file.path       = result.secure_url
      req.file.isImage    = isImage
      req.file.mimeType   = req.file.mimetype
      req.file.cloudinary = result
      next()
    } catch (e) {
      console.error('Cloudinary media error:', e.message)
      if (e.message?.toLowerCase().includes('timeout')) {
        return res.status(504).json({ message: 'Upload timed out. Check your internet connection and try again.' })
      }
      res.status(500).json({ message: 'File upload failed' })
    }
  })
}

module.exports = { uploadAvatar, uploadMedia }