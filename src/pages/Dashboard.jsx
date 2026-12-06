import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Loader2, MessageCircle, Plus } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useCollection } from '../hooks'
import { Badge, Button, EmptyState, PageHeader, Panel, StatCard } from '../components/ui'
import CalendarModal from '../components/Calendar'
import {
  addMonths, balanceOf, byStart, compactINR, daysUntil, eventClient, eventKind, eventOnDay, eventTitle,
  formatDate, formatINR, formatLongDate, greeting, isCancelled, isCompleted, monthLabel, statusKey,
  statusTone, timeRange, todayStr, waLink,
} from '../utils'

const primaryLink =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-ink bg-ink px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-neutral-800'

const STAGE_TONE = {
  Delivered: 'success',
  'Ready for Delivery': 'dark',
  'Client Review': 'warning',
  Printing: 'warning',
}

function Row({ children }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-neutral-100 py-2.5 last:border-0">
      {children}
    </div>
  )
}

function ListPanel({ title, count, to, hasItems, empty, children }) {
  return (
    <Panel className="flex max-h-[420px] flex-col p-4 sm:p-5">
      <div className="mb-1 flex shrink-0 items-center justify-between">
        <h3 className="text-sm font-semibold">
          {title}
          {count > 0 && <span className="ml-2 text-xs font-normal text-neutral-400">{count}</span>}
        </h3>
        {to && hasItems && (
          <Link to={to} className="text-xs font-medium text-neutral-500 hover:text-ink">
            View all
          </Link>
        )}
      </div>
      <div className="custom-scrollbar -mr-2 overflow-y-auto pr-2">
        {hasItems ? children : <div className="py-4 text-sm text-neutral-500">{empty}</div>}
      </div>
    </Panel>
  )
}

const addLink = (to, text) => (
  <Link to={to} className="font-medium text-ink underline">
    {text}
  </Link>
)

export default function Dashboard() {
  const { data: events, loading } = useCollection('events')
  const { data: crew } = useCollection('crew')
  const { data: production } = useCollection('production')
  const [calendarOpen, setCalendarOpen] = useState(false)

  const d = useMemo(() => {
    const today = todayStr()
    const live = events.filter((e) => !isCancelled(e))

    const todayList = live.filter((e) => eventOnDay(e, today)).sort(byStart)
    const upcoming = live.filter((e) => !isCompleted(e) && e.date > today).sort(byStart)
    const enquiries = live.filter((e) => ['enquiry', 'tentative'].includes(statusKey(e))).sort(byStart)
    const dues = live.filter((e) => balanceOf(e) > 0).sort(byStart)
    const confirmed = live.filter((e) => statusKey(e) === 'confirmed' && (e.endDate || e.date) >= today).length
    const outstanding = dues.reduce((sum, e) => sum + balanceOf(e), 0)

    // Revenue by event month: 3 months back, this month, 2 ahead
    const thisMonth = today.slice(0, 7)
    const series = [-3, -2, -1, 0, 1, 2].map((n) => {
      const key = addMonths(thisMonth, n)
      const list = live.filter((e) => (e.date || '').startsWith(key))
      const total = list.reduce((s, e) => s + (Number(e.totalAmount) || 0), 0)
      const owed = list.reduce((s, e) => s + balanceOf(e), 0)
      return { key, label: monthLabel(key), collected: total - owed, outstanding: owed, total }
    })
    const month = series[3]

    const next = todayList.find((e) => !isCompleted(e)) || upcoming[0]
    const busyToday = new Set(todayList.flatMap((e) => (Array.isArray(e.assignedCrew) ? e.assignedCrew : [])))

    return { today, todayList, upcoming, enquiries, dues, confirmed, outstanding, series, month, next, busyToday }
  }, [events])

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-neutral-400" />
      </div>
    )
  }

  const { today, todayList, upcoming, enquiries, dues, series, month, next, busyToday } = d
  const nextIsToday = next && eventOnDay(next, today)
  const nextDays = next ? daysUntil(next.date) : 0
  const pct = month.total ? Math.min((month.collected / month.total) * 100, 100) : 0

  const crewSorted = [...crew].sort(
    (a, b) => (a.status === 'Active' ? 0 : 1) - (b.status === 'Active' ? 0 : 1) || (a.name || '').localeCompare(b.name || '')
  )
  const activeCrew = crew.filter((c) => c.status === 'Active').length
  const prodActive = production
    .filter((p) => p.stage !== 'Delivered')
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))

  return (
    <div className="space-y-5">
      <PageHeader
        title={greeting()}
        subtitle={formatLongDate()}
        action={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setCalendarOpen(true)}>
              <CalendarDays className="h-4 w-4" /> Calendar
            </Button>
            <Link to="/events?new=1" className={primaryLink}>
              <Plus className="h-4 w-4" /> New event
            </Link>
          </div>
        }
      />

      {/* Next shoot */}
      {events.length === 0 ? (
        <EmptyState
          title="No events yet"
          text="Add your first event and this dashboard will start showing your schedule and revenue."
          action={<Link to="/events?new=1" className={primaryLink}>Add your first event</Link>}
        />
      ) : next ? (
        <Link
          to="/events?new=1"
          className="grain dark-surface flex items-center justify-between gap-4 rounded-xl bg-ink p-5 text-white transition-transform hover:scale-[1.005] sm:p-6"
        >
          <div className="min-w-0">
            <p className="text-xs text-neutral-400">Next shoot</p>
            <h3 className="mt-1 truncate font-display text-xl font-semibold sm:text-2xl">{eventTitle(next)}</h3>
            <p className="mt-1 truncate text-sm text-neutral-400">
              {[eventKind(next), formatDate(next.date), timeRange(next), next.venue].filter(Boolean).join(', ')}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-display text-4xl font-bold leading-none sm:text-5xl">{nextIsToday ? 'Today' : nextDays}</p>
            <p className="mt-1.5 text-xs text-neutral-400">
              {nextIsToday ? 'Get your gear ready' : nextDays === 1 ? 'day to go' : 'days to go'}
            </p>
          </div>
        </Link>
      ) : null}

      {/* Stats */}
      <Panel className="grid grid-cols-2 divide-x divide-y divide-neutral-100 lg:grid-cols-4 lg:divide-y-0">
        <StatCard label="Today's events" value={todayList.length} />
        <StatCard label="Confirmed events" value={d.confirmed} sub="Today and later" />
        <StatCard label="Open enquiries" value={enquiries.length} sub="Enquiry or tentative" />
        <StatCard label="Outstanding balance" value={formatINR(d.outstanding)} sub={`${dues.length} ${dues.length === 1 ? 'event' : 'events'}`} />
      </Panel>

      {/* Revenue */}
      <Panel className="p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Revenue in {monthLabel(today.slice(0, 7), 'long')}</h3>
            <p className="text-xs text-neutral-500">Advance received against the total value of this month's events</p>
          </div>
          <p className="text-right">
            <span className="font-display text-2xl font-semibold">{formatINR(month.collected)}</span>
            <span className="text-sm text-neutral-500"> of {formatINR(month.total)}</span>
          </p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-neutral-100">
          <div className="h-full rounded-full bg-ink transition-all duration-700" style={{ width: `${pct}%` }} />
        </div>

        <div className="mt-6 h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series} margin={{ top: 4, right: 0, left: -8, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#e5e5e5" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#737373' }} />
              <YAxis tickLine={false} axisLine={false} width={48} tick={{ fontSize: 11, fill: '#a3a3a3' }} tickFormatter={compactINR} />
              <Tooltip
                cursor={{ fill: '#f5f5f5' }}
                formatter={(v, name) => [formatINR(v), name]}
                contentStyle={{ borderRadius: 8, border: '1px solid #e5e5e5', fontSize: 12 }}
              />
              <Bar dataKey="collected" name="Received" stackId="rev" fill="#0a0a0a" />
              <Bar dataKey="outstanding" name="Still to receive" stackId="rev" fill="#d4d4d4" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      {/* Schedule */}
      <div className="grid gap-4 xl:grid-cols-2">
        <ListPanel
          title="Today's events"
          count={todayList.length}
          to="/events?new=1"
          hasItems={todayList.length > 0}
          empty={<>Nothing is booked for today. {addLink('/events', 'Add an event')}</>}
        >
          {todayList.map((e) => (
            <Row key={e.id}>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{eventTitle(e)}</p>
                <p className="truncate text-xs text-neutral-500">{[eventKind(e), e.venue].filter(Boolean).join(', ')}</p>
              </div>
              <span className="shrink-0 text-xs font-medium text-neutral-700">{timeRange(e) || 'All day'}</span>
            </Row>
          ))}
        </ListPanel>

        <ListPanel
          title="Upcoming events"
          count={upcoming.length}
          to="/events?new=1"
          hasItems={upcoming.length > 0}
          empty={<>No upcoming events. {addLink('/events', 'Add an event')}</>}
        >
          {upcoming.slice(0, 10).map((e) => (
            <Row key={e.id}>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{eventTitle(e)}</p>
                <p className="truncate text-xs text-neutral-500">{[eventKind(e), e.venue].filter(Boolean).join(', ')}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-xs font-medium text-neutral-700">{formatDate(e.date)}</p>
                <p className="text-[11px] text-neutral-400">in {daysUntil(e.date)} {daysUntil(e.date) === 1 ? 'day' : 'days'}</p>
              </div>
            </Row>
          ))}
        </ListPanel>
      </div>

      {/* Follow-ups and payments */}
      <div className="grid gap-4 xl:grid-cols-2">
        <ListPanel
          title="Follow-ups needed"
          count={enquiries.length}
          to="/events?new=1"
          hasItems={enquiries.length > 0}
          empty="No open enquiries. Events marked Enquiry or Tentative will appear here."
        >
          {enquiries.slice(0, 10).map((e) => {
            const wa = waLink(e.phone, `Hi ${eventClient(e) || ''}, following up on your ${eventKind(e) || 'event'} booking.`)
            return (
              <Row key={e.id}>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{eventClient(e) || eventTitle(e)}</p>
                  <p className="truncate text-xs text-neutral-500">
                    {[eventKind(e), e.date && formatDate(e.date)].filter(Boolean).join(', ')}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge tone={statusTone(e.status)}>{e.status || 'Enquiry'}</Badge>
                  {wa && (
                    <a href={wa} target="_blank" rel="noreferrer" aria-label={`Message ${eventClient(e)} on WhatsApp`}
                      className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-ink">
                      <MessageCircle className="h-4 w-4" />
                    </a>
                  )}
                </div>
              </Row>
            )
          })}
        </ListPanel>

        <ListPanel
          title="Client payments due"
          count={dues.length}
          to="/clients"
          hasItems={dues.length > 0}
          empty="All balances are cleared."
        >
          {dues.slice(0, 10).map((e) => (
            <Row key={e.id}>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{eventClient(e) || eventTitle(e)}</p>
                <p className="truncate text-xs text-neutral-500">{eventTitle(e)}, {formatDate(e.date)}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-semibold">{formatINR(balanceOf(e))}</p>
                {isCompleted(e) && <p className="text-[11px] font-medium text-amber-700">Event done, collect payment</p>}
              </div>
            </Row>
          ))}
        </ListPanel>
      </div>

      {/* Crew and post-production */}
      <div className="grid gap-4 xl:grid-cols-2">
        <ListPanel
          title="Crew"
          count={activeCrew}
          to="/crew"
          hasItems={crewSorted.length > 0}
          empty={<>No crew added yet. {addLink('/crew', 'Add a crew member')}</>}
        >
          {crewSorted.map((c) => {
            const busy = busyToday.has(`${c.name} (${c.role || 'Crew'})`)
            return (
              <Row key={c.id}>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{c.name}</p>
                  <p className="truncate text-xs text-neutral-500">{c.role}</p>
                </div>
                {busy ? <Badge tone="dark">On a shoot today</Badge>
                  : c.status === 'Active' ? <Badge tone="success">Available</Badge>
                  : <Badge>Inactive</Badge>}
              </Row>
            )
          })}
        </ListPanel>

        <ListPanel
          title="Post-production"
          count={prodActive.length}
          to="/production"
          hasItems={prodActive.length > 0}
          empty={<>Nothing in post-production. {addLink('/production', 'Add a project')}</>}
        >
          {prodActive.slice(0, 10).map((p) => {
            const overdue = p.dueDate && p.dueDate < today
            return (
              <Row key={p.id}>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{p.eventName || 'Project'}</p>
                  <p className={`truncate text-xs ${overdue ? 'font-medium text-red-600' : 'text-neutral-500'}`}>
                    {p.dueDate ? `${overdue ? 'Overdue, was due' : 'Due'} ${formatDate(p.dueDate)}` : 'No due date'}
                    {p.editor ? `, editor ${p.editor}` : ''}
                  </p>
                </div>
                <Badge tone={STAGE_TONE[p.stage] || 'neutral'}>{p.stage}</Badge>
              </Row>
            )
          })}
        </ListPanel>
      </div>

      <CalendarModal open={calendarOpen} onClose={() => setCalendarOpen(false)} events={events} />
    </div>
  )
}