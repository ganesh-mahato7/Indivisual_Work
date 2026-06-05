import { FiTrash2, FiCopy } from 'react-icons/fi'
import { MdDeleteForever } from 'react-icons/md'

export default function ContextMenu({
  x, y, message, userId,
  onDeleteMe, onDeleteAll, onCopy,
}) {
  const isOwn = message.sender?.id === userId

  return (
    <div
      className="context-menu"
      style={{ top: y, left: x }}
      onClick={e => e.stopPropagation()}
    >
      {isOwn && !message.is_deleted && <>
        <button
          className="context-menu-item"
          style={{ color: 'var(--text-primary)' }}
          onClick={onDeleteMe}
        >
          <FiTrash2 size={14} /> Delete for me
        </button>
        <button
          className="context-menu-item"
          style={{ color: 'var(--danger)' }}
          onClick={onDeleteAll}
        >
          <MdDeleteForever size={15} /> Delete for everyone
        </button>
        <div className="context-menu-divider" />
      </>}
      <button
        className="context-menu-item"
        style={{ color: 'var(--text-primary)' }}
        onClick={onCopy}
      >
        <FiCopy size={14} /> Copy text
      </button>
    </div>
  )
}