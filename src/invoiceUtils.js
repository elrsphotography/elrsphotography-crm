import { dateSummary, eventClient, eventKind, eventTitle, timeRange, todayStr } from './utils'
// One term per line. Edit the wording to suit the studio (and check it with a lawyer if needed).
export const DEFAULT_TERMS = [
  'A non-refundable advance is required to confirm the booking and block the date.',
  'The balance must be paid in full before the final photos, videos and albums are delivered.',
  'Delivery timelines start after the advance is received and the event details are finalised.',
  'Raw or unedited files are not included unless agreed in writing.',
  'Changes to the date, venue or timings depend on crew availability and may cost extra.',
  'Extra hours, extra crew and additional deliverables are charged separately.',
  'If the client cancels the event, the advance is not refundable.',
  'Travel, stay and food for outstation events are arranged or paid by the client unless agreed otherwise.',
  'The studio may use selected images and videos for its portfolio and promotion unless the client informs the studio in writing.',
].join('\n')

export const newId = () => Math.random().toString(36).slice(2, 10)
const last10 = (s) => (s || '').replace(/\D/g, '').slice(-10)
const tr = (s) => (s || '').trim()

// Terms text -> list of lines (leading "1." or "2)" is removed so numbers never double up)
export const termsList = (text) =>
  (text || '')
    .split('\n')
    .map((s) => s.trim().replace(/^\d+[.)]\s*/, ''))
    .filter(Boolean)

export const lineAmount = (i) => Math.round((Number(i?.qty) || 0) * (Number(i?.rate) || 0))

export function calcTotals(inv) {
  const subtotal = (inv.items || []).reduce((s, i) => s + lineAmount(i), 0)
  const discount = Math.min(Math.max(Number(inv.discount) || 0, 0), subtotal)
  const taxRate = Number(inv.taxRate) || 0
  const tax = Math.round(((subtotal - discount) * taxRate) / 100)
  const total = subtotal - discount + tax
  const paid = (inv.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0)
  return { subtotal, discount, taxRate, tax, total, paid, balance: Math.max(total - paid, 0) }
}

// INV-2026-001, restarting each year
export function nextInvoiceNumber(invoices, year = new Date().getFullYear()) {
  const re = new RegExp(`^INV-${year}-(\\d+)$`)
  const max = invoices.reduce((m, i) => {
    const hit = re.exec(i.number || '')
    return hit ? Math.max(m, Number(hit[1])) : m
  }, 0)
  return `INV-${year}-${String(max + 1).padStart(3, '0')}`
}

export function invoiceStatus(inv, today = todayStr()) {
  const t = calcTotals(inv)
  if (t.total > 0 && t.balance <= 0) return 'paid'
  if (t.balance > 0 && inv.dueDate && inv.dueDate < today) return 'overdue'
  if (t.paid > 0) return 'partial'
  return 'unpaid'
}
export const STATUS_LABEL = { paid: 'Paid', partial: 'Part paid', overdue: 'Overdue', unpaid: 'Unpaid' }
export const STATUS_TONE = { paid: 'success', partial: 'warning', overdue: 'danger', unpaid: 'neutral' }

/* ---------- Amount in words (Indian system) ---------- */
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
const under100 = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`)
const under1000 = (n) =>
  [n >= 100 && `${ONES[Math.floor(n / 100)]} Hundred`, n % 100 && under100(n % 100)].filter(Boolean).join(' ')

export function amountInWords(value) {
  let n = Math.round(Number(value) || 0)
  if (n <= 0) return 'Zero rupees only'
  const parts = []
  for (const [size, label] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']]) {
    const q = Math.floor(n / size)
    if (q) {
      parts.push(`${under1000(q)} ${label}`)
      n %= size
    }
  }
  if (n) parts.push(under1000(n))
  return `Rupees ${parts.join(' ')} only`
}

/* ---------- Building an invoice ---------- */

// Pull everything useful from an event (old or new field names)
export function fillFromEvent(e, clients) {
  const name = eventClient(e)
  const phone10 = last10(e.phone)
  const c =
    clients.find((x) => x.id === e.clientId) ||
    clients.find((x) => (phone10 && phone10 === last10(x.phone)) || (name && tr(x.name).toLowerCase() === name.toLowerCase()))
  const services = Object.keys(e.services || {}).filter((k) => e.services[k]).join(', ')
  const when = [dateSummary(e), timeRange(e)].filter(Boolean).join(', ')
  const total = Number(e.totalAmount) || 0
  const advance = Number(e.advance) || 0

  return {
    eventId: e.id,
    clientId: c?.id || e.clientId || '',
    billTo: { name: c?.name || name, phone: e.phone || c?.phone || '', email: c?.email || '', address: '' },
    eventInfo: { title: eventTitle(e), when, venue: e.venue || '' },
    items: [{ id: newId(), description: eventTitle(e), detail: services || eventKind(e), qty: 1, rate: total || '' }],
    payments: advance > 0 ? [{ id: newId(), label: 'Advance received', date: '', amount: advance }] : [],
  }
}

export function blankInvoice(defaults, studioName, number) {
  const d = defaults || {}
  return {
    number,
    eventId: '',
    clientId: '',
    issueDate: todayStr(),
    dueDate: '',
    billTo: { name: '', phone: '', email: '', address: '' },
    eventInfo: { title: '', when: '', venue: '' },
    studio: {
      name: studioName,
      address: d.studio?.address || '',
      phone: d.studio?.phone || '',
      email: d.studio?.email || '',
      gstin: d.studio?.gstin || '',
    },
    showLogo: true,
    items: [{ id: newId(), description: '', detail: '', qty: 1, rate: '' }],
    discount: '',
    taxRate: '',
    payments: [],
    paymentInfo: d.paymentInfo || '',
    notes: d.notes || '',
    terms: d.terms ?? DEFAULT_TERMS,
  }
}

// Saved invoice -> form values (fills any field an older invoice might lack)
export function invoiceToForm(inv, defaults, studioName) {
  const b = blankInvoice(defaults, studioName, inv.number || '')
  return {
    ...b,
    ...inv,
    billTo: { ...b.billTo, ...inv.billTo },
    eventInfo: { ...b.eventInfo, ...inv.eventInfo },
    studio: { ...b.studio, ...inv.studio },
    items: (inv.items || []).map((i) => ({ ...i, id: i.id || newId() })),
    payments: (inv.payments || []).map((p) => ({ ...p, id: p.id || newId() })),
  }
}