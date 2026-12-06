import { Link } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import { useStudio } from '../StudioContext'
import { StudioMark } from '../components/ui'

const FEATURES = [
  ['Events and calendar', 'Every booking on one calendar, with venue, timing, assigned crew and package details.'],
  ['Clients and balances', 'A profile for each client with their full history and what they still owe.'],
  ['Invoices', 'Create branded invoices with your logo, track payments and share them on WhatsApp.'],
  ['Crew', 'Keep photographers, videographers and editors organised, and see who is free on a shoot day.'],
  ['Post-production', 'Follow each project from data backup to delivery, with a warning when a balance is unpaid.'],
  ['Revenue', 'See what you have collected, what is outstanding and how each month is shaping up.'],
]

export default function Landing() {
  const { isStaff } = useAuth()
  const { name, hasOwner } = useStudio()

  return (
    <div className="bg-white text-ink">
      {/* Hero */}
      <section className="grain dark-surface relative flex min-h-screen flex-col overflow-hidden bg-ink text-white">
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/[0.05] blur-[110px]" />

        <header className="relative flex items-center justify-between px-6 py-6 sm:px-12">
          <StudioMark size={34} dark />
          <Link
            to={isStaff ? '/dashboard' : '/login'}
            className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-neutral-200"
          >
            {isStaff ? 'Open dashboard' : 'Studio login'}
          </Link>
        </header>

        <div className="relative flex flex-1 items-center justify-center px-6 pb-16">
          <div className="viewfinder max-w-5xl text-center">
            <i /><i /><i /><i />
            <h1 className="viewfinder-title font-display text-5xl font-bold leading-[1.05] sm:text-7xl lg:text-8xl">
              {name}
            </h1>
            <p className="mx-auto mt-6 max-w-md text-base text-neutral-400 sm:text-lg">
              Every client, every shoot and every memory, managed in one place.
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <Link
                to={isStaff ? '/dashboard' : '/login'}
                className="rounded-full bg-white px-7 py-3 text-sm font-semibold text-ink transition-colors hover:bg-neutral-200"
              >
                {isStaff ? 'Open dashboard' : 'Sign in to your studio'}
              </Link>
              {!hasOwner && (
                <Link
                  to="/signup"
                  className="rounded-full border border-white/40 px-7 py-3 text-sm font-semibold text-white transition-colors hover:border-white hover:bg-white/10"
                >
                  Set up your studio
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* What it does */}
      <section className="mx-auto grid max-w-6xl gap-10 px-6 py-20 sm:px-12 lg:grid-cols-[1fr_1.6fr] lg:py-28">
        <div className="lg:sticky lg:top-12 lg:self-start">
          <h2 className="font-display text-3xl font-bold leading-tight sm:text-4xl">
            Everything a photography studio runs on
          </h2>
          <p className="mt-4 max-w-sm text-neutral-500">
            From the first enquiry to the final album, each step lives in the same system.
          </p>
        </div>
        <dl className="divide-y divide-neutral-200 border-y border-neutral-200">
          {FEATURES.map(([title, text]) => (
            <div key={title} className="grid gap-1 py-6 sm:grid-cols-[200px_1fr] sm:gap-8">
              <dt className="font-display text-lg font-semibold">{title}</dt>
              <dd className="text-sm leading-relaxed text-neutral-600">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Footer */}
      <footer className="border-t border-neutral-200 px-6 py-6 text-center text-xs text-neutral-500">
        © {new Date().getFullYear()} {name}. Developed by{' '}
        <a
          href="https://deva3019.netlify.app"
          target="_blank"
          rel="noreferrer"
          className="border-b border-neutral-300 text-neutral-700 hover:border-ink hover:text-ink"
        >
          Deva Veera Kumaran
        </a>
      </footer>
    </div>
  )
}