import { useState } from 'react'
import { BsCheck, BsCheckAll } from 'react-icons/bs'
import { formatTime } from '../utils/formatDate'
import { AvatarWithDot } from './Sidebar'

export default function MessageBubble({ msg, isOut, showSenderName, onContextMenu }) {
  const allSeen = msg.receipts?.length > 0 &&
    msg.receipts.every(r => r.status === 'seen')

  const [viewingImage, setViewingImage] = useState(false)

  const isImageMsg    = !!msg.media_url && msg.media_type === 'image' && !msg.is_deleted
  const isDocumentMsg = !!msg.media_url && msg.media_type === 'document' && !msg.is_deleted

  const fileName = msg.media_name || ''
  const fileExt  = fileName.split('.').pop().toLowerCase()

  /**
   * File icon based on extension.
   */
  const fileIcon = (() => {
    if (['pdf'].includes(fileExt))                return '📕'
    if (['doc', 'docx'].includes(fileExt))        return '📘'
    if (['xls', 'xlsx'].includes(fileExt))        return '📗'
    if (['ppt', 'pptx'].includes(fileExt))        return '📙'
    if (['txt'].includes(fileExt))                return '📄'
    if (['zip', 'rar', '7z'].includes(fileExt))   return '🗜️'
    return '📄'
  })()

  /**
   * Human-readable file type label.
   */
  const fileLabel = (() => {
    if (fileExt === 'pdf')              return 'PDF Document'
    if (['doc','docx'].includes(fileExt)) return 'Word Document'
    if (['xls','xlsx'].includes(fileExt)) return 'Excel Spreadsheet'
    if (['ppt','pptx'].includes(fileExt)) return 'PowerPoint Presentation'
    if (fileExt === 'txt')              return 'Text File'
    if (['zip','rar','7z'].includes(fileExt)) return 'Archive'
    return 'File'
  })()

  /**
   * Whether this file type can be previewed in Google Docs Viewer.
   * Supported: pdf, doc, docx, xls, xlsx, ppt, pptx, txt
   */
  const canPreviewInGoogleDocs = [
    'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt'
  ].includes(fileExt)

  /**
   * Open the document:
   * - PDFs: fetch as blob and open with correct Content-Type so the
   *   browser renders them in its built-in PDF viewer (no download).
   * - Word/Excel/PPT/txt: open in Google Docs Viewer in a new tab,
   *   which renders them without downloading. Browser can't render
   *   Office formats natively, so Google Docs Viewer is the best option.
   * - Archives/unknown: direct download (no viewer available).
   */
  const openDocument = async (e) => {
    e.preventDefault()

    if (fileExt === 'pdf') {
      // Fetch and open as typed blob so browser renders in PDF viewer
      try {
        const response = await fetch(msg.media_url)
        if (!response.ok) throw new Error('Fetch failed')
        const blob    = await response.blob()
        const blobUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }))
        window.open(blobUrl, '_blank')
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60000)
      } catch {
        window.open(msg.media_url, '_blank')
      }
      return
    }

    if (canPreviewInGoogleDocs) {
      // Google Docs Viewer renders Word, Excel, PPT, txt in the browser
      const encodedUrl = encodeURIComponent(msg.media_url)
      window.open(
        `https://docs.google.com/viewer?url=${encodedUrl}&embedded=false`,
        '_blank'
      )
      return
    }

    // Fallback for archives and unknown types — just open the link
    window.open(msg.media_url, '_blank')
  }

  return (
    <>
      <div className={`msg-row ${isOut ? 'out' : 'in'}`} onContextMenu={onContextMenu}>
        {!isOut && (
          <AvatarWithDot
            name={msg.sender?.username}
            src={msg.sender?.avatar_url}
            size="sm"
          />
        )}

        <div
          className={`msg-bubble ${isOut ? 'out' : 'in'} ${msg.is_deleted ? 'deleted' : ''}`}
          style={{
            padding:  isImageMsg ? '4px' : undefined,
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {showSenderName && !isOut && (
            <div
              className="msg-sender"
              style={isImageMsg ? { padding: '4px 6px 2px', margin: 0 } : {}}
            >
              {msg.sender?.username}
            </div>
          )}

          {/* ── Deleted ── */}
          {msg.is_deleted && (
            <span style={{ fontSize: '13px', opacity: 0.7, fontStyle: 'italic' }}>
              Message deleted
            </span>
          )}

          {/* ── Image message ── */}
          {isImageMsg && (
            <div
              style={{ cursor: 'pointer', position: 'relative' }}
              onClick={() => setViewingImage(true)}
              title="Click to view full size"
            >
              <img
                src={msg.media_url}
                alt="media"
                style={{
                  display:      'block',
                  width:        '200px',
                  height:       '200px',
                  objectFit:    'cover',
                  borderRadius: '10px',
                  transition:   'opacity 0.15s',
                }}
                onMouseEnter={e => e.target.style.opacity = '0.85'}
                onMouseLeave={e => e.target.style.opacity = '1'}
                onError={e => { e.target.style.display = 'none' }}
              />
              {/* Time overlay on image */}
              <div style={{
                position:     'absolute',
                bottom:       '6px',
                right:        '8px',
                background:   'rgba(0,0,0,0.5)',
                borderRadius: '10px',
                padding:      '2px 7px',
                display:      'flex',
                alignItems:   'center',
                gap:          '4px',
              }}>
                <span style={{ fontSize: '10px', color: 'white' }}>
                  {formatTime(msg.created_at)}
                </span>
                {isOut && (
                  <span style={{ display: 'flex', alignItems: 'center' }}>
                    {allSeen
                      ? <BsCheckAll size={13} color="white" />
                      : <BsCheck    size={13} color="white" />
                    }
                  </span>
                )}
              </div>
            </div>
          )}

          {/* ── Document message ── */}
          {isDocumentMsg && (
            <a
              href={msg.media_url}
              onClick={openDocument}
              target="_blank"
              rel="noreferrer"
              style={{
                color:          'inherit',
                textDecoration: 'none',
                display:        'flex',
                alignItems:     'center',
                gap:            '10px',
                padding:        '6px 4px',
                minWidth:       '160px',
                cursor:         'pointer',
              }}
            >
              {/* File icon */}
              <div style={{
                width:          '42px',
                height:         '42px',
                borderRadius:   '10px',
                background:     isOut ? 'rgba(255,255,255,0.2)' : 'var(--bg-elevated)',
                display:        'flex',
                alignItems:     'center',
                justifyContent: 'center',
                flexShrink:     0,
                fontSize:       '22px',
              }}>
                {fileIcon}
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{
                  fontSize:     '13px',
                  fontWeight:   500,
                  color:        isOut ? 'white' : 'var(--text-primary)',
                  overflow:     'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace:   'nowrap',
                }}>
                  {fileName || 'File'}
                </div>
                <div style={{
                  fontSize:  '11px',
                  color:     isOut ? 'rgba(255,255,255,0.6)' : 'var(--text-muted)',
                  marginTop: '2px',
                }}>
                  {fileLabel} · {canPreviewInGoogleDocs ? 'Tap to open' : 'Tap to download'}
                </div>
              </div>

              {/* Arrow icon */}
              <div style={{
                flexShrink: 0,
                color:      isOut ? 'rgba(255,255,255,0.7)' : 'var(--text-muted)',
                fontSize:   '16px',
              }}>
                {canPreviewInGoogleDocs ? '↗' : '↓'}
              </div>
            </a>
          )}

          {/* ── Text message ── */}
          {!msg.is_deleted && !isImageMsg && !isDocumentMsg && (
            <span style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</span>
          )}

          {/* ── Meta (time + ticks) — only for non-image messages ── */}
          {!msg.is_deleted && !isImageMsg && (
            <div className="msg-meta">
              <span className="msg-time">{formatTime(msg.created_at)}</span>
              {isOut && (
                <span className="msg-ticks">
                  {allSeen
                    ? <BsCheckAll size={14} color="rgba(255,255,255,0.9)" />
                    : <BsCheck    size={14} color="rgba(255,255,255,0.6)" />
                  }
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/*
        ── Full-screen image viewer ──
      */}
      {viewingImage && (
        <div style={{
          position:      'fixed',
          inset:         0,
          zIndex:        999,
          background:    'rgba(0,0,0,0.95)',
          display:       'flex',
          flexDirection: 'column',
          animation:     'fadeIn 0.15s ease',
        }}>
          {/* Viewer topbar */}
          <div style={{
            height:         '56px',
            padding:        '0 16px',
            display:        'flex',
            alignItems:     'center',
            justifyContent: 'space-between',
            background:     'rgba(0,0,0,0.6)',
            flexShrink:     0,
          }}>
            <button
              onClick={() => setViewingImage(false)}
              style={{
                background:   'none',
                border:       'none',
                cursor:       'pointer',
                color:        'white',
                display:      'flex',
                alignItems:   'center',
                gap:          '8px',
                fontSize:     '14px',
                fontWeight:   500,
                padding:      '6px 10px',
                borderRadius: '8px',
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
              onMouseLeave={e => e.currentTarget.style.background = 'none'}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2.5"
                strokeLinecap="round" strokeLinejoin="round">
                <line x1="19" y1="12" x2="5" y2="12" />
                <polyline points="12 19 5 12 12 5" />
              </svg>
              Back
            </button>

            <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: '13px' }}>
              {formatTime(msg.created_at)}
            </span>

            {/* Download button */}
            <a
              href={msg.media_url}
              download={fileName || true}
              target="_blank"
              rel="noreferrer"
              style={{
                background:     'rgba(255,255,255,0.1)',
                border:         '1px solid rgba(255,255,255,0.2)',
                borderRadius:   '8px',
                padding:        '6px 14px',
                color:          'white',
                fontSize:       '13px',
                fontWeight:     500,
                textDecoration: 'none',
                display:        'flex',
                alignItems:     'center',
                gap:            '6px',
              }}
            >
              ↓ Download
            </a>
          </div>

          {/* Image */}
          <div
            style={{
              flex:           1,
              display:        'flex',
              alignItems:     'center',
              justifyContent: 'center',
              padding:        '20px',
              overflow:       'auto',
            }}
            onClick={() => setViewingImage(false)}
          >
            <img
              src={msg.media_url}
              alt="Full size"
              style={{
                maxWidth:     '100%',
                maxHeight:    '100%',
                objectFit:    'contain',
                borderRadius: '8px',
                boxShadow:    '0 0 60px rgba(0,0,0,0.5)',
              }}
              onClick={e => e.stopPropagation()}
            />
          </div>
        </div>
      )}
    </>
  )
}