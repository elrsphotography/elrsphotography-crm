import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { useStudio } from './StudioContext'
import Layout from './components/Layout'
import { Button, Loading, Toaster } from './components/ui'
import Landing from './pages/Landing'
import Login from './pages/Login'
import Signup from './pages/Signup'
import Dashboard from './pages/Dashboard'
import Events from './pages/Events'
import Clients from './pages/Clients'
import Invoices from './pages/Invoices'
import Expenses from './pages/Expenses'
import Crew from './pages/Crew'
import Production from './pages/Production'
import Settings from './pages/Settings'

function NoAccess() {
  const { user, logout } = useAuth()
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper p-6">
      <div className="w-full max-w-sm rounded-xl border border-neutral-200 bg-white p-6 text-center">
        <h1 className="font-display text-xl font-semibold">No access to this studio</h1>
        <p className="mt-2 text-sm text-neutral-600">
          {user?.email} has not been added to this studio. Ask the studio owner to add you, then sign in again.
        </p>
        <Button className="mt-5 w-full" onClick={logout}>Log out</Button>
      </div>
    </div>
  )
}

// Every page after login lives behind this gate
function Protected() {
  const { user, isStaff } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (!isStaff) return <NoAccess />
  return <Layout />
}

export default function App() {
  const { loading } = useAuth()
  const { ready } = useStudio()
  if (loading || !ready) return <Loading />

  return (
    <>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route element={<Protected />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/events" element={<Events />} />
          <Route path="/clients" element={<Clients />} />
          <Route path="/invoices" element={<Invoices />} />
          <Route path="/expenses" element={<Expenses />} />
          <Route path="/crew" element={<Crew />} />
          <Route path="/production" element={<Production />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster />
    </>
  )
}