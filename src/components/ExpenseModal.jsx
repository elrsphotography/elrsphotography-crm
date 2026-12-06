import { useMemo, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button, Input, Modal, Select, Textarea, toast } from './ui'
import { addItem, addMany, updateItem } from '../hooks'
import {
  PAYMENT_MODES, byStart, eventTitle, formatDate, formatINR, parseCrew, sumBy, todayStr,
} from '../utils'

// Description hints per category (shown as suggestions while typing)
const SUGGEST = {
  'Crew payment': ['Photographer payment', 'Videographer payment', 'Candid photographer payment', 'Drone operator payment', 'Assistant payment'],
  'Food and refreshments': ['Lunch for crew', 'Dinner for crew', 'Tea and snacks', 'Water bottles'],
  'Travel and fuel': ['Fuel', 'Vehicle rent', 'Toll and parking', 'Train or bus tickets'],
  'Printing and albums': ['Album printing', 'Photo frames', 'Canvas prints', 'Pen drive and packaging'],
  'Equipment rental': ['Lens rental', 'Drone rental', 'Lighting rental', 'Gimbal rental'],
  'Outsourced editing': ['Photo retouching', 'Video editing', 'Album design'],
  Accommodation: ['Hotel stay', 'Lodge for crew'],
}


const NEW_CATEGORY = '__new__'

/* ---------- Category dropdown where the studio can add (and tidy) its own ---------- */
function CategoryPicker({ value, onChange, cats }) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [manage, setManage] = useState(false)
  const [busy, setBusy] = useState(false)

  async function create() {
    if (!name.trim()) return
    setBusy(true)
    try {
      const added = await cats.add(name)
      if (added) { onChange(added); setAdding(false); setName('') }
    } catch (err) {
      console.error(err)
      toast('Could not add the category. Check your connection.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <Select
        label="Category"
        value={adding ? NEW_CATEGORY : value}
        onChange={(e) => {
          if (e.target.value === NEW_CATEGORY) setAdding(true)
          else { setAdding(false); onChange(e.target.value) }
        }}
      >
        {cats.categories.map((c) => <option key={c}>{c}</option>)}
        <option value={NEW_CATEGORY}>+ Add a new category</option>
      </Select>

      {adding && (
        <div className="mt-2 flex gap-2">
          <input
            autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); create() } }}
            placeholder="e.g. Drone battery, Pooja items"
            className="min-w-0 flex-1 rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-ink focus:ring-1 focus:ring-ink"
          />
          <Button type="button" onClick={create} loading={busy}>Add</Button>
          <Button type="button" variant="ghost" onClick={() => { setAdding(false); setName('') }}>Cancel</Button>
        </div>
      )}

      <button type="button" onClick={() => setManage((v) => !v)} className="mt-1.5 text-xs text-neutral-500 underline hover:text-ink">
        {manage ? 'Hide category list' : 'Manage categories'}
      </button>
      {manage && (
        <ul className="custom-scrollbar mt-2 max-h-40 divide-y divide-neutral-100 overflow-y-auto rounded-lg border border-neutral-200">
          {cats.categories.map((c) => {
            const used = cats.usage(c)
            return (
              <li key={c} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm">
                <span className="truncate">{c}</span>
                <span className="flex shrink-0 items-center gap-2">
                  {used > 0 && <span className="text-[11px] text-neutral-400">{used} in use</span>}
                  <button
                    type="button" disabled={used > 0}
                    title={used > 0 ? 'Used by existing expenses, so it cannot be removed' : 'Remove this category'}
                    aria-label={`Remove ${c}`}
                    onClick={() => cats.remove(c).catch(() => toast('Could not remove it.', 'error'))}
                    className="rounded p-1 text-neutral-400 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-neutral-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/* ---------- Add or edit one expense ---------- */
export default function ExpenseModal({ expense, presetEventId, events, crew, expenses, cats, onClose }) {
  const [f, setF] = useState(() => ({
    eventId: expense?.eventId ?? presetEventId ?? '',
    category: expense?.category || (cats.categories.includes('Food and refreshments') ? 'Food and refreshments' : cats.categories[0] || 'Other'),
    description: expense?.description || '',
    qty: expense?.qty ?? '',
    rate: expense?.rate ?? '',
    amount: expense?.amount ?? '',
    date: expense?.date || todayStr(),
    payee: expense?.payee || '',
    status: expense?.status || 'Paid',
    paymentMode: expense?.paymentMode || 'Cash',
    notes: expense?.notes || '',
  }))
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((v) => ({ ...v, [k]: e.target.value }))

  const calc = (Number(f.qty) || 0) * (Number(f.rate) || 0)
  const amount = calc > 0 ? calc : Number(f.amount) || 0

  const sortedEvents = useMemo(() => [...events].sort((a, b) => byStart(b, a)), [events])
  const payees = useMemo(
    () => [...new Set([...crew.map((c) => c.name), ...expenses.map((x) => x.payee)].filter(Boolean))],
    [crew, expenses]
  )

  async function submit(e) {
    e.preventDefault()
    if (amount <= 0) return toast('Enter an amount greater than zero.', 'error')
    setBusy(true)
    try {
      const linked = events.find((ev) => ev.id === f.eventId)
      const payload = {
        eventId: f.eventId || null,
        eventName: linked ? eventTitle(linked) : '',
        category: f.category,
        description: f.description.trim(),
        qty: Number(f.qty) || null,
        rate: Number(f.rate) || null,
        amount,
        date: f.date,
        payee: f.payee.trim(),
        status: f.status,
        paymentMode: f.paymentMode,
        notes: f.notes.trim(),
      }
      if (expense?.id) await updateItem('expenses', expense.id, payload)
      else await addItem('expenses', payload)
      toast(expense?.id ? 'Expense updated' : 'Expense added')
      onClose()
    } catch (err) {
      console.error(err)
      toast('Could not save. Check your connection.', 'error')
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={expense?.id ? 'Edit expense' : 'Add expense'} size="lg">
      <form onSubmit={submit} className="space-y-4">
        <Select label="Event" value={f.eventId} onChange={set('eventId')}
          hint="Pick the event this cost belongs to, or leave as a studio expense (rent, software, salaries).">
          <option value="">Studio expense (no event)</option>
          {sortedEvents.map((ev) => (
            <option key={ev.id} value={ev.id}>{eventTitle(ev)} ({formatDate(ev.date)})</option>
          ))}
        </Select>

        <div className="grid gap-4 sm:grid-cols-2">
          <CategoryPicker value={f.category} onChange={(c) => setF((v) => ({ ...v, category: c }))} cats={cats} />
          <div>
            <Input label="Description" list="exp-suggest" value={f.description} onChange={set('description')}
              placeholder="What was this for?" />
            <datalist id="exp-suggest">
              {(SUGGEST[f.category] || []).map((s) => <option key={s} value={s} />)}
            </datalist>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Input label="Quantity" type="number" min="0" step="any" value={f.qty} onChange={set('qty')} placeholder="Optional" />
          <Input label="Rate per unit (₹)" type="number" min="0" step="any" value={f.rate} onChange={set('rate')} placeholder="Optional" />
          <Input label="Amount (₹) *" type="number" min="0" step="any" value={calc > 0 ? calc : f.amount}
            onChange={set('amount')} disabled={calc > 0} hint={calc > 0 ? 'Quantity × rate' : ''} placeholder="0" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Input label="Paid to" list="exp-payees" value={f.payee} onChange={set('payee')} placeholder="Crew member or vendor" />
            <datalist id="exp-payees">{payees.map((p) => <option key={p} value={p} />)}</datalist>
          </div>
          <Input label="Date" type="date" required value={f.date} onChange={set('date')} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Status" value={f.status} onChange={set('status')}>
            <option value="Paid">Paid</option>
            <option value="Pending">Pending, still to pay</option>
          </Select>
          <Select label="Payment mode" value={f.paymentMode} onChange={set('paymentMode')}>
            {PAYMENT_MODES.map((m) => <option key={m}>{m}</option>)}
          </Select>
        </div>

        <Textarea label="Notes" value={f.notes} onChange={set('notes')} rows={2} placeholder="Bill number, remarks (optional)" />

        <div className="flex items-center justify-between gap-3 border-t border-neutral-100 pt-4">
          <p className="text-sm text-neutral-500">Total <span className="font-display text-lg font-semibold text-ink">{formatINR(amount)}</span></p>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={busy}>{expense?.id ? 'Save changes' : 'Add expense'}</Button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

/* ---------- Pay every assigned crew member in one go ---------- */
export function CrewPayoutModal({ event, expenses, onClose }) {
  const [rows, setRows] = useState(() =>
    (event.assignedCrew || []).map((s) => ({ ...parseCrew(s), amount: '', paid: false }))
  )
  const [fill, setFill] = useState('')
  const [busy, setBusy] = useState(false)

  const already = (name) =>
    sumBy(expenses.filter((x) => x.eventId === event.id && x.category === 'Crew payment' && x.payee === name), (x) => x.amount)
  const patch = (i, p) => setRows((r) => r.map((row, idx) => (idx === i ? { ...row, ...p } : row)))
  const total = sumBy(rows, (r) => r.amount)

  async function save() {
    const items = rows
      .filter((r) => Number(r.amount) > 0)
      .map((r) => ({
        eventId: event.id,
        eventName: eventTitle(event),
        category: 'Crew payment',
        description: r.role ? `${r.role} payment` : 'Crew payment',
        qty: null, rate: null,
        amount: Number(r.amount),
        date: todayStr(),
        payee: r.name,
        status: r.paid ? 'Paid' : 'Pending',
        paymentMode: 'Cash',
        notes: '',
      }))
    if (!items.length) return toast('Enter an amount for at least one person.', 'error')
    setBusy(true)
    try {
      await addMany('expenses', items)
      toast(`${items.length} crew ${items.length === 1 ? 'payment' : 'payments'} added`)
      onClose()
    } catch (err) {
      console.error(err)
      toast('Could not save. Check your connection.', 'error')
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={onClose} title="Crew payouts" size="lg">
      <p className="mb-4 text-sm text-neutral-500">{eventTitle(event)}, {formatDate(event.date)}</p>

      {rows.length === 0 ? (
        <p className="rounded-lg bg-neutral-50 p-4 text-sm text-neutral-600">
          No crew is assigned to this event. Assign crew on the Events page, or add each payment as a normal expense.
        </p>
      ) : (
        <>
          <div className="mb-3 flex items-end gap-2">
            <div className="w-40">
              <Input label="Same amount for everyone" type="number" min="0" value={fill} onChange={(e) => setFill(e.target.value)} placeholder="₹" />
            </div>
            <Button variant="secondary" onClick={() => setRows((r) => r.map((x) => ({ ...x, amount: fill })))}>Apply to all</Button>
          </div>

          <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">
            {rows.map((r, i) => (
              <li key={`${r.name}-${i}`} className="flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{r.name}</p>
                  <p className="truncate text-xs text-neutral-500">
                    {r.role}{already(r.name) > 0 ? `, already recorded ${formatINR(already(r.name))}` : ''}
                  </p>
                </div>
                <input type="number" min="0" value={r.amount} onChange={(e) => patch(i, { amount: e.target.value })}
                  placeholder="₹ amount" aria-label={`Amount for ${r.name}`}
                  className="w-28 rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-ink focus:ring-1 focus:ring-ink" />
                <label className="flex items-center gap-1.5 text-xs text-neutral-600">
                  <input type="checkbox" checked={r.paid} onChange={(e) => patch(i, { paid: e.target.checked })} /> Paid
                </label>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-neutral-100 pt-4">
        <p className="text-sm text-neutral-500">Total <span className="font-display text-lg font-semibold text-ink">{formatINR(total)}</span></p>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          {rows.length > 0 && <Button onClick={save} loading={busy}>Add payments</Button>}
        </div>
      </div>
    </Modal>
  )
}