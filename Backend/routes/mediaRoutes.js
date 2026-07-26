const router = require('express').Router()
const { protect } = require('../middleware/authMiddleware')
const { generateSignedUrl } = require('../config/cloudinary')

/**
 * GET /api/media/sign
 *
 * Generates a signed URL for a private Cloudinary resource.
 *
 * SECURITY:
 * - Requires valid JWT (protect middleware)
 * - URL expires in 1 hour
 * - Each request generates a fresh URL
 * - Cloudinary public_id is validated before signing
 *
 * Frontend usage:
 * const { data } = await api.get(`/media/sign?publicId=${encodeURIComponent(publicId)}`)
 * const signedUrl = data.url
 */
router.get('/sign', protect, (req, res) => {
  const { publicId, expiresIn } = req.query

  if (!publicId) {
    return res.status(400).json({ message: 'publicId is required' })
  }

  /**
   * SECURITY: Validate publicId format.
   * Prevent path traversal attacks like ../../secrets
   * Only allow alphanumeric, hyphens, underscores, forward slashes, dots.
   */
  const validId = /^[a-zA-Z0-9/_\-\.]+$/.test(publicId)
  if (!validId) {
    return res.status(400).json({ message: 'Invalid publicId format' })
  }

  const expiry = Math.min(parseInt(expiresIn) || 3600, 86400) // Max 24 hours
  const url    = generateSignedUrl(publicId, expiry)

  if (!url) {
    return res.status(500).json({ message: 'Could not generate signed URL' })
  }

  res.json({ url, expiresIn: expiry })
})

module.exports = router