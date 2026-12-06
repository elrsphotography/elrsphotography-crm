import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { Loader2, MessageCircle, Pencil, Plus, Printer, Save, Trash2, X } from 'lucide-react'
import { db } from '../firebase'
import { addItem, removeItem, updateItem, useCollection, useDoc } from '../hooks'
import { useStudio } from '../StudioContext'
import { Badge, Button, EmptyState, Input, Modal, PageHeader, Panel, Select, StatCard, Textarea, toast } from '../components/ui'
import InvoiceSheet from '../components/InvoiceSheet'
import {
  DEFAULT_TERMS, STATUS_LABEL, STATUS_TONE, blankInvoice, calcTotals, fillFromEvent, invoiceStatus,
  invoiceToForm, lineAmount, newId, nextInvoiceNumber,
} from '../invoiceUtils'
import { byStart, cn, eventTitle, formatDate, formatINR, waLink } from '../utils'

const tr = (s) => (s || '').trim()

function Section({ title, hint, children }) {
  return (
    <section className="space-y-3 border-b border-neutral-100 pb-5 last:border-0">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        {hint && <p className="text-xs text-neutral-500">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

function InvoiceEditor({ editing, initial, events, clients, invoices, logo, bg, onClose }) {
  const [f, setF] = useState(initial)
  const [docId, setDocId] = useState(editing?.id || null)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [savingDefaults, setSavingDefaults] = useState(false)
  const [syncAdvance, setSyncAdvance] = useState(true)
  const [askRefill, setAskRefill] = useState(false)
  const [askClose, setAskClose] = useState(false)
  const [tab, setTab] = useState('edit')

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [])

  const patch = (p) => {
    setF((s) => ({ ...s, ...p }))
    setDirty(true)
  }
  const field = (k) => (e) => patch({ [k]: e.target.value })
  const nested = (group, k) => (e) => patch({ [group]: { ...f[group], [k]: e.target.value } })

  const ev = events.find((x) => x.id === f.eventId)
  const sortedEvents = useMemo(() => [...events].sort((a, b) => byStart(b, a)), [events])
  const sortedClients = useMemo(() => [...clients].sort((a, b) => (a.name || '').localeCompare(b.name || '')), [clients])
  const alreadyInvoiced = f.eventId && invoices.find((i) => i.eventId === f.eventId && i.id !== docId)
  const t = calcTotals(f)

  // Keep the event's advance in step with payments recorded here (optional)
  const evTotal = Number(ev?.totalAmount) || 0
  const advanceTarget = Math.min(t.paid, evTotal)
  const needSync = !!ev && evTotal > 0 && advanceTarget !== (Number(ev.advance) || 0)

  function applyEvent(e) {
    const fill = fillFromEvent(e, clients)
    patch({ ...fill, billTo: { ...fill.billTo, address: f.billTo.address } })
  }
  function pickEvent(e) {
    const id = e.target.value
    const found = events.find((x) => x.id === id)
    if (found) applyEvent(found)
    else patch({ eventId: '' })
  }
  function pickClient(e) {
    const c = clients.find((x) => x.id === e.target.value)
    if (c) patch({ clientId: c.id, billTo: { ...f.billTo, name: c.name || '', phone: c.phone || '', email: c.email || '' } })
    else patch({ clientId: '' })
  }

  const setLine = (id, p) => patch({ items: f.items.map((i) => (i.id === id ? { ...i, ...p } : i)) })
  const addLine = () => patch({ items: [...f.items, { id: newId(), description: '', detail: '', qty: 1, rate: '' }] })
  const removeLine = (id) => patch({ items: f.items.filter((i) => i.id !== id) })

  const setPay = (id, p) => patch({ payments: f.payments.map((x) => (x.id === id ? { ...x, ...p } : x)) })
  const addPay = () => patch({ payments: [...f.payments, { id: newId(), label: 'Payment received', date: '', amount: '' }] })
  const removePay = (id) => patch({ payments: f.payments.filter((x) => x.id !== id) })

  async function save() {
    const name = tr(f.billTo.name)
    const number = tr(f.number)
    if (!name) return toast('Enter who the invoice is billed to.', 'error')
    if (!number) return toast('Enter an invoice number.', 'error')
    if (invoices.some((i) => i.id !== docId && i.number === number))
      return toast(`Invoice number ${number} is already used.`, 'error')

    const items = f.items
      .filter((i) => tr(i.description) || Number(i.rate))
      .map((i) => ({ id: i.id, description: tr(i.description), detail: tr(i.detail), qty: Number(i.qty) || 0, rate: Number(i.rate) || 0 }))
    if (!items.length) return toast('Add at least one item.', 'error')

    const payments = f.payments
      .filter((p) => Number(p.amount))
      .map((p) => ({ id: p.id, label: tr(p.label), date: p.date || '', amount: Number(p.amount) || 0 }))

    const data = {
      number,
      eventId: f.eventId || '',
      clientId: f.clientId || '',
      clientName: name,
      issueDate: f.issueDate || '',
      dueDate: f.dueDate || '',
      billTo: { name, phone: tr(f.billTo.phone), email: tr(f.billTo.email), address: tr(f.billTo.address) },
      eventInfo: { title: tr(f.eventInfo.title), when: tr(f.eventInfo.when), venue: tr(f.eventInfo.venue) },
      studio: {
        name: tr(f.studio.name),
        address: tr(f.studio.address),
        phone: tr(f.studio.phone),
        email: tr(f.studio.email),
        gstin: tr(f.studio.gstin),
      },
      showLogo: !!f.showLogo,
      items,
      discount: Number(f.discount) || 0,
      taxRate: Number(f.taxRate) || 0,
      payments,
      paymentInfo: tr(f.paymentInfo),
      notes: tr(f.notes),
      terms: tr(f.terms),
    }

    setBusy(true)
    try {
      if (docId) await updateItem('invoices', docId, data)
      else setDocId((await addItem('invoices', data)).id)
      if (needSync && syncAdvance) await updateItem('events', f.eventId, { advance: advanceTarget })
      setDirty(false)
      toast('Invoice saved')
    } catch (err) {
      console.error(err)
      toast('Could not save the invoice. Try again.', 'error')
    }
    setBusy(false)
  }

  async function saveDefaults() {
    setSavingDefaults(true)
    try {
      await setDoc(
        doc(db, 'settings', 'invoiceDefaults'),
        {
          terms: tr(f.terms),
          notes: tr(f.notes),
          paymentInfo: tr(f.paymentInfo),
          studio: { address: tr(f.studio.address), phone: tr(f.studio.phone), email: tr(f.studio.email), gstin: tr(f.studio.gstin) },
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
      toast('Saved as the default for new invoices')
    } catch (err) {
      console.error(err)
      toast('Could not save the defaults.', 'error')
    }
    setSavingDefaults(false)
  }

  // The PDF file name comes from the page title
  function print() {
    const prev = document.title
    document.title = `Invoice ${f.number} - ${f.billTo.name}`.trim()
    const restore = () => {
      document.title = prev
      window.removeEventListener('afterprint', restore)
    }
    window.addEventListener('afterprint', restore)
    window.print()
  }

  const requestClose = () => (dirty ? setAskClose(true) : onClose())

  return (
    <>
      <div className="fixed inset-0 z-50 flex flex-col bg-neutral-100">
        {/* Top bar */}
        <div className="flex shrink-0 items-center gap-2 border-b border-neutral-200 bg-white px-3 py-2.5 sm:px-4">
          <button onClick={requestClose} className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100" aria-label="Close editor">
            <X className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-lg font-semibold">
              {docId ? 'Edit invoice' : 'New invoice'} <span className="text-neutral-400">{f.number}</span>
            </h2>
            {askClose ? (
              <p className="flex items-center gap-2 text-xs text-amber-700">
                Discard unsaved changes?
                <button onClick={onClose} className="font-semibold underline">Discard</button>
                <button onClick={() => setAskClose(false)} className="font-semibold underline">Keep editing</button>
              </p>
            ) : (
              dirty && <p className="text-xs text-amber-700">Unsaved changes</p>
            )}
          </div>
          <Button variant="secondary" onClick={print}>
            <Printer className="h-4 w-4" /> <span className="hidden sm:inline">Print or save PDF</span><span className="sm:hidden">Print</span>
          </Button>
          <Button loading={busy} onClick={save}>
            <Save className="h-4 w-4" /> Save
          </Button>
        </div>

        {/* Mobile tabs */}
        <div className="flex shrink-0 gap-1 border-b border-neutral-200 bg-white px-3 py-2 lg:hidden">
          {[['edit', 'Edit'], ['preview', 'Preview']].map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={cn('rounded-lg px-4 py-1.5 text-sm font-medium', tab === k ? 'bg-ink text-white' : 'text-neutral-600')}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex min-h-0 flex-1">
          {/* Form */}
          <div
            className={cn(
              'custom-scrollbar w-full shrink-0 space-y-5 overflow-y-auto bg-white p-4 lg:w-[440px] lg:border-r lg:border-neutral-200',
              tab === 'preview' && 'hidden lg:block'
            )}
          >
            <Section title="Event and client" hint="Choosing an event fills the details below. You can still edit everything.">
              <Select label="Event" value={f.eventId} onChange={pickEvent}>
                <option value="">No event (free-form invoice)</option>
                {sortedEvents.map((e) => (
                  <option key={e.id} value={e.id}>{eventTitle(e)}, {formatDate(e.date)}</option>
                ))}
              </Select>
              {alreadyInvoiced && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
                  Invoice {alreadyInvoiced.number} already exists for this event.
                </p>
              )}
              {ev &&
                (askRefill ? (
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-neutral-600">Replace client, items and payments?</span>
                    <Button variant="secondary" className="px-3 py-1" onClick={() => { applyEvent(ev); setAskRefill(false) }}>
                      Yes, refill
                    </Button>
                    <Button variant="ghost" className="px-3 py-1" onClick={() => setAskRefill(false)}>Cancel</Button>
                  </div>
                ) : (
                  <Button variant="ghost" className="px-0" onClick={() => setAskRefill(true)}>Refill from event</Button>
                ))}

              <Select label="Client" value={f.clientId} onChange={pickClient}>
                <option value="">Not in the client list</option>
                {sortedClients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}{c.phone ? `, ${c.phone}` : ''}</option>
                ))}
              </Select>
              <Input label="Billed to (name)" value={f.billTo.name} onChange={nested('billTo', 'name')} />
              <div className="grid grid-cols-2 gap-3">
                <Input label="Phone" type="tel" value={f.billTo.phone} onChange={nested('billTo', 'phone')} />
                <Input label="Email" type="email" value={f.billTo.email} onChange={nested('billTo', 'email')} />
              </div>
              <Textarea label="Address" rows={2} value={f.billTo.address} onChange={nested('billTo', 'address')}
                placeholder="Optional, printed on this invoice only" />
            </Section>

            <Section title="Invoice">
              <div className="grid grid-cols-3 gap-3">
                <Input label="Number" value={f.number} onChange={field('number')} />
                <Input label="Issue date" type="date" value={f.issueDate} onChange={field('issueDate')} />
                <Input label="Due date" type="date" value={f.dueDate} onChange={field('dueDate')} />
              </div>
              <p className="text-xs text-neutral-400">With no due date, the invoice says "Due on receipt".</p>
            </Section>

            <Section title="Event shown on the invoice">
              <Input label="Event" value={f.eventInfo.title} onChange={nested('eventInfo', 'title')} />
              <Input label="Date and time" value={f.eventInfo.when} onChange={nested('eventInfo', 'when')} />
              <Input label="Venue" value={f.eventInfo.venue} onChange={nested('eventInfo', 'venue')} />
            </Section>

            <Section title="Items">
              {f.items.map((i, n) => (
                <div key={i.id} className="space-y-2 rounded-lg border border-neutral-200 p-3">
                  <div className="flex items-start gap-2">
                    <div className="flex-1">
                      <Input label={`Item ${n + 1}`} value={i.description} onChange={(e) => setLine(i.id, { description: e.target.value })} />
                    </div>
                    <button onClick={() => removeLine(i.id)} aria-label={`Remove item ${n + 1}`}
                      className="mt-6 rounded-lg p-2 text-neutral-500 hover:bg-red-50 hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <Input label="Details" value={i.detail} placeholder="Optional, e.g. services included"
                    onChange={(e) => setLine(i.id, { detail: e.target.value })} />
                  <div className="grid grid-cols-3 gap-2">
                    <Input label="Qty" type="number" min="0" step="any" value={i.qty} onChange={(e) => setLine(i.id, { qty: e.target.value })} />
                    <Input label="Rate (₹)" type="number" min="0" value={i.rate} onChange={(e) => setLine(i.id, { rate: e.target.value })} />
                    <div>
                      <p className="mb-1 text-xs font-medium text-neutral-700">Amount</p>
                      <p className="py-2 text-sm font-medium">{formatINR(lineAmount(i))}</p>
                    </div>
                  </div>
                </div>
              ))}
              <Button variant="secondary" onClick={addLine}><Plus className="h-4 w-4" /> Add item</Button>
              <div className="grid grid-cols-2 gap-3">
                <Input label="Discount (₹)" type="number" min="0" value={f.discount} onChange={field('discount')} />
                <Input label="GST (%)" type="number" min="0" step="any" value={f.taxRate} onChange={field('taxRate')}
                  hint="Leave empty for no tax" />
              </div>
            </Section>

            <Section title="Payments received" hint="The event's advance is added automatically.">
              {f.payments.map((p) => (
                <div key={p.id} className="space-y-2 rounded-lg border border-neutral-200 p-3">
                  <div className="flex items-start gap-2">
                    <div className="flex-1">
                      <Input label="Description" value={p.label} onChange={(e) => setPay(p.id, { label: e.target.value })} />
                    </div>
                    <button onClick={() => removePay(p.id)} aria-label="Remove payment"
                      className="mt-6 rounded-lg p-2 text-neutral-500 hover:bg-red-50 hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Input label="Date" type="date" value={p.date} onChange={(e) => setPay(p.id, { date: e.target.value })} />
                    <Input label="Amount (₹)" type="number" min="0" value={p.amount} onChange={(e) => setPay(p.id, { amount: e.target.value })} />
                  </div>
                </div>
              ))}
              <Button variant="secondary" onClick={addPay}><Plus className="h-4 w-4" /> Add payment</Button>
              <p className="text-sm">
                <span className="text-neutral-500">Total {formatINR(t.total)}, received {formatINR(t.paid)}, </span>
                <span className="font-semibold">balance {formatINR(t.balance)}</span>
              </p>
              {needSync && (
                <label className="flex items-start gap-2 text-sm text-neutral-600">
                  <input type="checkbox" className="mt-1" checked={syncAdvance} onChange={(e) => setSyncAdvance(e.target.checked)} />
                  When saving, also set the event's advance to {formatINR(advanceTarget)} so Dashboard and Clients balances match
                </label>
              )}
            </Section>

            <Section title="Payment details and notes">
              <Textarea label="Payment details" rows={3} value={f.paymentInfo} onChange={field('paymentInfo')}
                placeholder={'UPI: name@bank\nAccount name, number, IFSC'} />
              <Textarea label="Notes" rows={2} value={f.notes} onChange={field('notes')} placeholder="Optional" />
            </Section>

            <Section title="Terms and conditions" hint="One term per line. They print as a numbered list.">
              <Textarea rows={10} value={f.terms} onChange={field('terms')} aria-label="Terms and conditions" />
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => patch({ terms: DEFAULT_TERMS })}>Reset to standard terms</Button>
                <Button variant="secondary" loading={savingDefaults} onClick={saveDefaults}>Save as my defaults</Button>
              </div>
              <p className="text-xs text-neutral-400">
                "Save as my defaults" stores these terms, notes, payment details and the studio details below for every new invoice.
              </p>
            </Section>

            <Section title="Studio details on the invoice">
              <Input label="Studio name" value={f.studio.name} onChange={nested('studio', 'name')} />
              <Textarea label="Address" rows={2} value={f.studio.address} onChange={nested('studio', 'address')} />
              <div className="grid grid-cols-2 gap-3">
                <Input label="Phone" value={f.studio.phone} onChange={nested('studio', 'phone')} />
                <Input label="Email" value={f.studio.email} onChange={nested('studio', 'email')} />
              </div>
              <Input label="GSTIN" value={f.studio.gstin} onChange={nested('studio', 'gstin')} hint="Optional" />
              {logo && (
                <label className="flex items-center gap-2 text-sm text-neutral-600">
                  <input type="checkbox" checked={!!f.showLogo} onChange={(e) => patch({ showLogo: e.target.checked })} />
                  Show the studio logo
                </label>
              )}
            </Section>
          </div>

          {/* Live preview */}
          <div className={cn('custom-scrollbar min-w-0 flex-1 overflow-auto p-4 sm:p-8', tab === 'edit' && 'hidden lg:block')}>
            <InvoiceSheet inv={f} logo={logo} bg={bg} />
          </div>
        </div>
      </div>

      {/* Print copy: hidden on screen, the only thing shown when printing */}
      {createPortal(
        <div className="print-only">
          <InvoiceSheet inv={f} logo={logo} bg={bg} />
        </div>,
        document.body
      )}
    </>
  )
}

export default function Invoices() {
  const { data: invoices, loading } = useCollection('invoices')
  const { data: events, loading: eventsLoading } = useCollection('events')
  const { data: clients, loading: clientsLoading } = useCollection('clients')
  const { data: defaults, loading: defaultsLoading } = useDoc('settings/invoiceDefaults')
  const { data: bgDoc } = useDoc('settings/invoiceBg')
  const { name, logo } = useStudio()
  const [params, setParams] = useSearchParams()
  const [editor, setEditor] = useState(null) // { editing, initial }
  const [q, setQ] = useState('')
  const [tab, setTab] = useState('all')
  const [del, setDel] = useState(null)
  const [deleting, setDeleting] = useState(false)

  function openNew(ev) {
    const base = blankInvoice(defaults, name, nextInvoiceNumber(invoices))
    setEditor({ editing: null, initial: ev ? { ...base, ...fillFromEvent(ev, clients) } : base })
  }
  const openEdit = (inv) => setEditor({ editing: inv, initial: invoiceToForm(inv, defaults, name) })

  // Links like /invoices?new=1&event=ID open a new invoice filled from that event
  useEffect(() => {
    if (loading || eventsLoading || clientsLoading || defaultsLoading || params.get('new') !== '1') return
    openNew(events.find((x) => x.id === params.get('event')))
    setParams({}, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, eventsLoading, clientsLoading, defaultsLoading, params])

  const rows = useMemo(
    () =>
      invoices
        .map((inv) => ({ inv, t: calcTotals(inv), status: invoiceStatus(inv) }))
        .sort(
          (a, b) =>
            (b.inv.issueDate || '').localeCompare(a.inv.issueDate || '') ||
            (b.inv.number || '').localeCompare(a.inv.number || '')
        ),
    [invoices]
  )

  const totals = useMemo(
    () => ({
      invoiced: rows.reduce((s, r) => s + r.t.total, 0),
      received: rows.reduce((s, r) => s + r.t.paid, 0),
      outstanding: rows.reduce((s, r) => s + r.t.balance, 0),
    }),
    [rows]
  )

  const TABS = [
    ['all', 'All', rows.length],
    ['unpaid', 'Unpaid', rows.filter((r) => r.status !== 'paid').length],
    ['paid', 'Paid', rows.filter((r) => r.status === 'paid').length],
  ]
  const needle = q.trim().toLowerCase()
  const shown = rows.filter(
    (r) =>
      (tab === 'all' || (tab === 'paid' ? r.status === 'paid' : r.status !== 'paid')) &&
      (!needle ||
        [r.inv.number, r.inv.billTo?.name, r.inv.clientName, r.inv.eventInfo?.title].join(' ').toLowerCase().includes(needle))
  )

  async function confirmDelete() {
    setDeleting(true)
    try {
      await removeItem('invoices', del.id)
      toast('Invoice deleted')
      setDel(null)
    } catch (err) {
      console.error(err)
      toast('Could not delete the invoice.', 'error')
    }
    setDeleting(false)
  }

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-neutral-400" />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Invoices"
        subtitle={`${invoices.length} ${invoices.length === 1 ? 'invoice' : 'invoices'}`}
        action={<Button onClick={() => openNew()}><Plus className="h-4 w-4" /> New invoice</Button>}
      />

      {invoices.length === 0 ? (
        <EmptyState
          title="No invoices yet"
          text="Create an invoice from any event. The client, event details and advance fill in automatically."
          action={<Button onClick={() => openNew()}>Create your first invoice</Button>}
        />
      ) : (
        <>
          <Panel className="mb-4 grid grid-cols-3 divide-x divide-neutral-100">
            <StatCard label="Invoiced" value={formatINR(totals.invoiced)} />
            <StatCard label="Received" value={formatINR(totals.received)} />
            <StatCard label="Outstanding" value={formatINR(totals.outstanding)} />
          </Panel>

          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-1 overflow-x-auto">
              {TABS.map(([key, label, count]) => (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  className={cn(
                    'shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                    tab === key ? 'bg-ink text-white' : 'text-neutral-600 hover:bg-neutral-100'
                  )}
                >
                  {label}
                  <span className={cn('ml-1.5 text-xs', tab === key ? 'text-neutral-300' : 'text-neutral-400')}>{count}</span>
                </button>
              ))}
            </div>
            <div className="sm:w-72">
              <Input placeholder="Search by number, client or event" value={q}
                onChange={(e) => setQ(e.target.value)} aria-label="Search invoices" />
            </div>
          </div>

          {shown.length === 0 ? (
            <EmptyState
              title="No invoices match"
              text="Try a different search or view."
              action={<Button variant="secondary" onClick={() => { setQ(''); setTab('all') }}>Show all invoices</Button>}
            />
          ) : (
            <Panel>
              <ul className="divide-y divide-neutral-100">
                {shown.map(({ inv, t, status }) => {
                  const who = inv.billTo?.name || inv.clientName
                  const wa = waLink(
                    inv.billTo?.phone,
                    `Hi ${who}, invoice ${inv.number} from ${inv.studio?.name || name}: total ${formatINR(t.total)}${
                      t.balance > 0 ? `, balance due ${formatINR(t.balance)}` : ', paid in full. Thank you!'
                    }.`
                  )
                  return (
                    <li key={inv.id} className="flex items-center gap-3 px-4 py-3">
                      <button onClick={() => openEdit(inv)} className="min-w-0 flex-1 text-left">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium">{inv.number}</span>
                          <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>
                        </div>
                        <p className="truncate text-xs text-neutral-500">
                          {[who, inv.eventInfo?.title].filter(Boolean).join(', ')}
                        </p>
                        <p className="text-xs text-neutral-400">{formatDate(inv.issueDate)}</p>
                      </button>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-medium">{formatINR(t.total)}</p>
                        <p className={cn('text-xs', t.balance > 0 ? 'font-medium text-amber-700' : 'text-emerald-700')}>
                          {t.balance > 0 ? `${formatINR(t.balance)} due` : 'Paid'}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-0.5">
                        {wa && (
                          <a href={wa} target="_blank" rel="noreferrer" aria-label={`Message ${who} on WhatsApp`}
                            className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-ink">
                            <MessageCircle className="h-4 w-4" />
                          </a>
                        )}
                        <button onClick={() => openEdit(inv)} aria-label="Edit invoice"
                          className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-ink">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button onClick={() => setDel(inv)} aria-label="Delete invoice"
                          className="rounded-lg p-2 text-neutral-500 hover:bg-red-50 hover:text-red-600">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </Panel>
          )}
        </>
      )}

      {editor && (
        <InvoiceEditor
          editing={editor.editing}
          initial={editor.initial}
          events={events}
          clients={clients}
          invoices={invoices}
          logo={logo}
          bg={bgDoc?.image || ''}
          onClose={() => setEditor(null)}
        />
      )}

      <Modal open={!!del} onClose={() => setDel(null)} title="Delete this invoice?" size="sm">
        <p className="text-sm text-neutral-600">
          Invoice {del?.number} will be removed permanently. The event and its payments are not affected. This cannot be undone.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDel(null)}>Keep invoice</Button>
          <Button variant="danger" loading={deleting} onClick={confirmDelete}>Delete invoice</Button>
        </div>
      </Modal>
    </div>
  )
}