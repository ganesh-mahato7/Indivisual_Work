import { useEffect, useRef } from 'react'
import { FiTrash2, FiCopy } from 'react-icons/fi'
import { MdDeleteForever } from 'react-icons/md'

export default function ContextMenu({
  x, y, message, userId,
  onDeleteMe, onDeleteAll, onCopy,
}) {
  const isOwn   = message.sender?.id === userId
  const menuRef = useRef(null)

  /**
   * Smart positioning — keep menu inside viewport.
   *
   * Problem: if user right-clicks near bottom or right edge,
   * the menu renders off-screen.
   *
   * Fix: after mount, measure menu dimensions and adjust
   * position so it never goes outside the viewport bounds.
   */
  useEffect(() => {
    const menu = menuRef.current
    if (!menu) return

    const rect      = menu.getBoundingClientRect()
    const vpWidth   = window.innerWidth
    const vpHeight  = window.innerHeight
    const padding   = 8 // px gap from viewport edge

    let adjustedX = x
    let adjustedY = y

    // Prevent overflow on right edge
    if (x + rect.width + padding > vpWidth) {
      adjustedX = vpWidth - rect.width - padding
    }

    // Prevent overflow on bottom edge
    if (y + rect.height + padding > vpHeight) {
      adjustedY = vpHeight - rect.height - padding
    }

    // Prevent going off left edge
    if (adjustedX < padding) adjustedX = padding

    // Prevent going off top edge
    if (adjustedY < padding) adjustedY = padding

    menu.style.left = `${adjustedX}px`
    menu.style.top  = `${adjustedY}px`
  }, [x, y])

  return (
    <div
      ref={menuRef}
      className="context-menu"
      style={{
        top:      y,   // Initial position — adjusted by useEffect
        left:     x,
        position: 'fixed',
        zIndex:   1000,
      }}
      onClick={e => e.stopPropagation()}
    >
      {isOwn && !message.is_deleted && <>
        <button
          className="context-menu-item"
          style={{ color: 'var(--text-primary)' }}
          onClick={onDeleteMe}
        >
          <FiTrash2 size={14} />
          <span>Delete for me</span>
        </button>
        <button
          className="context-menu-item"
          style={{ color: 'var(--danger)' }}
          onClick={onDeleteAll}
        >
          <MdDeleteForever size={15} />
          <span>Delete for everyone</span>
        </button>
        <div className="context-menu-divider" />
      </>}
      <button
        className="context-menu-item"
        style={{ color: 'var(--text-primary)' }}
        onClick={onCopy}
      >
        <FiCopy size={14} />
        <span>Copy text</span>
      </button>
    </div>
  )
}