import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { X, Loader2, AlertTriangle } from 'lucide-react'
import { cn } from '../utils'
import { useStudio } from '../StudioContext'

/* ---------- Buttons ---------- */
const variants = {
  primary: 'bg-ink text-white border border-ink hover:bg-neutral-800',
  secondary: 'bg-white text-ink border border-neutral-300 hover:border-ink',
  danger: 'bg-white text-red-600 border border-neutral-300 hover:border-red-300 hover:bg-red-50',
  ghost: 'border border-transparent text-neutral-600 hover:bg-neutral-100 hover:text-ink',
  light: 'bg-white text-ink border border-white hover:bg-neutral-200',
  outlineLight: 'border border-white/40 text-white hover:border-white hover:bg-white/10',
}

export function Button({ variant = 'primary', loading, disabled, className, children, ...props }) {
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  )
}

/* ---------- Form controls ---------- */
const control =
  'w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none transition placeholder:text-neutral-400 focus:border-ink focus:ring-1 focus:ring-ink'

export function Field({ label, hint, children }) {
  return (
    <label className="block">
      {label && <span className="mb-1 block text-xs font-medium text-neutral-700">{label}</span>}
      {children}
      {hint && <span className="mt-1 block text-xs text-neutral-400">{hint}</span>}
    </label>
  )
}

export function Input({ label, hint, className, ...props }) {
  return (
    <Field label={label} hint={hint}>
      <input className={cn(control, className)} {...props} />
    </Field>
  )
}

export function Select({ label, hint, className, children, ...props }) {
  return (
    <Field label={label} hint={hint}>
      <select className={cn(control, className)} {...props}>
        {children}
      </select>
    </Field>
  )
}

export function Textarea({ label, hint, className, ...props }) {
  return (
    <Field label={label} hint={hint}>
      <textarea rows={3} className={cn(control, className)} {...props} />
    </Field>
  )
}

/* ---------- Display ---------- */
const tones = {
  neutral: 'bg-neutral-100 text-neutral-700 border-neutral-200',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  danger: 'bg-red-50 text-red-700 border-red-200',
  dark: 'bg-ink text-white border-ink',
}

export function Badge({ tone = 'neutral', className, children }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium',
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  )
}

export function Panel({ className, children }) {
  return (
    <div className={cn('rounded-xl border border-neutral-200 bg-white/95 backdrop-blur', className)}>
      {children}
    </div>
  )
}

export function StatCard({ label, value, sub }) {
  return (
    <div className="p-4">
      <p className="text-xs text-neutral-500">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-neutral-400">{sub}</p>}
    </div>
  )
}

export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h2 className="font-display text-2xl font-semibold sm:text-3xl">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-neutral-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function EmptyState({ title, text, action }) {
  return (
    <div className="rounded-xl border border-dashed border-neutral-300 bg-white/60 px-6 py-12 text-center">
      <p className="font-display text-lg font-semibold">{title}</p>
      {text && <p className="mx-auto mt-1 max-w-sm text-sm text-neutral-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

// Temporary body for pages that are built in later phases
export function Stub({ title }) {
  return (
    <>
      <PageHeader title={title} />
      <EmptyState title={`${title} is coming next`} text="This page will be built in a later phase." />
    </>
  )
}

export function Loading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper">
      <Loader2 className="h-6 w-6 animate-spin text-neutral-400" />
    </div>
  )
}

/* ---------- Modal ---------- */
export function Modal({ open, onClose, title, children, size = 'md' }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null
  const width = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-2xl', xl: 'max-w-4xl' }[size]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className={cn('relative max-h-[90vh] w-full overflow-y-auto rounded-xl bg-white p-5 shadow-2xl', width)}>
        <div className="mb-4 flex items-center justify-between border-b border-neutral-100 pb-3">
          <h3 className="font-display text-lg font-semibold">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

/* ---------- Toast (call toast('Saved') from anywhere) ---------- */
export const toast = (message, type = 'success') =>
  window.dispatchEvent(new CustomEvent('app-toast', { detail: { message, type } }))

export function Toaster() {
  const [t, setT] = useState(null)
  useEffect(() => {
    let timer
    const onToast = (e) => {
      setT(e.detail)
      clearTimeout(timer)
      timer = setTimeout(() => setT(null), 3000)
    }
    window.addEventListener('app-toast', onToast)
    return () => {
      window.removeEventListener('app-toast', onToast)
      clearTimeout(timer)
    }
  }, [])

  if (!t) return null
  return (
    <div
      role="status"
      className={cn(
        'fixed bottom-20 right-5 z-[70] rounded-lg px-4 py-2.5 text-sm text-white shadow-lg lg:bottom-5',
        t.type === 'error' ? 'bg-red-600' : 'bg-ink'
      )}
    >
      {t.message}
    </div>
  )
}

/* ---------- Studio branding ---------- */
export function StudioMark({ size = 32, dark = false }) {
  const { name, logo } = useStudio()
  if (logo)
    return <img src={logo} alt={name} style={{ width: size, height: size }} className="shrink-0 rounded-full object-cover" />
  return (
    <div
      style={{ width: size, height: size, fontSize: size * 0.45 }}
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full font-display font-bold',
        dark ? 'bg-white text-ink' : 'bg-ink text-white'
      )}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  )
}

export function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  )
}

// Split screen used by Login and Signup
export function AuthShell({ title, subtitle, children, footer }) {
  const { name } = useStudio()
  return (
    <div className="flex min-h-screen">
      <div className="grain dark-surface relative hidden flex-col justify-between bg-ink p-12 text-white lg:flex lg:w-1/2">
        <Link to="/" className="flex items-center gap-3">
          <StudioMark size={36} dark />
        </Link>
        <div>
          <h1 className="font-display text-5xl font-bold leading-tight">{name}</h1>
          <p className="mt-3 max-w-xs text-neutral-400">
            Clients, events, invoices and your crew, kept in one place.
          </p>
        </div>
        <p className="text-xs text-neutral-500">Studio management system</p>
      </div>

      <div className="flex w-full items-center justify-center bg-white p-6 sm:p-12 lg:w-1/2">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center">
            <div className="mb-4 flex justify-center lg:hidden">
              <StudioMark size={56} />
            </div>
            <h2 className="font-display text-3xl font-bold">{title}</h2>
            <p className="mt-1 text-sm text-neutral-500">{subtitle}</p>
          </div>
          {children}
          {footer && <div className="mt-6 text-center text-sm text-neutral-500">{footer}</div>}
        </div>
      </div>
    </div>
  )
}

export function ErrorBox({ children }) {
  if (!children) return null
  return (
    <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-center text-xs text-red-600">
      {children}
    </div>
  )
}

// Shown by main.jsx when the .env file is missing or incomplete
export function SetupError({ missing }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper p-6">
      <div className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-6">
        <AlertTriangle className="h-6 w-6 text-amber-600" />
        <h1 className="mt-3 font-display text-xl font-semibold">Firebase is not configured</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Add these variables to your <code>.env</code> file (or your hosting dashboard), then restart or redeploy:
        </p>
        <ul className="mt-3 space-y-1 rounded-lg bg-neutral-100 p-3 font-mono text-xs">
          {missing.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}