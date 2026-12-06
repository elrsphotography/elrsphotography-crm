/* ============================================================
   EXPENSES
   expenses/{id}: eventId (null = studio expense), eventName, category, description, qty, rate,
   amount, date, payee, status ('Paid' | 'Pending'), paymentMode, notes
   ============================================================ */
export const EXPENSE_CATEGORIES = [
  'Crew payment', 'Food and refreshments', 'Travel and fuel', 'Printing and albums', 'Equipment rental',
  'Outsourced editing', 'Accommodation', 'Props and decor', 'Marketing', 'Rent and utilities',
  'Software and subscriptions', 'Other',
]
export const PAYMENT_MODES = ['Cash', 'UPI', 'Bank Transfer']

export const PERIODS = [
  { id: 'month', label: 'This month' },
  { id: 'last', label: 'Last month' },
  { id: 'quarter', label: 'Last 3 months' },
  { id: 'year', label: 'This year' },
  { id: 'all', label: 'All time' },
]

// [from, to] as date strings (string comparison works for YYYY-MM-DD)
export function periodRange(id, today = todayStr()) {
  const cur = today.slice(0, 7)
  switch (id) {
    case 'month': return [`${cur}-01`, `${cur}-31`]
    case 'last': { const k = addMonths(cur, -1); return [`${k}-01`, `${k}-31`] }
    case 'quarter': return [`${addMonths(cur, -2)}-01`, `${cur}-31`]
    case 'year': return [`${today.slice(0, 4)}-01-01`, `${today.slice(0, 4)}-12-31`]
    default: return ['0000-01-01', '9999-12-31']
  }
}
export const inRange = (date, [from, to]) => !!date && date >= from && date <= to

export const sumBy = (list, fn) => list.reduce((s, x) => s + (Number(fn(x)) || 0), 0)
export const isPending = (x) => x?.status === 'Pending'

// What the studio really earns from an event: the agreed amount (only the advance if cancelled)
export const eventIncome = (e) => (isCancelled(e) ? Number(e?.advance) || 0 : Number(e?.totalAmount) || 0)

// "Ravi (Photographer)" -> { name: 'Ravi', role: 'Photographer' }
export const parseCrew = (s) => {
  const m = /^(.*?)\s*\((.*)\)$/.exec(s || '')
  return m ? { name: m[1].trim(), role: m[2].trim() } : { name: (s || '').trim(), role: '' }
}

const groupTotals = (list) => {
  const t = {}
  list.forEach((x) => { const c = x.category || 'Other'; t[c] = (t[c] || 0) + (Number(x.amount) || 0) })
  return Object.entries(t).map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount)
}

// Money picture of ONE event
export function buildEventRow(e, list = []) {
  const income = eventIncome(e)
  const spent = sumBy(list, (x) => x.amount)
  const pending = sumBy(list.filter(isPending), (x) => x.amount)
  const profit = income - spent
  return {
    event: e, list, income, spent, pending, paid: spent - pending, profit,
    received: Number(e.advance) || 0,
    budget: Number(e.budget) || 0,
    margin: income > 0 ? (profit / income) * 100 : null,
    segments: groupTotals(list),
  }
}

// Whole-studio picture for a period. Events are filtered by event date, studio expenses by expense date.
export function summarize(events, expenses, range) {
  const byId = new Map(events.map((e) => [e.id, e]))
  const byEvent = new Map()
  const studio = []
  expenses.forEach((x) => {
    if (x.eventId && byId.has(x.eventId)) byEvent.set(x.eventId, [...(byEvent.get(x.eventId) || []), x])
    else studio.push(x)
  })
  const rows = events
    .filter((e) => inRange(e.date, range))
    .map((e) => buildEventRow(e, byEvent.get(e.id) || []))
    .filter((r) => !isCancelled(r.event) || r.list.length > 0)
  const overhead = studio.filter((x) => inRange(x.date, range))
  const ledger = [...rows.flatMap((r) => r.list), ...overhead].sort((a, b) => (b.date || '').localeCompare(a.date || ''))

  const income = sumBy(rows, (r) => r.income)
  const received = sumBy(rows, (r) => r.received)
  const eventSpent = sumBy(rows, (r) => r.spent)
  const overheadSpent = sumBy(overhead, (x) => x.amount)
  const spent = eventSpent + overheadSpent
  const pending = sumBy(ledger.filter(isPending), (x) => x.amount)
  const profit = income - spent
  return {
    byId, byEvent, rows, overhead, ledger, income, received, eventSpent, overheadSpent, spent, pending,
    pendingCount: ledger.filter(isPending).length,
    paidOut: spent - pending, profit,
    margin: income > 0 ? (profit / income) * 100 : null,
    cash: received - (spent - pending),
    categories: groupTotals(ledger),
  }
}

// Income, spending and profit for the last `count` months (ending at endKey 'YYYY-MM')
export function monthlySeries(events, expenses, endKey, count = 6) {
  const byId = new Map(events.map((e) => [e.id, e]))
  return Array.from({ length: count }, (_, i) => {
    const key = addMonths(endKey, i - (count - 1))
    const income = sumBy(events.filter((e) => (e.date || '').startsWith(key)), eventIncome)
    const spent = sumBy(
      expenses.filter((x) => {
        const ev = x.eventId && byId.get(x.eventId)
        return (ev ? ev.date || '' : x.date || '').startsWith(key)
      }),
      (x) => x.amount
    )
    return { key, label: monthLabel(key), income, spent, profit: income - spent }
  })
}

// Opens as a spreadsheet in Excel / Google Sheets
export function downloadCSV(filename, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = '\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}