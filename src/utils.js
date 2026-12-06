export const cn = (...classes) => classes.filter(Boolean).join(' ')

/* ---------- Money ---------- */
export const formatINR = (n) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(n) || 0)

// 1.2L, 45K ... for chart axes
export const compactINR = (n) =>
  new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(n) || 0)

// Amount a client still owes on an event
export const balanceOf = (event) =>
  Math.max((Number(event?.totalAmount) || 0) - (Number(event?.advance) || 0), 0)

/* ---------- Dates (all "YYYY-MM-DD" strings, local time, no timezone bugs) ---------- */
export const todayStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const formatDate = (s) =>
  s
    ? new Date(`${s}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—'

export const formatLongDate = (d = new Date()) =>
  d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

export const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

// Whole days from `from` to `dateStr` (negative if in the past)
export const daysUntil = (dateStr, from = todayStr()) => {
  if (!dateStr) return null
  const [y1, m1, d1] = from.split('-').map(Number)
  const [y2, m2, d2] = dateStr.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000)
}

export const monthLabel = (key, style = 'short') =>
  new Date(`${key}-01T00:00:00`).toLocaleDateString('en-IN', {
    month: style,
    year: style === 'long' ? 'numeric' : undefined,
  })

// addMonths('2026-12', 1) -> '2027-01'
export const addMonths = (key, n) => {
  const [y, m] = key.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export const formatTime12h = (t) => {
  if (!t) return ''
  const [h, m] = t.split(':')
  const hours = parseInt(h, 10)
  return `${hours % 12 || 12}:${m} ${hours >= 12 ? 'PM' : 'AM'}`
}

/* ---------- Event field helpers (old data used different names for the same thing) ---------- */
export const eventTitle = (e) => e?.eventName || e?.clientName || e?.client || 'Untitled event'
export const eventClient = (e) => e?.clientName || e?.client || ''
export const eventKind = (e) => e?.eventType || e?.type || ''
export const eventEnd = (e) => e?.endDate || e?.date || ''
export const eventStartTime = (e) => e?.startTime || e?.time || ''

export const timeRange = (e) => {
  const a = formatTime12h(eventStartTime(e))
  const b = formatTime12h(e?.endTime)
  return a && b ? `${a} to ${b}` : a
}

// 'enquiry' | 'tentative' | 'confirmed' | 'completed' | 'cancelled' (or a custom status in lower case)
export const statusKey = (e) => (e?.status || 'Enquiry').toLowerCase()
export const isCancelled = (e) => statusKey(e) === 'cancelled'
export const isCompleted = (e) => statusKey(e) === 'completed'

/* ---------- Event days: one day, a date range, or specific dates ---------- */
const nextDay = (s) => {
  const [y, m, d] = s.split('-').map(Number)
  const t = new Date(y, m - 1, d + 1)
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
}

// Specific dates (like 1 Jan and 3 Jan) are stored in e.dates.
// Otherwise the event runs from date to endDate. Old events have no `dates` field and work as before.
export const hasDateList = (e) => Array.isArray(e?.dates) && e.dates.length > 1

// Does this event take place on the given day? (handles ranges and specific dates)
export const eventOnDay = (e, day) =>
  hasDateList(e) ? e.dates.includes(day) : !!e?.date && e.date <= day && day <= eventEnd(e)

// Every day the event takes place on, as "YYYY-MM-DD" strings
export const eventDays = (e) => {
  if (hasDateList(e)) return [...e.dates].sort()
  if (!e?.date) return []
  const out = []
  const end = eventEnd(e)
  for (let d = e.date, i = 0; d <= end && i < 366; d = nextDay(d), i++) out.push(d)
  return out
}

// "1 Jan 2026", "1 Jan 2026 to 3 Jan 2026", or "1 Jan 2026, 3 Jan 2026"
export const dateSummary = (e) => {
  if (hasDateList(e)) return [...e.dates].sort().map(formatDate).join(', ')
  if (e?.endDate && e.endDate !== e.date) return `${formatDate(e.date)} to ${formatDate(e.endDate)}`
  return formatDate(e?.date)
}

export const byStart = (a, b) =>
  (a.date || '').localeCompare(b.date || '') || eventStartTime(a).localeCompare(eventStartTime(b))

export const statusTone = (s) =>
  ({ confirmed: 'success', tentative: 'warning', completed: 'neutral', cancelled: 'danger', enquiry: 'dark' })[
    (s || 'enquiry').toLowerCase()
  ] || 'neutral'

/* ---------- WhatsApp ---------- */
export const waLink = (phone, text) => {
  let p = (phone || '').replace(/\D/g, '')
  if (p.length === 10) p = `91${p}`
  if (!p) return ''
  return `https://wa.me/${p}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}

/* ---------- Auth errors ---------- */
export function authErrorMessage(code) {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Incorrect email or password. Check both and try again.'
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Sign in instead.'
    case 'auth/weak-password':
      return 'Use a password with at least 6 characters.'
    case 'auth/invalid-email':
      return 'Enter a valid email address.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a few minutes and try again.'
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in was cancelled.'
    case 'auth/unauthorized-domain':
      return 'This website address is not authorised in Firebase. Add it under Authentication > Settings > Authorized domains.'
    case 'auth/operation-not-allowed':
      return 'This sign-in method is turned off. Enable it in Firebase Authentication.'
    case 'auth/network-request-failed':
      return 'No internet connection. Check your network and try again.'
    case 'permission-denied':
      return 'This studio is already registered, or the Firestore rules are not published yet.'
    default:
      return 'Something went wrong. Please try again.'
  }
}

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