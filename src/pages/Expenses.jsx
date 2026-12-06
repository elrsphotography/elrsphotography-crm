import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, ChevronRight, Download, Loader2, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { removeItem, updateItem, useCategories, useCollection } from '../hooks'
import { Badge, Button, EmptyState, PageHeader, Panel, toast } from '../components/ui'
import ExpenseModal, { CrewPayoutModal } from '../components/ExpenseModal'
import EventCostSheet from '../components/EventCostSheet'
import {
  EXPENSE_CATEGORIES, PERIODS, buildEventRow, cn, compactINR, downloadCSV, eventClient, eventTitle,
  formatDate, formatINR, isPending, monthlySeries, periodRange, summarize, todayStr,
} from '../utils'

const SHADES = ['#0a0a0a', '#262626', '#404040', '#595959', '#737373', '#8c8c8c', '#a6a6a6', '#bfbfbf', '#d4d4d4', '#e5e5e5']

const primaryLink =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-ink bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800'

// Smoothly counts a number up when it changes
function useCountUp(target, ms = 800) {
  const [value, setValue] = useState(0)
  const from = useRef(0)
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const start = performance.now()
    const a = from.current
    let raf
    const tick = (now) => {
      const t = reduce ? 1 : Math.min((now - start) / ms, 1)
      const v = a + (target - a) * (1 - Math.pow(1 - t, 3))
      from.current = v
      setValue(v)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return value
}

const Stat = ({ label, value, sub }) => (
  <div className="bg-white p-4">
    <p className="text-xs text-neutral-500">{label}</p>
    <p className="mt-1 font-display text-xl font-semibold sm:text-2xl">{value}</p>
    {sub && <p className="mt-0.5 text-xs text-neutral-400">{sub}</p>}
  </div>
)

const inputCls =
  'rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-ink focus:ring-1 focus:ring-ink'

/* ---------- One event, one card ---------- */
function EventCard({ row, onOpen }) {
  const { event: e, income, spent, profit, margin, budget, segments, pending } = row
  const over = spent > income
  return (
    <button onClick={onOpen}
      className="group flex flex-col rounded-xl border border-neutral-200 bg-white/95 p-4 text-left transition-colors hover:border-ink">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="truncate font-display text-base font-semibold">{eventTitle(e)}</h4>
          <p className="truncate text-xs text-neutral-500">{[formatDate(e.date), eventClient(e)].filter(Boolean).join(', ')}</p>
        </div>
        {spent === 0 ? <Badge>No costs yet</Badge>
          : margin === null ? <Badge tone="danger">No income set</Badge>
          : <Badge tone={profit < 0 ? 'danger' : margin < 20 ? 'warning' : 'success'}>{profit < 0 ? 'Loss' : `${Math.round(margin)}% margin`}</Badge>}
      </div>

      <div className="mt-4 flex items-end justify-between">
        <div>
          <p className="text-[11px] text-neutral-500">Profit</p>
          <p className={cn('font-display text-2xl font-semibold leading-none', profit < 0 && 'text-red-600')}>{formatINR(profit)}</p>
        </div>
        <div className="text-right text-xs text-neutral-500">
          <p>Income <span className="font-medium text-ink">{formatINR(income)}</span></p>
          <p>Spent <span className="font-medium text-ink">{formatINR(spent)}</span></p>
        </div>
      </div>

      <div className="relative mt-3 h-2.5 overflow-hidden rounded-full bg-neutral-100">
        {spent > 0 && (over ? (
          <div className="h-full w-full bg-red-500" />
        ) : (
          <div className="flex h-full" style={{ width: `${(spent / income) * 100}%` }}>
            {segments.map((s, i) => (
              <div key={s.name} title={`${s.name}: ${formatINR(s.amount)}`} className="h-full border-r border-white last:border-0"
                style={{ width: `${(s.amount / spent) * 100}%`, background: SHADES[Math.min(i, SHADES.length - 1)] }} />
            ))}
          </div>
        ))}
        {budget > 0 && income > 0 && budget < income && (
          <span title={`Budget ${formatINR(budget)}`} className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: `${(budget / income) * 100}%` }} />
        )}
      </div>

      <div className="mt-3 flex items-center justify-between text-xs">
        <span className="text-neutral-500">
          {pending > 0 ? <span className="font-medium text-amber-700">{formatINR(pending)} to pay</span> : spent > 0 ? 'All paid' : ''}
          {budget > 0 && spent > budget && <span className="ml-2 font-medium text-red-600">Over budget</span>}
        </span>
        <span className="flex items-center text-neutral-400 group-hover:text-ink">Open costs <ChevronRight className="h-3.5 w-3.5" /></span>
      </div>
    </button>
  )
}

/* ---------- Page body (pure: takes data in, so it can be tested) ---------- */
const DEFAULT_CATS = { categories: EXPENSE_CATEGORIES, usage: () => 0, add: async (n) => n, remove: async () => {} }

export function ExpensesView({ events, expenses, crew, cats = DEFAULT_CATS }) {
  const [period, setPeriod] = useState('month')
  const [tab, setTab] = useState('events')
  const [sheetId, setSheetId] = useState(null)
  const [expModal, setExpModal] = useState(null) // { expense, eventId }
  const [crewModalId, setCrewModalId] = useState(null)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('date')
  const [lq, setLq] = useState('')
  const [lcat, setLcat] = useState('all')
  const [lstatus, setLstatus] = useState('all')

  const today = todayStr()
  const s = useMemo(() => summarize(events, expenses, periodRange(period)), [events, expenses, period])
  const series = useMemo(() => monthlySeries(events, expenses, today.slice(0, 7)), [events, expenses, today])
  const shownProfit = useCountUp(s.profit)
  const periodLabel = PERIODS.find((p) => p.id === period).label.toLowerCase()

  const sheetEvent = sheetId && s.byId.get(sheetId)
  const sheetRow = sheetEvent ? buildEventRow(sheetEvent, s.byEvent.get(sheetId) || []) : null
  const crewEvent = crewModalId && s.byId.get(crewModalId)

  // Things the owner should look at
  const over = s.rows.filter((r) => r.budget > 0 && r.spent > r.budget)
  const losing = s.rows.filter((r) => r.spent > 0 && r.profit < 0)
  const top = s.categories[0]
  const attention = []
  if (s.pending > 0) attention.push({ text: `${formatINR(s.pending)} still to pay across ${s.pendingCount} ${s.pendingCount === 1 ? 'expense' : 'expenses'}`, label: 'Review', go: () => { setTab('ledger'); setLstatus('Pending') } })
  if (over.length) attention.push({ text: `${over.length} ${over.length === 1 ? 'event is' : 'events are'} over the planned budget`, label: 'See events', go: () => { setTab('events'); setSort('spent') } })
  if (losing.length) attention.push({ text: `${losing.length} ${losing.length === 1 ? 'event is' : 'events are'} making a loss`, label: 'See events', go: () => { setTab('events'); setSort('profit') } })

  const cards = useMemo(() => {
    const term = q.trim().toLowerCase()
    const list = s.rows.filter((r) => !term || `${eventTitle(r.event)} ${eventClient(r.event)}`.toLowerCase().includes(term))
    if (sort === 'profit') list.sort((a, b) => a.profit - b.profit)
    else if (sort === 'spent') list.sort((a, b) => b.spent - a.spent)
    else list.sort((a, b) => (b.event.date || '').localeCompare(a.event.date || ''))
    return list
  }, [s.rows, q, sort])

  const ledger = useMemo(() => {
    const term = lq.trim().toLowerCase()
    return s.ledger.filter((x) =>
      (lcat === 'all' || x.category === lcat) &&
      (lstatus === 'all' || (lstatus === 'Pending') === isPending(x)) &&
      (!term || `${x.description} ${x.payee} ${x.category} ${x.eventName}`.toLowerCase().includes(term))
    )
  }, [s.ledger, lq, lcat, lstatus])

  const eventName = (x) => (x.eventId && s.byId.get(x.eventId) ? eventTitle(s.byId.get(x.eventId)) : 'Studio expense')

  async function togglePaid(x) {
    try { await updateItem('expenses', x.id, { status: isPending(x) ? 'Paid' : 'Pending' }) }
    catch { toast('Could not update.', 'error') }
  }
  async function del(x) {
    if (!confirm('Delete this expense? This cannot be undone.')) return
    try { await removeItem('expenses', x.id); toast('Expense deleted') }
    catch { toast('Could not delete.', 'error') }
  }
  function exportLedger() {
    downloadCSV(`expenses_${period}_${today}.csv`, [
      ['Date', 'Event', 'Category', 'Description', 'Paid to', 'Qty', 'Rate', 'Amount', 'Status', 'Payment mode', 'Notes'],
      ...ledger.map((x) => [x.date, eventName(x), x.category, x.description, x.payee, x.qty, x.rate, x.amount, x.status || 'Paid', x.paymentMode, x.notes]),
    ])
  }

  const keep = s.income > 0 ? Math.max(Math.min(Math.round((s.profit / s.income) * 100), 100), 0) : 0
  const maxCat = s.categories[0]?.amount || 1

  return (
    <div className="space-y-5">
      <PageHeader
        title="Expenses and profit"
        subtitle="Every rupee spent on every event, against what the client pays you"
        action={
          <Button onClick={() => setExpModal({ expense: null, eventId: '' })}><Plus className="h-4 w-4" /> Add expense</Button>
        }
      />

      {/* Period */}
      <div className="custom-scrollbar flex gap-1 overflow-x-auto rounded-lg border border-neutral-200 bg-white p-1 sm:w-fit">
        {PERIODS.map((p) => (
          <button key={p.id} onClick={() => setPeriod(p.id)}
            className={cn('shrink-0 rounded-md px-3 py-1.5 text-sm font-medium transition-colors', period === p.id ? 'bg-ink text-white' : 'text-neutral-600 hover:bg-neutral-100')}>
            {p.label}
          </button>
        ))}
      </div>

      {/* Hero and stats */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="grain dark-surface rounded-xl bg-ink p-6 text-white">
          <p className="text-xs text-neutral-400">Net profit, {periodLabel}</p>
          <p className={cn('mt-2 font-display text-5xl font-bold leading-none', s.profit < 0 && 'text-red-400')}>{formatINR(shownProfit)}</p>
          <p className="mt-3 text-sm text-neutral-400">
            {s.income === 0 ? 'Set an agreed amount on your events to see profit.'
              : s.profit >= 0 ? `You keep ₹${keep} from every ₹100 you earn.`
              : `Spending is ${formatINR(-s.profit)} more than income.`}
          </p>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/15">
            <div className="h-full rounded-full bg-white transition-all duration-700" style={{ width: `${keep}%` }} />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
            <div><p className="text-xs text-neutral-400">Income agreed</p><p className="font-semibold">{formatINR(s.income)}</p></div>
            <div><p className="text-xs text-neutral-400">Total spent</p><p className="font-semibold">{formatINR(s.spent)}</p></div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-neutral-200 bg-neutral-200 sm:grid-cols-3 lg:col-span-2">
          <Stat label="Received from clients" value={formatINR(s.received)} sub={`${formatINR(Math.max(s.income - s.received, 0))} still to collect`} />
          <Stat label="Event costs" value={formatINR(s.eventSpent)} sub={`${s.rows.filter((r) => r.spent > 0).length} of ${s.rows.length} events`} />
          <Stat label="Studio expenses" value={formatINR(s.overheadSpent)} sub="Rent, software, salaries" />
          <Stat label="Still to pay out" value={formatINR(s.pending)} sub={`${s.pendingCount} pending`} />
          <Stat label="Cash in hand" value={formatINR(s.cash)} sub="Received minus paid out" />
          <Stat label="Profit margin" value={s.margin === null ? '—' : `${Math.round(s.margin)}%`} sub="Profit over income" />
        </div>
      </div>

      {/* Needs attention */}
      {(attention.length > 0 || top) && (
        <Panel className="divide-y divide-neutral-100">
          {attention.map((a) => (
            <div key={a.text} className="flex items-center justify-between gap-3 px-4 py-3">
              <p className="flex items-center gap-2 text-sm"><AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />{a.text}</p>
              <Button variant="secondary" onClick={a.go}>{a.label}</Button>
            </div>
          ))}
          {top && (
            <p className="px-4 py-3 text-sm text-neutral-600">
              <span className="font-medium text-ink">{top.name}</span> is your biggest cost at {Math.round((top.amount / s.spent) * 100)}% of spending ({formatINR(top.amount)}).
            </p>
          )}
        </Panel>
      )}

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="p-4 sm:p-5 lg:col-span-2">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Income, spending and profit by month</h3>
            <div className="flex items-center gap-3 text-xs text-neutral-500">
              <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-neutral-300" />Income</span>
              <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-neutral-500" />Spent</span>
              <span className="flex items-center gap-1.5"><i className="h-0.5 w-3 bg-ink" />Profit</span>
            </div>
          </div>
          <div className="mt-3 h-60">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={series} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#e5e5e5" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#737373' }} />
                <YAxis tickLine={false} axisLine={false} width={48} tick={{ fontSize: 11, fill: '#a3a3a3' }} tickFormatter={compactINR} />
                <Tooltip cursor={{ fill: '#f5f5f5' }} formatter={(v, n) => [formatINR(v), n]}
                  contentStyle={{ borderRadius: 8, border: '1px solid #e5e5e5', fontSize: 12 }} />
                <Bar dataKey="income" name="Income" fill="#d4d4d4" radius={[3, 3, 0, 0]} />
                <Bar dataKey="spent" name="Spent" fill="#737373" radius={[3, 3, 0, 0]} />
                <Line dataKey="profit" name="Profit" stroke="#0a0a0a" strokeWidth={2.5} dot={{ r: 3, fill: '#0a0a0a' }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="p-4 sm:p-5">
          <h3 className="text-sm font-semibold">Where the money went</h3>
          {s.categories.length === 0 ? (
            <p className="mt-4 text-sm text-neutral-500">No expenses recorded for {periodLabel}.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {s.categories.slice(0, 8).map((c, i) => (
                <li key={c.name}>
                  <div className="flex justify-between text-sm">
                    <span className="truncate pr-2">{c.name}</span>
                    <span className="shrink-0 font-medium">{formatINR(c.amount)}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-neutral-100">
                    <div className="h-full rounded-full" style={{ width: `${(c.amount / maxCat) * 100}%`, background: SHADES[Math.min(i, 5)] }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Tabs */}
      <div className="flex items-center justify-between gap-3 border-b border-neutral-200">
        <div className="flex gap-6">
          {[['events', `By event (${s.rows.length})`], ['ledger', `All expenses (${s.ledger.length})`]].map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)}
              className={cn('-mb-px border-b-2 pb-3 text-sm font-medium transition-colors', tab === id ? 'border-ink text-ink' : 'border-transparent text-neutral-500 hover:text-ink')}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'events' ? (
        s.rows.length === 0 ? (
          <EmptyState title={`No events in ${periodLabel}`} text="Events appear here with their income and costs. Try a wider period, or add an event."
            action={<Link to="/events" className={primaryLink}>Go to events</Link>} />
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search events or clients" className={cn(inputCls, 'w-full pl-9')} />
              </div>
              <select value={sort} onChange={(e) => setSort(e.target.value)} className={inputCls} aria-label="Sort events">
                <option value="date">Newest first</option>
                <option value="profit">Lowest profit first</option>
                <option value="spent">Highest spend first</option>
              </select>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {cards.map((r) => <EventCard key={r.event.id} row={r} onOpen={() => setSheetId(r.event.id)} />)}
            </div>
            {cards.length === 0 && <p className="py-6 text-center text-sm text-neutral-500">No events match your search.</p>}
          </>
        )
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
              <input value={lq} onChange={(e) => setLq(e.target.value)} placeholder="Search description or payee" className={cn(inputCls, 'w-full pl-9')} />
            </div>
            <select value={lcat} onChange={(e) => setLcat(e.target.value)} className={inputCls} aria-label="Filter by category">
              <option value="all">All categories</option>
              {cats.categories.map((c) => <option key={c}>{c}</option>)}
            </select>
            <select value={lstatus} onChange={(e) => setLstatus(e.target.value)} className={inputCls} aria-label="Filter by status">
              <option value="all">Paid and pending</option>
              <option value="Pending">Pending only</option>
              <option value="Paid">Paid only</option>
            </select>
            <Button variant="secondary" onClick={exportLedger} disabled={!ledger.length}><Download className="h-4 w-4" /> Export CSV</Button>
          </div>

          {ledger.length === 0 ? (
            <EmptyState title="No expenses to show" text="Record what you spend on food, travel, printing, crew and more, and it will be listed here."
              action={<Button onClick={() => setExpModal({ expense: null, eventId: '' })}><Plus className="h-4 w-4" /> Add your first expense</Button>} />
          ) : (
            <Panel className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-500">
                      <th className="px-4 py-3">Date</th><th className="px-4 py-3">Expense</th><th className="px-4 py-3">Event</th>
                      <th className="px-4 py-3 text-right">Amount</th><th className="px-4 py-3">Status</th><th className="px-4 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {ledger.map((x) => (
                      <tr key={x.id} className="hover:bg-neutral-50/70">
                        <td className="whitespace-nowrap px-4 py-3 text-neutral-600">{formatDate(x.date)}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium">{x.description || x.category}</p>
                          <p className="text-xs text-neutral-500">{[x.category, x.payee].filter(Boolean).join(', ')}</p>
                        </td>
                        <td className="px-4 py-3 text-neutral-600">{eventName(x)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-semibold">{formatINR(x.amount)}</td>
                        <td className="px-4 py-3">
                          <button onClick={() => togglePaid(x)} title="Click to change paid status">
                            <Badge tone={isPending(x) ? 'warning' : 'success'}>{isPending(x) ? 'Pending' : 'Paid'}</Badge>
                          </button>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <button onClick={() => setExpModal({ expense: x, eventId: x.eventId || '' })} className="rounded p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-ink" aria-label="Edit expense"><Pencil className="h-4 w-4" /></button>
                          <button onClick={() => del(x)} className="rounded p-1.5 text-neutral-400 hover:bg-red-50 hover:text-red-600" aria-label="Delete expense"><Trash2 className="h-4 w-4" /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-ink bg-neutral-50 font-semibold">
                      <td className="px-4 py-3" colSpan={3}>Total of {ledger.length} {ledger.length === 1 ? 'expense' : 'expenses'}</td>
                      <td className="px-4 py-3 text-right">{formatINR(ledger.reduce((t, x) => t + (Number(x.amount) || 0), 0))}</td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </Panel>
          )}
        </>
      )}

      {sheetRow && (
        <EventCostSheet
          key={sheetId}
          row={sheetRow}
          onClose={() => setSheetId(null)}
          onAdd={() => setExpModal({ expense: null, eventId: sheetId })}
          onCrew={() => setCrewModalId(sheetId)}
          onEdit={(x) => setExpModal({ expense: x, eventId: x.eventId || '' })}
          onTogglePaid={togglePaid}
          onDelete={del}
        />
      )}
      {expModal && (
        <ExpenseModal key={expModal.expense?.id || 'new'} expense={expModal.expense} presetEventId={expModal.eventId}
          events={events} crew={crew} expenses={expenses} cats={cats} onClose={() => setExpModal(null)} />
      )}
      {crewEvent && <CrewPayoutModal event={crewEvent} expenses={expenses} onClose={() => setCrewModalId(null)} />}
    </div>
  )
}

export default function Expenses() {
  const { data: events, loading: l1 } = useCollection('events')
  const { data: expenses, loading: l2 } = useCollection('expenses')
  const { data: crew } = useCollection('crew')
  const cats = useCategories(expenses)

  if (l1 || l2) {
    return <div className="flex justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-neutral-400" /></div>
  }
  return <ExpensesView events={events} expenses={expenses} crew={crew} cats={cats} />
}