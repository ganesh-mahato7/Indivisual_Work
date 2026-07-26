require('dotenv').config()
const cloudinary   = require('cloudinary').v2
const { Readable } = require('stream')

/**
 * Configure Cloudinary.
 * Credentials stored in .env — never hardcoded.
 * Timeout set to 30s so uploads fail fast instead of hanging forever.
 */
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  timeout:    30000,
})

/**
 * Upload buffer to Cloudinary via readable stream.
 *
 * FIX: Removed forced `type: 'private'` override here.
 * The caller (uploadMiddleware) already sets the correct type.
 * Overriding it here caused a conflict that could cause Cloudinary
 * to reject the request with a timeout or error.
 *
 * FIX: Added a 30s manual timeout so if Cloudinary hangs
 * (e.g. network issue, blocked port), the promise rejects
 * cleanly instead of leaving the request hanging forever.
 *
 * SECURITY: Private delivery is enforced in uploadMiddleware
 * by passing `type: 'private'` in the options object.
 */
const uploadToCloudinary = (buffer, options) =>
  new Promise((resolve, reject) => {
    // Fail fast after 30 seconds instead of hanging forever
    const timeout = setTimeout(
      () => reject(new Error('Upload timeout — check your internet connection')),
      30000
    )

    const stream = cloudinary.uploader.upload_stream(
      options, // trust caller — do NOT override type here
      (error, result) => {
        clearTimeout(timeout)
        if (error) return reject(error)
        resolve(result)
      }
    )

    Readable.from(buffer).pipe(stream)
  })

/**
 * Generate a signed URL for private Cloudinary resources.
 *
 * WHY: Private files need a signed URL to be accessed.
 * The signature expires after `expiresIn` seconds (default 1 hour).
 * After expiry, the URL is useless — even if intercepted.
 *
 * This means:
 * - Attacker cannot share image links that work permanently
 * - Leaked URLs expire automatically
 * - Only authenticated users get fresh signed URLs
 *
 * @param {string} publicId  - Cloudinary public_id of the file
 * @param {number} expiresIn - Seconds until URL expires (default 3600 = 1hr)
 */
const generateSignedUrl = (publicId, expiresIn = 3600) => {
  if (!publicId) return null
  return cloudinary.url(publicId, {
    type:       'private',
    sign_url:   true,
    expires_at: Math.floor(Date.now() / 1000) + expiresIn,
    secure:     true, // Always HTTPS
  })
}

/**
 * Extract Cloudinary public_id from a stored URL or public_id string.
 * We store public_id in DB instead of full URL for flexibility.
 */
const extractPublicId = (urlOrId) => {
  if (!urlOrId) return null
  // If it's already a public_id (no http), return as-is
  if (!urlOrId.startsWith('http')) return urlOrId
  // Extract from Cloudinary URL
  const parts    = urlOrId.split('/')
  const filename = parts[parts.length - 1]
  const folder   = parts[parts.length - 2]
  return `${folder}/${filename.split('.')[0]}`
}

module.exports = { cloudinary, uploadToCloudinary, generateSignedUrl, extractPublicId }