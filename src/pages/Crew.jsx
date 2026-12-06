import { useMemo, useState } from 'react'
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore'
import { Loader2, MessageCircle, Pencil, Phone, Plus, Trash2, X } from 'lucide-react'
import { db } from '../firebase'
import { addItem, removeItem, updateItem, useCollection } from '../hooks'
import { Badge, Button, EmptyState, Input, Modal, PageHeader, Panel, Select, StatCard, toast } from '../components/ui'
import {
  byStart, cn, eventEnd, eventKind, eventOnDay, eventTitle, formatDate, isCancelled, isCompleted,
  timeRange, todayStr, waLink,
} from '../utils'

const ROLES = ['Photographer', 'Videographer', 'Candid Specialist', 'Cinematographer', 'Drone Operator', 'Editor', 'Assistant']

// Events save crew in this exact format, so it is the key that links crew to events
const crewLabel = (c) => `${c.name} (${c.role || 'Crew'})`
const last10 = (s) => (s || '').replace(/\D/g, '').slice(-10)

// Firestore allows 500 writes per batch, so big renames are split
async function commitAll(ops) {
  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(db)
    ops.slice(i, i + 400).forEach((op) => op(batch))
    await batch.commit()
  }
}

function CrewForm({ editing, crew, events, production, onClose }) {
  const [f, setF] = useState({
    name: editing?.name || '',
    role: editing?.role || 'Photographer',
    phone: editing?.phone || '',
    status: editing?.status || 'Active',
  })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))
  const roleList = ROLES.includes(f.role) ? ROLES : [f.role, ...ROLES]

  async function save(ev) {
    ev.preventDefault()
    const data = { name: f.name.trim(), role: f.role, phone: f.phone.trim(), status: f.status }
    if (!data.name) return toast('Enter the crew member name.', 'error')
    if (data.phone && last10(data.phone).length < 10) return toast('Enter a phone number with at least 10 digits.', 'error')
    const label = crewLabel(data)
    if (crew.some((c) => c.id !== editing?.id && crewLabel(c).toLowerCase() === label.toLowerCase()))
      return toast(`${label} already exists.`, 'error')

    setBusy(true)
    try {
      if (!editing) {
        await addItem('crew', data)
        toast('Crew member added')
      } else {
        const oldLabel = crewLabel(editing)
        const ops = [(b) => b.update(doc(db, 'crew', editing.id), { ...data, updatedAt: serverTimestamp() })]
        let refreshed = 0
        if (label !== oldLabel) {
          events
            .filter((e) => Array.isArray(e.assignedCrew) && e.assignedCrew.includes(oldLabel))
            .forEach((e) => {
              refreshed++
              ops.push((b) =>
                b.update(doc(db, 'events', e.id), {
                  assignedCrew: e.assignedCrew.map((x) => (x === oldLabel ? label : x)),
                  updatedAt: serverTimestamp(),
                })
              )
            })
        }
        if (data.name !== editing.name) {
          production
            .filter((p) => p.editor === editing.name)
            .forEach((p) => ops.push((b) => b.update(doc(db, 'production', p.id), { editor: data.name, updatedAt: serverTimestamp() })))
        }
        await commitAll(ops)
        toast(refreshed ? `Crew member updated, ${refreshed} ${refreshed === 1 ? 'event' : 'events'} refreshed` : 'Crew member updated')
      }
      onClose()
    } catch (err) {
      console.error(err)
      toast('Could not save the crew member. Try again.', 'error')
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={editing ? 'Edit crew member' : 'New crew member'} size="sm">
      <form onSubmit={save} className="space-y-4">
        <Input label="Full name" required autoFocus value={f.name} onChange={set('name')} />
        <Select label="Role" value={f.role} onChange={set('role')}>
          {roleList.map((r) => <option key={r}>{r}</option>)}
        </Select>
        <Input label="Phone" type="tel" value={f.phone} onChange={set('phone')} placeholder="98765 43210"
          hint="Used for calling and WhatsApp" />
        <Select label="Status" value={f.status} onChange={set('status')}
          hint="Inactive crew cannot be picked for new events">
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </Select>
        <div className="flex justify-end gap-2 border-t border-neutral-100 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>{editing ? 'Save changes' : 'Add crew member'}</Button>
        </div>
      </form>
    </Modal>
  )
}

function StatusBadge({ row, on }) {
  const { c, busyToday, mine } = row
  if (c.status !== 'Active') return <Badge>Inactive</Badge>
  if (on) return mine.some((e) => eventOnDay(e, on)) ? <Badge tone="dark">Busy</Badge> : <Badge tone="success">Free</Badge>
  return busyToday ? <Badge tone="dark">On a shoot today</Badge> : <Badge tone="success">Available</Badge>
}

function ShootList({ title, list, empty }) {
  return (
    <>
      <h4 className="mt-5 text-sm font-semibold">{title}</h4>
      {list.length === 0 ? (
        <p className="mt-2 text-sm text-neutral-500">{empty}</p>
      ) : (
        <ul className="mt-1 divide-y divide-neutral-100">
          {list.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{eventTitle(e)}</p>
                <p className="truncate text-xs text-neutral-500">
                  {[eventKind(e), timeRange(e), e.venue].filter(Boolean).join(', ') || 'No details yet'}
                </p>
              </div>
              <p className="shrink-0 text-xs font-medium text-neutral-700">
                {formatDate(e.date)}
                {e.endDate && e.endDate !== e.date ? ` to ${formatDate(e.endDate)}` : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function CrewDetail({ row, onClose, onEdit, onDelete }) {
  const { c, upcoming, past } = row
  const wa = waLink(c.phone)
  return (
    <Modal open onClose={onClose} title={c.name} size="lg">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span className="text-neutral-600">{c.role || 'Crew'}</span>
        <StatusBadge row={row} />
        {c.phone ? (
          <a href={`tel:${c.phone}`} className="flex items-center gap-1.5 text-neutral-700 hover:text-ink">
            <Phone className="h-4 w-4" /> {c.phone}
          </a>
        ) : (
          <span className="text-neutral-400">No phone</span>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {wa && (
          <a href={wa} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:border-ink">
            <MessageCircle className="h-4 w-4" /> WhatsApp
          </a>
        )}
        <Button variant="secondary" onClick={onEdit}><Pencil className="h-4 w-4" /> Edit</Button>
        <Button variant="danger" onClick={onDelete}><Trash2 className="h-4 w-4" /> Delete</Button>
      </div>

      <ShootList title={`Upcoming shoots (${upcoming.length})`} list={upcoming} empty="Not assigned to any upcoming event." />
      <ShootList title="Recent shoots" list={past.slice(0, 5)} empty="No past shoots on record." />
    </Modal>
  )
}

export default function Crew() {
  const { data: crew, loading } = useCollection('crew')
  const { data: events } = useCollection('events')
  const { data: production } = useCollection('production')
  const [q, setQ] = useState('')
  const [tab, setTab] = useState('all')
  const [on, setOn] = useState('') // date being checked for availability
  const [viewId, setViewId] = useState(null)
  const [form, setForm] = useState(null) // { editing }
  const [del, setDel] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const rows = useMemo(() => {
    const today = todayStr()
    return crew
      .map((c) => {
        const label = crewLabel(c)
        const mine = events
          .filter((e) => !isCancelled(e) && Array.isArray(e.assignedCrew) && e.assignedCrew.includes(label))
          .sort(byStart)
        const upcoming = mine.filter((e) => !isCompleted(e) && eventEnd(e) >= today)
        const past = mine.filter((e) => !upcoming.includes(e)).reverse()
        return { c, label, mine, upcoming, past, busyToday: upcoming.some((e) => eventOnDay(e, today)) }
      })
      .sort(
        (a, b) =>
          (a.c.status === 'Active' ? 0 : 1) - (b.c.status === 'Active' ? 0 : 1) ||
          (a.c.name || '').localeCompare(b.c.name || '')
      )
  }, [crew, events])

  const counts = {
    all: rows.length,
    active: rows.filter((r) => r.c.status === 'Active').length,
    inactive: rows.filter((r) => r.c.status !== 'Active').length,
  }
  const needle = q.trim().toLowerCase()
  const shown = rows.filter(
    (r) =>
      (tab === 'all' || (tab === 'active' ? r.c.status === 'Active' : r.c.status !== 'Active')) &&
      (!needle || [r.c.name, r.c.role, r.c.phone].join(' ').toLowerCase().includes(needle))
  )
  const viewing = rows.find((r) => r.c.id === viewId)

  async function confirmDelete() {
    setDeleting(true)
    try {
      await removeItem('crew', del.c.id)
      toast('Crew member deleted')
      setDel(null)
    } catch (err) {
      console.error(err)
      toast('Could not delete the crew member.', 'error')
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
        title="Crew"
        subtitle={`${crew.length} ${crew.length === 1 ? 'member' : 'members'}`}
        action={<Button onClick={() => setForm({ editing: null })}><Plus className="h-4 w-4" /> New crew member</Button>}
      />

      {crew.length === 0 ? (
        <EmptyState
          title="No crew yet"
          text="Add your photographers, videographers and editors. You can then assign them to events and see who is free on a shoot day."
          action={<Button onClick={() => setForm({ editing: null })}>Add your first crew member</Button>}
        />
      ) : (
        <>
          <Panel className="mb-4 grid grid-cols-3 divide-x divide-neutral-100">
            <StatCard label="Crew members" value={counts.all} />
            <StatCard label="Active" value={counts.active} />
            <StatCard label="On a shoot today" value={rows.filter((r) => r.busyToday).length} />
          </Panel>

          <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex gap-1 overflow-x-auto">
              {[['all', 'All'], ['active', 'Active'], ['inactive', 'Inactive']].map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  className={cn(
                    'shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                    tab === key ? 'bg-ink text-white' : 'text-neutral-600 hover:bg-neutral-100'
                  )}
                >
                  {label}
                  <span className={cn('ml-1.5 text-xs', tab === key ? 'text-neutral-300' : 'text-neutral-400')}>{counts[key]}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex items-end gap-1">
                <div className="flex-1 sm:w-44">
                  <Input label="Who is free on" type="date" value={on} onChange={(e) => setOn(e.target.value)} />
                </div>
                {on && (
                  <Button variant="ghost" className="px-2.5" onClick={() => setOn('')} aria-label="Clear date">
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
              <div className="sm:w-64">
                <Input placeholder="Search by name, role or phone" value={q}
                  onChange={(e) => setQ(e.target.value)} aria-label="Search crew" />
              </div>
            </div>
          </div>

          {shown.length === 0 ? (
            <EmptyState
              title="No crew match"
              text="Try a different name or role, or switch the view."
              action={<Button variant="secondary" onClick={() => { setQ(''); setTab('all') }}>Show all crew</Button>}
            />
          ) : (
            <Panel>
              <ul className="divide-y divide-neutral-100">
                {shown.map((r) => {
                  const { c } = r
                  const wa = waLink(c.phone)
                  const busyOn = on && c.status === 'Active' ? r.mine.find((e) => eventOnDay(e, on)) : null
                  return (
                    <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                      <button onClick={() => setViewId(c.id)} className="min-w-0 flex-1 text-left">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-medium">{c.name}</span>
                          <StatusBadge row={r} on={on} />
                        </div>
                        <p className="truncate text-xs text-neutral-500">
                          {[c.role, c.phone].filter(Boolean).join(', ') || 'No details'}
                        </p>
                        {busyOn && <p className="truncate text-xs text-neutral-400">On {eventTitle(busyOn)}</p>}
                      </button>
                      <p className="hidden shrink-0 text-xs text-neutral-500 sm:block">
                        {r.upcoming.length} upcoming
                      </p>
                      <div className="flex shrink-0 gap-0.5">
                        {wa && (
                          <a href={wa} target="_blank" rel="noreferrer" aria-label={`Message ${c.name} on WhatsApp`}
                            className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-ink">
                            <MessageCircle className="h-4 w-4" />
                          </a>
                        )}
                        <button onClick={() => setForm({ editing: c })} aria-label={`Edit ${c.name}`}
                          className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-ink">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button onClick={() => setDel(r)} aria-label={`Delete ${c.name}`}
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

      {viewing && (
        <CrewDetail
          row={viewing}
          onClose={() => setViewId(null)}
          onEdit={() => { setViewId(null); setForm({ editing: viewing.c }) }}
          onDelete={() => { setViewId(null); setDel(viewing) }}
        />
      )}

      {form && (
        <CrewForm editing={form.editing} crew={crew} events={events} production={production} onClose={() => setForm(null)} />
      )}

      <Modal open={!!del} onClose={() => setDel(null)} title="Delete this crew member?" size="sm">
        <p className="text-sm text-neutral-600">
          {del?.c.name} will be removed from Crew.
          {del && del.upcoming.length > 0
            ? ` They are assigned to ${del.upcoming.length} upcoming ${del.upcoming.length === 1 ? 'event' : 'events'}. Their name stays on ${del.upcoming.length === 1 ? 'it' : 'them'} as text, so reassign the crew if needed.`
            : ''}{' '}
          If they only stopped working with you, set them to Inactive instead to keep their history. This cannot be undone.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDel(null)}>Keep crew member</Button>
          <Button variant="danger" loading={deleting} onClick={confirmDelete}>Delete crew member</Button>
        </div>
      </Modal>
    </div>
  )
}