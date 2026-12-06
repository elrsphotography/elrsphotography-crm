import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import { useStudio } from '../StudioContext'
import { authErrorMessage } from '../utils'
import { AuthShell, Button, ErrorBox, GoogleIcon, Input } from '../components/ui'

export default function Login() {
  const { user, login, loginWithGoogle } = useAuth()
  const { hasOwner } = useStudio()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Signed in already: the protected route decides between dashboard and "no access"
  if (user) return <Navigate to="/dashboard" replace />

  async function run(action) {
    setError('')
    setBusy(true)
    try {
      await action()
    } catch (e) {
      console.error(e)
      setError(authErrorMessage(e.code))
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to your studio dashboard"
      footer={
        <>
          {!hasOwner && (
            <p className="mb-2">
              New studio?{' '}
              <Link to="/signup" className="font-medium text-ink underline">
                Set it up here
              </Link>
            </p>
          )}
          <Link to="/" className="hover:text-ink">Back to home</Link>
        </>
      }
    >
      <ErrorBox>{error}</ErrorBox>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          run(() => login(email.trim(), password))
        }}
      >
        <Input label="Email" type="email" required autoComplete="email" value={email}
          onChange={(e) => setEmail(e.target.value)} placeholder="you@studio.com" />
        <Input label="Password" type="password" required autoComplete="current-password" value={password}
          onChange={(e) => setPassword(e.target.value)} placeholder="Your password" />
        <Button type="submit" loading={busy} className="w-full py-2.5">Sign in</Button>
      </form>

      <div className="my-6 flex items-center gap-3 text-xs text-neutral-400">
        <span className="h-px flex-1 bg-neutral-200" /> or <span className="h-px flex-1 bg-neutral-200" />
      </div>

      <Button variant="secondary" className="w-full py-2.5" disabled={busy} onClick={() => run(loginWithGoogle)}>
        <GoogleIcon /> Continue with Google
      </Button>
    </AuthShell>
  )
}