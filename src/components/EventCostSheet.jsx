import { useState } from 'react'
import { Download, Pencil, Plus, Trash2, Users, X } from 'lucide-react'
import { Badge, Button, Input, toast } from './ui'
import { updateItem } from '../hooks'
import {
  cn, downloadCSV, eventClient, eventTitle, formatDate, formatINR, isPending, statusTone, sumBy,
} from '../utils'

const SHADES = ['#0a0a0a', '#262626', '#404040', '#595959', '#737373', '#8c8c8c', '#a6a6a6', '#bfbfbf', '#d4d4d4', '#e5e5e5']

// Right-hand panel with the complete money story of one event
export default function EventCostSheet({ row, onClose, onAdd, onCrew, onEdit, onTogglePaid, onDelete }) {
  const { event: e, income, spent, profit, margin, pending, list, budget, segments } = row
  const [form, setForm] = useState({
    totalAmount: String(e.totalAmount ?? ''),
    advance: String(e.advance ?? ''),
    budget: String(e.budget ?? ''),
  })
  const [busy, setBusy] = useState(false)
  const set = (k) => (ev) => setForm((f) => ({ ...f, [k]: ev.target.value }))
  const dirty =
    (Number(form.totalAmount) || 0) !== (Number(e.totalAmount) || 0) ||
    (Number(form.advance) || 0) !== (Number(e.advance) || 0) ||
    (Number(form.budget) || 0) !== (Number(e.budget) || 0)
  const clientBalance = Math.max((Number(e.totalAmount) || 0) - (Number(e.advance) || 0), 0)

  async function saveIncome() {
    setBusy(true)
    try {
      await updateItem('events', e.id, {
        totalAmount: Number(form.totalAmount) || 0,
        advance: Number(form.advance) || 0,
        budget: Number(form.budget) || 0,
      })
      toast('Income and budget saved')
    } catch (err) {
      console.error(err)
      toast('Could not save. Check your connection.', 'error')
    } finally {
      setBusy(false)
    }
  }

  function exportCSV() {
    downloadCSV(`${eventTitle(e).replace(/[^\w]+/g, '_')}_costs.csv`, [
      ['Event', eventTitle(e)], ['Date', e.date], ['Client', eventClient(e)],
      ['Agreed amount', income], ['Received so far', e.advance || 0], [],
      ['Date', 'Category', 'Description', 'Paid to', 'Amount', 'Status'],
      ...list.map((x) => [x.date, x.category, x.description, x.payee, x.amount, x.status || 'Paid']),
      [], ['Total spent', spent], ['Profit', profit],
    ])
  }

  const groups = segments.map((s) => ({ ...s, lines: list.filter((x) => (x.category || 'Other') === s.name).sort((a, b) => (b.date || '').localeCompare(a.date || '')) }))
  const overBudget = budget > 0 && spent > budget

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Event costs">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-neutral-200 p-5">
          <div className="min-w-0">
            <h3 className="truncate font-display text-xl font-semibold">{eventTitle(e)}</h3>
            <p className="mt-0.5 truncate text-sm text-neutral-500">
              {[eventClient(e), formatDate(e.date), e.venue].filter(Boolean).join(', ')}
            </p>
            <div className="mt-2"><Badge tone={statusTone(e.status)}>{e.status || 'Enquiry'}</Badge></div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="custom-scrollbar flex-1 space-y-6 overflow-y-auto p-5">
          {/* Profit */}
          <section className="grain dark-surface rounded-xl bg-ink p-5 text-white">
            <p className="text-xs text-neutral-400">Profit on this event</p>
            <div className="mt-1 flex items-end justify-between gap-3">
              <p className={cn('font-display text-4xl font-bold leading-none', profit < 0 && 'text-red-400')}>{formatINR(profit)}</p>
              {margin !== null && <Badge tone={profit < 0 ? 'danger' : margin < 20 ? 'warning' : 'success'}>{Math.round(margin)}% margin</Badge>}
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
              <div><p className="text-xs text-neutral-400">Income</p><p className="font-semibold">{formatINR(income)}</p></div>
              <div><p className="text-xs text-neutral-400">Spent</p><p className="font-semibold">{formatINR(spent)}</p></div>
              <div><p className="text-xs text-neutral-400">Still to pay</p><p className="font-semibold">{formatINR(pending)}</p></div>
            </div>
            {budget > 0 && (
              <div className="mt-4">
                <div className="mb-1 flex justify-between text-xs text-neutral-400">
                  <span>Budget {formatINR(budget)}</span>
                  <span className={overBudget ? 'font-medium text-red-400' : ''}>
                    {overBudget ? `${formatINR(spent - budget)} over` : `${formatINR(budget - spent)} left`}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
                  <div className={cn('h-full rounded-full', overBudget ? 'bg-red-400' : 'bg-white')}
                    style={{ width: `${Math.min((spent / budget) * 100, 100)}%` }} />
                </div>
              </div>
            )}
          </section>

          {/* Income */}
          <section>
            <h4 className="mb-3 text-sm font-semibold">Income and budget</h4>
            <div className="grid gap-3 sm:grid-cols-3">
              <Input label="Agreed with client (₹)" type="number" min="0" value={form.totalAmount} onChange={set('totalAmount')} />
              <Input label="Received so far (₹)" type="number" min="0" value={form.advance} onChange={set('advance')} />
              <Input label="Planned cost budget (₹)" type="number" min="0" value={form.budget} onChange={set('budget')} placeholder="Optional" />
            </div>
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="text-xs text-neutral-500">Client still owes <span className="font-semibold text-ink">{formatINR(clientBalance)}</span></p>
              <Button onClick={saveIncome} loading={busy} disabled={!dirty}>Save</Button>
            </div>
          </section>

          {/* Expenses */}
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold">Expenses <span className="font-normal text-neutral-400">{list.length}</span></h4>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={onCrew}><Users className="h-4 w-4" /> Crew payouts</Button>
                <Button onClick={onAdd}><Plus className="h-4 w-4" /> Add expense</Button>
              </div>
            </div>

            {list.length === 0 ? (
              <p className="rounded-lg border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-500">
                Nothing spent yet. Add food, travel, printing or crew costs as they happen.
              </p>
            ) : (
              <div className="space-y-5">
                {groups.map((g, gi) => (
                  <div key={g.name}>
                    <div className="mb-1 flex items-center justify-between border-b border-neutral-200 pb-1.5">
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SHADES[Math.min(gi, SHADES.length - 1)] }} />
                        {g.name}
                      </span>
                      <span className="text-sm">
                        <span className="font-semibold">{formatINR(g.amount)}</span>
                        <span className="ml-1.5 text-xs text-neutral-400">{spent ? Math.round((g.amount / spent) * 100) : 0}%</span>
                      </span>
                    </div>
                    <ul>
                      {g.lines.map((x) => (
                        <li key={x.id} className="flex items-center justify-between gap-2 py-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm">{x.description || x.category}</p>
                            <p className="truncate text-xs text-neutral-500">
                              {[x.payee, formatDate(x.date), x.qty && x.rate ? `${x.qty} × ${formatINR(x.rate)}` : ''].filter(Boolean).join(', ')}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <span className="mr-1 text-sm font-medium">{formatINR(x.amount)}</span>
                            <button onClick={() => onTogglePaid(x)} title="Click to change paid status">
                              <Badge tone={isPending(x) ? 'warning' : 'success'}>{isPending(x) ? 'Pending' : 'Paid'}</Badge>
                            </button>
                            <button onClick={() => onEdit(x)} className="rounded p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-ink" aria-label="Edit expense"><Pencil className="h-3.5 w-3.5" /></button>
                            <button onClick={() => onDelete(x)} className="rounded p-1.5 text-neutral-400 hover:bg-red-50 hover:text-red-600" aria-label="Delete expense"><Trash2 className="h-3.5 w-3.5" /></button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                <p className="flex justify-between border-t border-ink pt-3 text-sm font-semibold">
                  <span>Total spent</span><span>{formatINR(sumBy(list, (x) => x.amount))}</span>
                </p>
              </div>
            )}
          </section>
        </div>

        <footer className="border-t border-neutral-200 p-4">
          <Button variant="secondary" className="w-full" onClick={exportCSV} disabled={!list.length}>
            <Download className="h-4 w-4" /> Download cost sheet (CSV)
          </Button>
        </footer>
      </aside>
    </div>
  )
}