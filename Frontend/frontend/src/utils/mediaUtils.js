import { useState, useEffect } from 'react'

/**
 * Returns a Promise that resolves to the media URL.
 * If it's already a full URL, resolves immediately.
 * If it's a Cloudinary public_id, fetch a signed URL from your backend.
 */
export async function getSignedUrl(path) {
  if (!path) return null

  // Already a full URL — use as-is
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path
  }

  // It's a Cloudinary public_id — ask your backend to sign it
  const res = await fetch(`/api/media/signed-url?public_id=${encodeURIComponent(path)}`, {
    credentials: 'include',
  })
  if (!res.ok) throw new Error('Failed to get signed URL')
  const data = await res.json()
  return data.url
}

/**
 * Hook version for components that just need the resolved URL as state.
 */
export function useSignedUrl(path) {
  const [url, setUrl] = useState(null)

  useEffect(() => {
    if (!path) return
    getSignedUrl(path).then(setUrl).catch(() => setUrl(path))
  }, [path])

  return url
}