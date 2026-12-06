import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { deleteField, doc, serverTimestamp, writeBatch } from 'firebase/firestore'
import { Link2, Loader2, Mail, MessageCircle, Pencil, Phone, Plus, Trash2 } from 'lucide-react'
import { db } from '../firebase'
import { addItem, useCollection } from '../hooks'
import { Badge, Button, EmptyState, Input, Modal, PageHeader, Panel, Select, StatCard, toast } from '../components/ui'
import {
  balanceOf, byStart, cn, eventClient, eventKind, eventTitle, formatDate, formatINR, isCancelled, statusTone, waLink,
} from '../utils'

const primaryLink =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-ink bg-ink px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-neutral-800'

const last10 = (s) => (s || '').replace(/\D/g, '').slice(-10)

// Events with a clientId belong to that client only. Old events (no clientId) match by phone or name.
function belongsTo(client, e) {
  if (e.clientId) return e.clientId === client.id
  const phone = last10(client.phone)
  const name = (client.name || '').trim().toLowerCase()
  return (
    (!!phone && phone === last10(e.phone)) ||
    (!!name && name === eventClient(e).trim().toLowerCase())
  )
}

function ClientForm({ editing, clients, events, onClose }) {
  const [f, setF] = useState({ name: editing?.name || '', phone: editing?.phone || '', email: editing?.email || '' })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))

  async function save(ev) {
    ev.preventDefault()
    const name = f.name.trim()
    const phone = f.phone.trim()
    const email = f.email.trim()
    if (!name) return toast('Enter the client name.', 'error')
    if (phone && last10(phone).length < 10) return toast('Enter a phone number with at least 10 digits.', 'error')
    const dup = phone && clients.find((c) => c.id !== editing?.id && last10(c.phone) === last10(phone))
    if (dup) return toast(`${dup.name} already uses this phone number.`, 'error')

    setBusy(true)
    try {
      if (!editing) {
        await addItem('clients', { name, phone, email })
        toast('Client added')
      } else {
        const batch = writeBatch(db)
        batch.update(doc(db, 'clients', editing.id), { name, phone, email, updatedAt: serverTimestamp() })
        // Keep the client's events in step with a new name or number
        const changed = name !== (editing.name || '') || phone !== (editing.phone || '')
        const linked = changed ? events.filter((e) => belongsTo(editing, e)) : []
        linked.forEach((e) =>
          batch.update(doc(db, 'events', e.id), {
            clientId: editing.id,
            clientName: name,
            phone,
            client: deleteField(),
            updatedAt: serverTimestamp(),
          })
        )
        await batch.commit()
        toast(linked.length ? `Client updated, ${linked.length} ${linked.length === 1 ? 'event' : 'events'} refreshed` : 'Client updated')
      }
      onClose()
    } catch (err) {
      console.error(err)
      toast('Could not save the client. Try again.', 'error')
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={editing ? 'Edit client' : 'New client'} size="sm">
      <form onSubmit={save} className="space-y-4">
        <Input label="Full name" required autoFocus value={f.name} onChange={set('name')} />
        <Input label="Phone" type="tel" value={f.phone} onChange={set('phone')} placeholder="98765 43210"
          hint="Used for WhatsApp and to match older events" />
        <Input label="Email" type="email" value={f.email} onChange={set('email')} placeholder="Optional" />
        <div className="flex justify-end gap-2 border-t border-neutral-100 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>{editing ? 'Save changes' : 'Add client'}</Button>
        </div>
      </form>
    </Modal>
  )
}

function Detail({ row, onClose, onEdit, onDelete }) {
  const { c, list, count, billed, due, legacy } = row
  const [linking, setLinking] = useState(false)
  const wa = waLink(c.phone)

  async function linkOld() {
    setLinking(true)
    try {
      const batch = writeBatch(db)
      list
        .filter((e) => !e.clientId)
        .forEach((e) =>
          batch.update(doc(db, 'events', e.id), {
            clientId: c.id,
            clientName: c.name,
            client: deleteField(),
            updatedAt: serverTimestamp(),
          })
        )
      await batch.commit()
      toast('Older events linked')
    } catch (err) {
      console.error(err)
      toast('Could not link the events.', 'error')
    }
    setLinking(false)
  }

  return (
    <Modal open onClose={onClose} title={c.name} size="lg">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        {c.phone ? (
          <a href={`tel:${c.phone}`} className="flex items-center gap-1.5 text-neutral-700 hover:text-ink">
            <Phone className="h-4 w-4" /> {c.phone}
          </a>
        ) : (
          <span className="text-neutral-400">No phone</span>
        )}
        {c.email ? (
          <a href={`mailto:${c.email}`} className="flex items-center gap-1.5 text-neutral-700 hover:text-ink">
            <Mail className="h-4 w-4" /> {c.email}
          </a>
        ) : (
          <span className="text-neutral-400">No email</span>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Link to={`/events?new=1&client=${c.id}`} className={primaryLink}>
          <Plus className="h-4 w-4" /> New event
        </Link>
        {wa && (
          <a href={wa} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:border-ink">
            <MessageCircle className="h-4 w-4" /> WhatsApp
          </a>
        )}
        <Button variant="secondary" onClick={onEdit}><Pencil className="h-4 w-4" /> Edit</Button>
        <Button variant="danger" onClick={onDelete}><Trash2 className="h-4 w-4" /> Delete</Button>
      </div>

      <Panel className="mt-5 grid grid-cols-3 divide-x divide-neutral-100">
        <StatCard label="Events" value={count} />
        <StatCard label="Total billed" value={formatINR(billed)} />
        <StatCard label="Balance due" value={formatINR(due)} />
      </Panel>

      {legacy > 0 && (
        <div className="mt-4 flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <p>
            {legacy} older {legacy === 1 ? 'event is' : 'events are'} matched to this client by name or phone only.
          </p>
          <Button variant="secondary" loading={linking} onClick={linkOld} className="shrink-0">
            <Link2 className="h-4 w-4" /> Link {legacy === 1 ? 'it' : 'them'}
          </Button>
        </div>
      )}

      <h4 className="mt-6 text-sm font-semibold">Event history</h4>
      {list.length === 0 ? (
        <p className="mt-2 text-sm text-neutral-500">No events booked for this client yet.</p>
      ) : (
        <ul className="mt-1 divide-y divide-neutral-100">
          {list.map((e) => {
            const total = Number(e.totalAmount) || 0
            const owed = balanceOf(e)
            return (
              <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className={cn('truncate text-sm font-medium', isCancelled(e) && 'text-neutral-400 line-through')}>
                    {eventTitle(e)}
                  </p>
                  <p className="truncate text-xs text-neutral-500">
                    {[formatDate(e.date), eventKind(e)].filter(Boolean).join(', ')}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge tone={statusTone(e.status)}>{e.status || 'Enquiry'}</Badge>
                  <div className="w-24 text-right">
                    <p className="text-sm font-medium">{total > 0 ? formatINR(total) : '—'}</p>
                    {total > 0 && !isCancelled(e) && (
                      <p className={cn('text-xs', owed > 0 ? 'font-medium text-amber-700' : 'text-emerald-700')}>
                        {owed > 0 ? `${formatINR(owed)} due` : 'Paid'}
                      </p>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Modal>
  )
}

export default function Clients() {
  const { data: clients, loading } = useCollection('clients')
  const { data: events } = useCollection('events')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('name')
  const [viewId, setViewId] = useState(null)
  const [form, setForm] = useState(null) // { editing }
  const [del, setDel] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const rows = useMemo(
    () =>
      clients.map((c) => {
        const list = events.filter((e) => belongsTo(c, e)).sort((a, b) => byStart(b, a))
        const live = list.filter((e) => !isCancelled(e))
        return {
          c,
          list,
          count: live.length,
          billed: live.reduce((s, e) => s + (Number(e.totalAmount) || 0), 0),
          due: live.reduce((s, e) => s + balanceOf(e), 0),
          last: list[0]?.date || '',
          legacy: list.filter((e) => !e.clientId).length,
        }
      }),
    [clients, events]
  )

  const totals = useMemo(
    () => ({
      billed: rows.reduce((s, r) => s + r.billed, 0),
      due: rows.reduce((s, r) => s + r.due, 0),
      owing: rows.filter((r) => r.due > 0).length,
    }),
    [rows]
  )

  const byName = (a, b) => (a.c.name || '').localeCompare(b.c.name || '')
  const sorters = {
    name: byName,
    balance: (a, b) => b.due - a.due || byName(a, b),
    recent: (a, b) => b.last.localeCompare(a.last) || byName(a, b),
  }
  const needle = q.trim().toLowerCase()
  const shown = rows
    .filter((r) => !needle || [r.c.name, r.c.phone, r.c.email].join(' ').toLowerCase().includes(needle))
    .sort(sorters[sort])

  const viewing = rows.find((r) => r.c.id === viewId)

  async function confirmDelete() {
    setDeleting(true)
    try {
      const batch = writeBatch(db)
      batch.delete(doc(db, 'clients', del.c.id))
      // events stay, they just stop pointing at a client that no longer exists
      del.list
        .filter((e) => e.clientId === del.c.id)
        .forEach((e) => batch.update(doc(db, 'events', e.id), { clientId: '', updatedAt: serverTimestamp() }))
      await batch.commit()
      toast('Client deleted')
      setDel(null)
    } catch (err) {
      console.error(err)
      toast('Could not delete the client.', 'error')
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
        title="Clients"
        subtitle={`${clients.length} ${clients.length === 1 ? 'client' : 'clients'}`}
        action={
          <Button onClick={() => setForm({ editing: null })}>
            <Plus className="h-4 w-4" /> New client
          </Button>
        }
      />

      {clients.length === 0 ? (
        <EmptyState
          title="No clients yet"
          text="Add the people you shoot for. Their events, billing and balances will gather on their profile."
          action={<Button onClick={() => setForm({ editing: null })}>Add your first client</Button>}
        />
      ) : (
        <>
          <Panel className="mb-4 grid grid-cols-3 divide-x divide-neutral-100">
            <StatCard label="Clients" value={clients.length} />
            <StatCard label="Total billed" value={formatINR(totals.billed)} />
            <StatCard
              label="Outstanding"
              value={formatINR(totals.due)}
              sub={totals.owing ? `${totals.owing} ${totals.owing === 1 ? 'client owes' : 'clients owe'}` : 'All cleared'}
            />
          </Panel>

          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="sm:w-80">
              <Input placeholder="Search by name, phone or email" value={q}
                onChange={(e) => setQ(e.target.value)} aria-label="Search clients" />
            </div>
            <div className="sm:w-52">
              <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort clients">
                <option value="name">Sort by name</option>
                <option value="balance">Highest balance first</option>
                <option value="recent">Most recent event first</option>
              </Select>
            </div>
          </div>

          {shown.length === 0 ? (
            <EmptyState
              title="No clients match your search"
              text="Try a different name or phone number."
              action={<Button variant="secondary" onClick={() => setQ('')}>Clear search</Button>}
            />
          ) : (
            <Panel>
              <div className="hidden grid-cols-[1fr_80px_120px_130px] gap-3 border-b border-neutral-100 px-4 py-2 text-xs text-neutral-500 sm:grid">
                <span>Client</span>
                <span className="text-center">Events</span>
                <span className="text-right">Billed</span>
                <span className="text-right">Balance</span>
              </div>
              <ul className="divide-y divide-neutral-100">
                {shown.map(({ c, count, billed, due }) => (
                  <li key={c.id}>
                    <button
                      onClick={() => setViewId(c.id)}
                      className="grid w-full grid-cols-[1fr_auto] items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-neutral-50 sm:grid-cols-[1fr_80px_120px_130px]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{c.name}</p>
                        <p className="truncate text-xs text-neutral-500">
                          {[c.phone, c.email].filter(Boolean).join(', ') || 'No contact details'}
                          <span className="sm:hidden">
                            {` · ${count} ${count === 1 ? 'event' : 'events'}`}
                          </span>
                        </p>
                      </div>
                      <span className="hidden text-center text-sm sm:block">{count}</span>
                      <span className="hidden text-right text-sm sm:block">{billed > 0 ? formatINR(billed) : '—'}</span>
                      <span
                        className={cn(
                          'text-right text-sm',
                          due > 0 ? 'font-semibold text-amber-700' : billed > 0 ? 'text-emerald-700' : 'text-neutral-400'
                        )}
                      >
                        {due > 0 ? formatINR(due) : billed > 0 ? 'Paid' : '—'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </>
      )}

      {viewing && (
        <Detail
          row={viewing}
          onClose={() => setViewId(null)}
          onEdit={() => { setViewId(null); setForm({ editing: viewing.c }) }}
          onDelete={() => { setViewId(null); setDel(viewing) }}
        />
      )}

      {form && (
        <ClientForm editing={form.editing} clients={clients} events={events} onClose={() => setForm(null)} />
      )}

      <Modal open={!!del} onClose={() => setDel(null)} title="Delete this client?" size="sm">
        <p className="text-sm text-neutral-600">
          {del?.c.name} will be removed from Clients.
          {del && del.list.length > 0
            ? ` Their ${del.list.length} ${del.list.length === 1 ? 'event stays' : 'events stay'} in Events, but ${del.list.length === 1 ? 'it is' : 'they are'} no longer linked to a client profile.`
            : ''}{' '}
          This cannot be undone.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDel(null)}>Keep client</Button>
          <Button variant="danger" loading={deleting} onClick={confirmDelete}>Delete client</Button>
        </div>
      </Modal>
    </div>
  )
}