import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  FileText,
  Wallet,
  Camera,
  Film,
  Settings,
  LogOut,
  Menu,
  X,
} from 'lucide-react'
import { useAuth } from '../AuthContext'
import { useStudio } from '../StudioContext'
import { cn } from '../utils'
import { StudioMark } from './ui'

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/events', label: 'Events', icon: CalendarDays },
  { to: '/clients', label: 'Clients', icon: Users },
  { to: '/invoices', label: 'Invoices', icon: FileText },
  { to: '/expenses', label: 'Expenses', icon: Wallet },
  { to: '/crew', label: 'Crew', icon: Camera },
  { to: '/production', label: 'Post-production', icon: Film },
  { to: '/settings', label: 'Settings', icon: Settings },
]
const BOTTOM = NAV.slice(0, 4)

const linkClass = ({ isActive }) =>
  cn(
    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
    isActive ? 'bg-ink text-white' : 'text-neutral-600 hover:bg-neutral-100 hover:text-ink'
  )

function NavList({ onNavigate }) {
  return (
    <nav className="space-y-0.5">
      {NAV.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} className={linkClass} onClick={onNavigate}>
          <Icon className="h-4 w-4" />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}

export default function Layout() {
  const { user, logout } = useAuth()
  const { name, appBg } = useStudio()
  const { pathname } = useLocation()
  const [drawer, setDrawer] = useState(false)
  const title = NAV.find((n) => pathname.startsWith(n.to))?.label || name

  return (
    <div className="relative min-h-screen">
      {/* Studio's own background photo, kept faint so text stays readable */}
      {appBg && (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-0 bg-cover bg-center opacity-[0.07] grayscale"
          style={{ backgroundImage: `url(${appBg})` }}
        />
      )}

      <div className="relative z-10 flex min-h-screen">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-neutral-200 bg-white/85 backdrop-blur lg:flex">
          <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-neutral-200 px-5">
            <StudioMark size={28} />
            <span className="truncate font-display text-base font-semibold">{name}</span>
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-3">
            <NavList />
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-neutral-200 px-4 py-3">
            <p className="min-w-0 truncate text-xs text-neutral-500">{user?.email}</p>
            <button
              onClick={logout}
              className="shrink-0 rounded-lg p-2 text-neutral-500 hover:bg-red-50 hover:text-red-600"
              title="Log out"
              aria-label="Log out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-neutral-200 bg-white/85 px-4 backdrop-blur sm:px-6">
            <button
              onClick={() => setDrawer(true)}
              className="-ml-2 rounded-lg p-2 hover:bg-neutral-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="flex-1 truncate font-display text-lg font-semibold">{title}</h1>
            <button
              onClick={logout}
              className="rounded-lg p-2 text-neutral-500 hover:bg-red-50 hover:text-red-600 lg:hidden"
              aria-label="Log out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </header>

          <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 pb-24 sm:px-6 lg:pb-8">
            <Outlet />
          </main>
        </div>
      </div>

      {/* Mobile bottom bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-neutral-200 bg-white py-2 lg:hidden">
        {BOTTOM.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn('flex flex-col items-center gap-1 px-3 py-1', isActive ? 'text-ink' : 'text-neutral-400')
            }
          >
            <Icon className="h-5 w-5" />
            <span className="text-[10px] font-medium">{label}</span>
          </NavLink>
        ))}
        <button onClick={() => setDrawer(true)} className="flex flex-col items-center gap-1 px-3 py-1 text-neutral-400">
          <Menu className="h-5 w-5" />
          <span className="text-[10px] font-medium">More</span>
        </button>
      </nav>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} />
          <div className="absolute left-0 top-0 flex h-full w-64 max-w-[80%] flex-col bg-white p-4 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex min-w-0 items-center gap-2.5">
                <StudioMark size={28} />
                <span className="truncate font-display font-semibold">{name}</span>
              </div>
              <button onClick={() => setDrawer(false)} className="rounded-lg p-2 hover:bg-neutral-100" aria-label="Close menu">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <NavList onNavigate={() => setDrawer(false)} />
            </div>
            <button
              onClick={logout}
              className="flex items-center gap-2 rounded-lg p-2 text-sm font-medium text-red-600 hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" /> Log out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}