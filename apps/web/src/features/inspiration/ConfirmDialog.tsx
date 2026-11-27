import { AlertTriangle, X } from 'lucide-react'

interface Props {
  title: string
  message: string
  confirmLabel?: string
  onConfirm: () => void
  onCancel: () => void
}

/** Styled confirmation modal replacing native window.confirm */
export function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Delete',
  onConfirm,
  onCancel,
}: Props) {
  return (
    <div
      className="dialog-backdrop"
      onClick={(e) => {
        e.stopPropagation()
        onCancel()
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="dialog" style={{ maxWidth: '400px' }} onClick={(e) => e.stopPropagation()}>
        <div className="dialog-header">
          <h2 id="confirm-dialog-title" className="dialog-title">
            <AlertTriangle size={18} style={{ color: 'var(--red)' }} />
            {title}
          </h2>
          <button type="button" className="dialog-close" onClick={onCancel} aria-label="Close dialog">
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: '14px 24px 22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-2)', lineHeight: 1.5 }}>{message}</p>

          <div className="dialog-footer" style={{ paddingTop: '12px', marginTop: 0 }}>
            <button type="button" className="btn btn--sm btn--ghost" onClick={onCancel}>
              Cancel
            </button>
            <button type="button" className="btn btn--sm btn--danger" onClick={onConfirm} autoFocus>
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
