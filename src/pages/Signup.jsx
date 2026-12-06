import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import { useStudio } from '../StudioContext'
import { authErrorMessage } from '../utils'
import { AuthShell, Button, ErrorBox, GoogleIcon, Input } from '../components/ui'

// Only the very first signup works: it creates the studio and makes that person the owner.
export default function Signup() {
  const { user, isStaff, registerEmail, loginWithGoogle, claimStudio } = useAuth()
  const { hasOwner } = useStudio()
  const [form, setForm] = useState({ studioName: '', email: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  if (isStaff) return <Navigate to="/dashboard" replace />

  if (hasOwner && !busy) {
    return (
      <AuthShell
        title="Registration is closed"
        subtitle="This studio already has an owner account"
        footer={<Link to="/login" className="font-medium text-ink underline">Go to sign in</Link>}
      >
        <p className="text-center text-sm text-neutral-600">
          To join the team, ask the studio owner to add your email in Settings.
        </p>
      </AuthShell>
    )
  }

  async function finish(createAccount) {
    setError('')
    if (!form.studioName.trim()) return setError('Enter your studio name first.')
    setBusy(true)
    try {
      if (!user) await createAccount() // skip if the account was already created on an earlier try
      await claimStudio(form.studioName.trim())
      // on success the staff listener flips isStaff and we redirect; keep the spinner until then
    } catch (e) {
      console.error(e)
      setError(authErrorMessage(e.code))
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Set up your studio"
      subtitle="Create the owner account for this studio"
      footer={<>Already set up? <Link to="/login" className="font-medium text-ink underline">Sign in</Link></>}
    >
      <ErrorBox>{error}</ErrorBox>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          finish(() => registerEmail(form.email.trim(), form.password))
        }}
      >
        <Input label="Studio name" required value={form.studioName} onChange={set('studioName')}
          placeholder="Memories Photography" />
        <Input label="Email" type="email" required autoComplete="email" value={form.email}
          onChange={set('email')} placeholder="you@studio.com" />
        <Input label="Password" type="password" required minLength={6} autoComplete="new-password"
          value={form.password} onChange={set('password')} hint="At least 6 characters" />
        <Button type="submit" loading={busy} className="w-full py-2.5">Create studio</Button>
      </form>

      <div className="my-6 flex items-center gap-3 text-xs text-neutral-400">
        <span className="h-px flex-1 bg-neutral-200" /> or <span className="h-px flex-1 bg-neutral-200" />
      </div>

      <Button variant="secondary" className="w-full py-2.5" disabled={busy} onClick={() => finish(loginWithGoogle)}>
        <GoogleIcon /> Create with Google
      </Button>
    </AuthShell>
  )
}