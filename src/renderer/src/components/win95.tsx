// Small set of Windows 95 style building blocks.
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export function Button({
  className = '',
  variant,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'danger' }): JSX.Element {
  return <button type="button" className={`btn ${variant ? `btn-${variant}` : ''} ${className}`} {...props} />
}

export function GroupBox({ label, children, className = '' }: { label: ReactNode; children: ReactNode; className?: string }): JSX.Element {
  return (
    <section className={`groupbox ${className}`}>
      <h3 className="groupbox-title">{label}</h3>
      {children}
    </section>
  )
}

export function ProgressBar({ value, indeterminate }: { value?: number; indeterminate?: boolean }): JSX.Element {
  const pct = Math.max(0, Math.min(100, value ?? 0))
  return (
    <div className="progress sunken" role="progressbar" aria-valuenow={indeterminate ? undefined : pct}>
      <div className={`progress-fill ${indeterminate ? 'indeterminate' : ''}`} style={indeterminate ? undefined : { width: `${pct}%` }} />
    </div>
  )
}

export function TitleButton({
  label,
  onClick,
  children,
  disabled
}: {
  label: string
  onClick: () => void
  children: ReactNode
  disabled?: boolean
}): JSX.Element {
  return (
    <button type="button" className="title-btn" aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}

interface DialogProps {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  width?: number
  icon?: ReactNode
  /** While busy the dialog cannot be closed. */
  busy?: boolean
}

export function Dialog({ title, onClose, children, footer, width = 420, icon, busy }: DialogProps): JSX.Element {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const first = ref.current?.querySelector<HTMLElement>('[autofocus], input, select, textarea, .btn-primary, button:not(.title-btn)')
    first?.focus()
    return () => previous?.focus?.()
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      // Only the top-most dialog reacts.
      const dialogs = document.querySelectorAll('.dialog')
      if (dialogs[dialogs.length - 1] === ref.current) {
        e.stopPropagation()
        if (!busy) onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, busy])

  return createPortal(
    <div className="dialog-backdrop">
      <div ref={ref} className="window dialog raised" style={{ width }} role="dialog" aria-modal="true" aria-label={title}>
        <div className="titlebar">
          {icon && <span className="titlebar-icon">{icon}</span>}
          <span className="titlebar-text">{title}</span>
          <div className="titlebar-buttons">
            <TitleButton label="Close" onClick={onClose} disabled={busy}>
              <CloseGlyph />
            </TitleButton>
          </div>
        </div>
        <div className={`dialog-body ${busy ? 'busy' : ''}`}>{children}</div>
        {footer && <div className="dialog-footer">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}

export type MessageKind = 'error' | 'warning' | 'info'

export function MessageBox({
  title,
  kind = 'info',
  children,
  onClose,
  onConfirm,
  confirmLabel = 'OK',
  danger
}: {
  title: string
  kind?: MessageKind
  children: ReactNode
  onClose: () => void
  onConfirm?: () => void
  confirmLabel?: string
  danger?: boolean
}): JSX.Element {
  return (
    <Dialog
      title={title}
      onClose={onClose}
      width={400}
      footer={
        onConfirm ? (
          <>
            <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
              {confirmLabel}
            </Button>
            <Button onClick={onClose}>Cancel</Button>
          </>
        ) : (
          <Button variant="primary" onClick={onClose}>
            OK
          </Button>
        )
      }
    >
      <div className="messagebox">
        <MessageIcon kind={kind} />
        <div className="messagebox-text">{children}</div>
      </div>
    </Dialog>
  )
}

/* ---------- Pixel icons ---------- */

const px = { shapeRendering: 'crispEdges' as const }

export function CloseGlyph(): JSX.Element {
  return (
    <svg width="8" height="7" viewBox="0 0 8 7" style={px} aria-hidden>
      <path fill="currentColor" d="M0 0h2v1h1v1h2V1h1V0h2v1H7v1H6v1H5v1h1v1h1v1h1v1H6V6H5V5H3v1H2v1H0V6h1V5h1V4h1V3H2V2H1V1H0z" />
    </svg>
  )
}

export function MinimizeGlyph(): JSX.Element {
  return (
    <svg width="8" height="7" viewBox="0 0 8 7" style={px} aria-hidden>
      <rect fill="currentColor" x="1" y="5" width="6" height="2" />
    </svg>
  )
}

export function MaximizeGlyph(): JSX.Element {
  return (
    <svg width="9" height="8" viewBox="0 0 9 8" style={px} aria-hidden>
      <path fill="currentColor" d="M0 0h9v8H0zM1 2v5h7V2z" />
    </svg>
  )
}

export function AppIcon({ size = 16 }: { size?: number }): JSX.Element {
  // A chunky game controller.
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" style={px} aria-hidden>
      <path fill="#1d1b2c" d="M3 4h10v1h1v1h1v6h-1v1h-3v-1h-1v-1H6v1H5v1H2v-1H1V6h1V5h1z" />
      <path fill="#f4f1ff" d="M3 5h10v1h1v5h-2v-1H4v1H2V6h1z" />
      <path fill="#5a4fcf" d="M4 7h1V6h1v1h1v1H6v1H5V8H4z" />
      <path fill="#e8676b" d="M11 6h1v1h-1zM12 7h1v1h-1z" />
      <path fill="#2f9e6b" d="M10 7h1v1h-1zM11 8h1v1h-1z" />
    </svg>
  )
}

function MessageIcon({ kind }: { kind: MessageKind }): JSX.Element {
  if (kind === 'error') {
    return (
      <svg width="32" height="32" viewBox="0 0 16 16" style={px} aria-hidden className="messagebox-icon">
        <path fill="#7a1f1b" d="M5 1h6v1h2v2h1v2h1v4h-1v2h-1v2h-2v1H5v-1H3v-2H2v-2H1V6h1V4h1V2h2z" />
        <path fill="#e5484d" d="M5 2h6v1h1v1h1v2h1v4h-1v2h-1v1h-1v1H5v-1H4v-1H3v-2H2V6h1V4h1V3h1z" />
        <path fill="#fff" d="M5 5h1v1h1v1h2V6h1V5h1v1h-1v1H9v2h1v1h1v1h-1v-1H9V9H7v1H6v1H5v-1h1V9h1V7H6V6H5z" />
      </svg>
    )
  }
  if (kind === 'warning') {
    return (
      <svg width="32" height="32" viewBox="0 0 16 16" style={px} aria-hidden className="messagebox-icon">
        <path fill="#1d1b2c" d="M7 1h2v2h1v2h1v2h1v2h1v2h1v2h1v2H1v-2h1v-2h1V9h1V7h1V5h1V3h1z" />
        <path fill="#f5c542" d="M7 3h2v2h1v2h1v2h1v2h1v2h1v1H2v-1h1v-2h1V9h1V7h1V5h1z" />
        <path fill="#1d1b2c" d="M7 5h2v5H7zM7 11h2v2H7z" />
      </svg>
    )
  }
  return (
    <svg width="32" height="32" viewBox="0 0 16 16" style={px} aria-hidden className="messagebox-icon">
      <path fill="#1d1b2c" d="M5 1h6v1h2v2h1v2h1v4h-1v2h-1v2h-2v1H5v-1H3v-2H2v-2H1V6h1V4h1V2h2z" />
      <path fill="#5a8dee" d="M5 2h6v1h1v1h1v2h1v4h-1v2h-1v1h-1v1H5v-1H4v-1H3v-2H2V6h1V4h1V3h1z" />
      <path fill="#fff" d="M7 4h2v2H7zM6 7h3v4h1v1H6v-1h1V8H6z" />
    </svg>
  )
}
