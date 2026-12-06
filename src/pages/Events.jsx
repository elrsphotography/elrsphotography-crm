import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { deleteField, doc, writeBatch } from 'firebase/firestore'
import {
  CalendarDays, FileText, Film, Loader2, MessageCircle, Pencil, Plus, SlidersHorizontal, Sunrise, Sunset, Trash2, X,
} from 'lucide-react'
import { db } from '../firebase'
import { addItem, updateItem, useCollection } from '../hooks'
import { useEventOptions } from '../eventOptions'
import { Badge, Button, EmptyState, Input, Modal, PageHeader, Panel, Select, Textarea, toast } from '../components/ui'
import CalendarModal from '../components/Calendar'
import OptionsManager from '../components/OptionsManager'
import {
  balanceOf, byStart, cn, dateSummary, eventClient, eventDays, eventEnd, eventKind, eventStartTime, eventTitle,
  formatDate, formatINR, isCancelled, isCompleted, monthLabel, statusKey, statusTone, timeRange, todayStr, waLink,
} from '../utils'

const MODES = [['single', 'One day'], ['range', 'Date range'], ['multi', 'Specific dates']]

// Quick time buttons: [label, start, end, icon]. Change the times to suit the studio.
const TIME_PRESETS = [
  ['Morning', '06:00', '12:00', Sunrise],
  ['Evening', '17:00', '22:00', Sunset],
  ['Full Day', '06:00', '22:00', Sunrise],
  
]

const crewLabel = (c) => `${c.name} (${c.role || 'Crew'})`
const digits = (s) => (s || '').replace(/\D/g, '')

const blankForm = (date = todayStr(), type = 'Wedding') => ({
  eventName: '', clientId: '', clientName: '', phone: '', eventType: type,
  mode: 'single', date, endDate: '', dates: [],
  startTime: '', endTime: '', venue: '', status: 'Confirmed', totalAmount: '', advance: '',
  services: {}, assignedCrew: [], notes: '', saveClient: true,
})

// Turn any event (old or new shape) into form values
function formFromEvent(e, clients, statuses) {
  const name = eventClient(e)
  const match = clients.find(
    (c) =>
      e.clientId === c.id ||
      (!e.clientId &&
        ((digits(e.phone) && digits(e.phone) === digits(c.phone)) ||
          (name && (c.name || '').toLowerCase() === name.toLowerCase())))
  )
  const raw = e.status || 'Enquiry'
  const status =
    statuses.find((s) => s.toLowerCase() === raw.toLowerCase()) ||
    (['upcoming', 'today'].includes(raw.toLowerCase()) ? 'Confirmed' : raw) // old app used "upcoming" and "today"

  const list = Array.isArray(e.dates) ? [...new Set(e.dates)].sort() : []
  const mode = list.length > 1 ? 'multi' : e.endDate && e.endDate !== e.date ? 'range' : 'single'

  return {
    eventName: e.eventName || '',
    clientId: match ? match.id : name ? '__new' : '',
    clientName: name,
    phone: e.phone || match?.phone || '',
    eventType: eventKind(e) || 'Wedding',
    mode,
    date: mode === 'multi' ? list[0] : e.date || '',
    endDate: mode === 'range' ? e.endDate : '',
    dates: mode === 'multi' ? list : [],
    startTime: eventStartTime(e),
    endTime: e.endTime || '',
    venue: e.venue || '',
    status,
    totalAmount: e.totalAmount ?? '',
    advance: e.advance ?? '',
    services: { ...(e.services || {}) },
    assignedCrew: Array.isArray(e.assignedCrew) ? e.assignedCrew : [],
    notes: e.notes || '',
    saveClient: false,
  }
}

function CheckChip({ checked, onChange, children }) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition-colors',
        checked ? 'border-ink bg-ink text-white' : 'border-neutral-300 hover:border-ink'
      )}
    >
      <input type="checkbox" className="sr-only" checked={checked} onChange={onChange} />
      {children}
    </label>
  )
}

// Small "add your own" box. It sits inside the event form, so it uses buttons instead of a nested form.
function AddRow({ label, onAdd, onCancel }) {
  const [v, setV] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (!v.trim()) return
    setBusy(true)
    try {
      await onAdd(v) // the parent closes this box on success
    } catch (err) {
      console.error(err)
      toast(err.expected ? err.message : 'Could not save the new option. Try again.', 'error')
      setBusy(false)
    }
  }

  return (
    <div className="flex items-end gap-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
      <div className="flex-1">
        <Input
          label={label}
          autoFocus
          maxLength={40}
          value={v}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              submit()
            }
          }}
        />
      </div>
      <Button type="button" loading={busy} onClick={submit}>Add</Button>
      <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
    </div>
  )
}

function EventForm({ editing, initial, clients, crew, events, options, onClose }) {
  const [f, setF] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(null) // 'type' | 'status' | 'service'
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))

  const sortedClients = [...clients].sort((a, b) => (a.name || '').localeCompare(b.name || ''))
  const serviceList = [...new Set([...options.services, ...Object.keys(initial.services), ...Object.keys(f.services)])]
  const typeList = options.types.includes(f.eventType) ? options.types : [f.eventType, ...options.types]
  const statusList = options.statuses.includes(f.status) ? options.statuses : [f.status, ...options.statuses]
  const crewOptions = [
    ...new Set([...crew.filter((c) => c.status === 'Active').map(crewLabel), ...initial.assignedCrew]),
  ]

  function pickClient(e) {
    const id = e.target.value
    const c = clients.find((x) => x.id === id)
    setF((s) => ({ ...s, clientId: id, clientName: c ? c.name : '', phone: c ? c.phone || '' : '' }))
  }

  const toggle = (key, value) =>
    setF((s) => {
      const list = s[key]
      return { ...s, [key]: list.includes(value) ? list.filter((x) => x !== value) : [...list, value] }
    })

  /* ----- morning / evening quick times ----- */
  // Pressing the active button again clears the times
  function applyPreset(start, end) {
    setF((s) =>
      s.startTime === start && s.endTime === end
        ? { ...s, startTime: '', endTime: '' }
        : { ...s, startTime: start, endTime: end }
    )
  }

  /* ----- date type ----- */
  function switchMode(mode) {
    setF((s) => {
      if (s.mode === mode) return s
      const filled = [...new Set(s.dates.filter(Boolean))].sort()
      if (mode === 'multi') {
        const seed = [...new Set([s.date, s.endDate].filter(Boolean))]
        return { ...s, mode, dates: seed.length >= 2 ? seed : [...seed, ...Array(2 - seed.length).fill('')] }
      }
      if (s.mode === 'multi') {
        return { ...s, mode, date: filled[0] || '', endDate: mode === 'range' ? filled[filled.length - 1] || '' : '' }
      }
      return { ...s, mode, endDate: mode === 'single' ? '' : s.endDate }
    })
  }
  const setDateAt = (i, v) => setF((s) => ({ ...s, dates: s.dates.map((d, n) => (n === i ? v : d)) }))
  const addDate = () => setF((s) => ({ ...s, dates: [...s.dates, ''] }))
  const removeDate = (i) => setF((s) => ({ ...s, dates: s.dates.filter((_, n) => n !== i) }))

  /* ----- add your own option ----- */
  async function addType(v) {
    const name = await options.add('types', v)
    setF((s) => ({ ...s, eventType: name }))
    setAdding(null)
  }
  async function addStatus(v) {
    const name = await options.add('statuses', v)
    setF((s) => ({ ...s, status: name }))
    setAdding(null)
  }
  async function addService(v) {
    const name = await options.add('services', v)
    setF((s) => ({ ...s, services: { ...s.services, [name]: true } }))
    setAdding(null)
  }

  // Crew already on another event on any of these days
  const myDays =
    f.mode === 'multi'
      ? f.dates.filter(Boolean)
      : eventDays({ date: f.date, endDate: f.mode === 'range' ? f.endDate : '' })
  const conflicts = myDays.length
    ? f.assignedCrew.filter((label) =>
        events.some(
          (o) =>
            o.id !== editing?.id && !isCancelled(o) && Array.isArray(o.assignedCrew) &&
            o.assignedCrew.includes(label) && eventDays(o).some((d) => myDays.includes(d))
        )
      )
    : []

  async function save(e) {
    e.preventDefault()

    let date, endDate, dates = null
    if (f.mode === 'multi') {
      const list = [...new Set(f.dates.filter(Boolean))].sort()
      if (!list.length) return toast('Add at least one date.', 'error')
      date = list[0]
      endDate = list[list.length - 1]
      if (list.length > 1) dates = list
    } else {
      if (!f.date) return toast('Choose the event date.', 'error')
      if (f.mode === 'range' && f.endDate && f.endDate < f.date)
        return toast('The "To" date cannot be before the "From" date.', 'error')
      date = f.date
      endDate = f.mode === 'range' ? f.endDate || f.date : f.date
    }

    const total = Number(f.totalAmount) || 0
    const advance = Number(f.advance) || 0
    if (advance > total) return toast('Advance cannot be more than the total amount.', 'error')

    let clientId = f.clientId
    const clientName = f.clientName.trim()
    if (!clientId) return toast('Choose a client or add a new one.', 'error')
    if (clientId === '__new' && !clientName) return toast('Enter the client name.', 'error')

    setBusy(true)
    try {
      if (clientId === '__new') {
        clientId = f.saveClient ? (await addItem('clients', { name: clientName, phone: f.phone.trim(), email: '' })).id : ''
      }
      const data = {
        eventName: f.eventName.trim() || `${clientName} ${f.eventType}`,
        clientId,
        clientName,
        phone: f.phone.trim(),
        eventType: f.eventType,
        date,
        endDate,
        startTime: f.startTime,
        endTime: f.endTime,
        venue: f.venue.trim(),
        status: f.status,
        totalAmount: total,
        advance,
        services: f.services,
        assignedCrew: f.assignedCrew,
        notes: f.notes.trim(),
      }
      if (editing) {
        // drop the legacy duplicates, and the date list if this is no longer a "specific dates" event
        await updateItem('events', editing.id, {
          ...data,
          dates: dates || deleteField(),
          client: deleteField(),
          type: deleteField(),
          time: deleteField(),
        })
      } else {
        await addItem('events', dates ? { ...data, dates } : data)
      }
      toast(editing ? 'Event updated' : 'Event added')
      onClose()
    } catch (err) {
      console.error(err)
      toast('Could not save the event. Try again.', 'error')
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={editing ? 'Edit event' : 'New event'} size="lg">
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Client" value={f.clientId} onChange={pickClient} required>
            <option value="" disabled>Select a client</option>
            {sortedClients.map((c) => (
              <option key={c.id} value={c.id}>{c.name}{c.phone ? `, ${c.phone}` : ''}</option>
            ))}
            <option value="__new">New client</option>
          </Select>
          <Input label="Contact phone" type="tel" value={f.phone} onChange={set('phone')} placeholder="98765 43210" />
        </div>

        {f.clientId === '__new' && (
          <div className="space-y-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
            <Input label="New client name" value={f.clientName} onChange={set('clientName')} />
            <label className="flex items-center gap-2 text-sm text-neutral-600">
              <input type="checkbox" checked={f.saveClient}
                onChange={(e) => setF((s) => ({ ...s, saveClient: e.target.checked }))} />
              Also save this person in Clients
            </label>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Event name" value={f.eventName} onChange={set('eventName')}
            placeholder="Optional, e.g. Priya and Arun wedding" />
          <Select
            label="Event type"
            value={f.eventType}
            onChange={(e) => (e.target.value === '__add' ? setAdding('type') : set('eventType')(e))}
          >
            {typeList.map((t) => <option key={t}>{t}</option>)}
            <option value="__add">Add a new type</option>
          </Select>
          {adding === 'type' && (
            <div className="sm:col-span-2">
              <AddRow label="New event type" onAdd={addType} onCancel={() => setAdding(null)} />
            </div>
          )}
        </div>

        {/* Date type */}
        <div>
          <p className="mb-1 text-xs font-medium text-neutral-700">When</p>
          <div className="flex flex-wrap gap-1.5">
            {MODES.map(([key, label]) => (
              <button
                type="button"
                key={key}
                onClick={() => switchMode(key)}
                className={cn(
                  'rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors',
                  f.mode === key ? 'border-ink bg-ink text-white' : 'border-neutral-300 hover:border-ink'
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {f.mode === 'multi' ? (
          <div className="space-y-2">
            <div className="grid gap-3 sm:grid-cols-2">
              {f.dates.map((d, i) => (
                <div key={i} className="flex items-end gap-1">
                  <div className="flex-1">
                    <Input label={`Date ${i + 1}`} type="date" value={d} onChange={(e) => setDateAt(i, e.target.value)} />
                  </div>
                  {f.dates.length > 2 && (
                    <button type="button" onClick={() => removeDate(i)} aria-label={`Remove date ${i + 1}`}
                      className="mb-0.5 rounded-lg p-2 text-neutral-500 hover:bg-red-50 hover:text-red-600">
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <Button type="button" variant="secondary" onClick={addDate}><Plus className="h-4 w-4" /> Add another date</Button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label={f.mode === 'range' ? 'From' : 'Date'} type="date" required value={f.date} onChange={set('date')} />
            {f.mode === 'range' && (
              <Input label="To" type="date" min={f.date} value={f.endDate} onChange={set('endDate')} />
            )}
          </div>
        )}

        {/* Time of day */}
        <div>
          <p className="mb-1 text-xs font-medium text-neutral-700">Time of day</p>
          <div className="flex flex-wrap gap-1.5">
            {TIME_PRESETS.map(([label, start, end, Icon]) => {
              const on = f.startTime === start && f.endTime === end
              return (
                <button
                  type="button"
                  key={label}
                  onClick={() => applyPreset(start, end)}
                  aria-pressed={on}
                  className={cn(
                    'flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors',
                    on ? 'border-ink bg-ink text-white' : 'border-neutral-300 hover:border-ink'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              )
            })}
          </div>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Input label="Start time" type="time" value={f.startTime} onChange={set('startTime')} />
            <Input label="End time" type="time" value={f.endTime} onChange={set('endTime')}
              hint={f.mode !== 'single' ? 'The same times apply to every day' : undefined} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Venue" value={f.venue} onChange={set('venue')} />
          <Select
            label="Status"
            value={f.status}
            onChange={(e) => (e.target.value === '__add' ? setAdding('status') : set('status')(e))}
          >
            {statusList.map((s) => <option key={s}>{s}</option>)}
            <option value="__add">Add a new status</option>
          </Select>
          {adding === 'status' && (
            <div className="sm:col-span-2">
              <AddRow label="New status" onAdd={addStatus} onCancel={() => setAdding(null)} />
            </div>
          )}
          <Input label="Total amount (₹)" type="number" min="0" value={f.totalAmount} onChange={set('totalAmount')} />
          <Input label="Advance received (₹)" type="number" min="0" value={f.advance} onChange={set('advance')}
            hint={`Balance: ${formatINR(Math.max((Number(f.totalAmount) || 0) - (Number(f.advance) || 0), 0))}`} />
        </div>

        <div>
          <p className="mb-1 text-xs font-medium text-neutral-700">Services</p>
          <div className="flex flex-wrap gap-2">
            {serviceList.map((s) => (
              <CheckChip key={s} checked={!!f.services[s]}
                onChange={() => setF((x) => ({ ...x, services: { ...x.services, [s]: !x.services[s] } }))}>
                {s}
              </CheckChip>
            ))}
            <button
              type="button"
              onClick={() => setAdding('service')}
              className="flex items-center gap-1.5 rounded-lg border border-dashed border-neutral-400 px-3 py-1.5 text-sm text-neutral-600 hover:border-ink hover:text-ink"
            >
              <Plus className="h-3.5 w-3.5" /> Add service
            </button>
          </div>
          {adding === 'service' && (
            <div className="mt-2">
              <AddRow label="New service" onAdd={addService} onCancel={() => setAdding(null)} />
            </div>
          )}
        </div>

        <div>
          <p className="mb-1 text-xs font-medium text-neutral-700">Assigned crew</p>
          {crewOptions.length === 0 ? (
            <p className="text-sm text-neutral-500">No active crew yet. Add crew members on the Crew page.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {crewOptions.map((l) => (
                <CheckChip key={l} checked={f.assignedCrew.includes(l)} onChange={() => toggle('assignedCrew', l)}>
                  {l}
                </CheckChip>
              ))}
            </div>
          )}
          {conflicts.length > 0 && (
            <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
              Already on another event on these dates: {conflicts.join(', ')}
            </p>
          )}
        </div>

        <Textarea label="Notes" value={f.notes} onChange={set('notes')} />

        <div className="flex justify-end gap-2 border-t border-neutral-100 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>{editing ? 'Save changes' : 'Add event'}</Button>
        </div>
      </form>
    </Modal>
  )
}

function EventRow({ e, onEdit, onDelete }) {
  const total = Number(e.totalAmount) || 0
  const due = balanceOf(e)
  const [y, m, d] = (e.date || '').split('-')
  const when = dateSummary(e)
  const spans = when !== formatDate(e.date) // a range or specific dates
  const name = eventClient(e)
  const wa = waLink(e.phone, `Hi ${name}, a quick note about your ${eventKind(e) || 'event'} on ${formatDate(e.date)}.`)
  const details = [name !== eventTitle(e) && name, eventKind(e), e.venue].filter(Boolean).join(', ')
  const crewCount = Array.isArray(e.assignedCrew) ? e.assignedCrew.length : 0

  return (
    <li className="flex items-center gap-3 px-4 py-3 sm:gap-4">
      <div className="w-12 shrink-0 text-center">
        <p className="font-display text-xl font-semibold leading-none">{d ? Number(d) : '—'}</p>
        <p className="mt-1 text-[11px] text-neutral-500">{y ? monthLabel(`${y}-${m}`) : 'No date'}</p>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={onEdit} className="truncate text-left text-sm font-medium hover:underline">
            {eventTitle(e)}
          </button>
          <Badge tone={statusTone(e.status)}>{e.status || 'Enquiry'}</Badge>
        </div>
        {details && <p className="truncate text-xs text-neutral-500">{details}</p>}
        <p className="truncate text-xs text-neutral-400">
          {[spans && when, timeRange(e), crewCount > 0 && `${crewCount} crew`].filter(Boolean).join(', ')}
        </p>
        {total > 0 && (
          <p className={cn('text-xs font-medium sm:hidden', due > 0 ? 'text-amber-700' : 'text-emerald-700')}>
            {due > 0 ? `${formatINR(due)} due` : 'Paid'}
          </p>
        )}
      </div>

      <div className="hidden shrink-0 text-right sm:block">
        <p className="text-sm font-medium">{total > 0 ? formatINR(total) : '—'}</p>
        {total > 0 && (
          <p className={cn('text-xs', due > 0 ? 'font-medium text-amber-700' : 'text-emerald-700')}>
            {due > 0 ? `${formatINR(due)} due` : 'Paid'}
          </p>
        )}
      </div>

      <div className="flex shrink-0 gap-0.5">
        <Link to={`/invoices?new=1&event=${e.id}`} aria-label="Create invoice"
          className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-ink">
          <FileText className="h-4 w-4" />
        </Link>
        <Link to={`/production?new=1&event=${e.id}`} aria-label="Add to post-production"
          className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-ink">
          <Film className="h-4 w-4" />
        </Link>
        {wa && (
          <a href={wa} target="_blank" rel="noreferrer" aria-label={`Message ${name} on WhatsApp`}
            className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-ink">
            <MessageCircle className="h-4 w-4" />
          </a>
        )}
        <button onClick={onEdit} aria-label="Edit event"
          className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-ink">
          <Pencil className="h-4 w-4" />
        </button>
        <button onClick={onDelete} aria-label="Delete event"
          className="rounded-lg p-2 text-neutral-500 hover:bg-red-50 hover:text-red-600">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </li>
  )
}

export default function Events() {
  const { data: events, loading } = useCollection('events')
  const { data: production } = useCollection('production')
  const { data: clients, loading: clientsLoading } = useCollection('clients')
  const { data: crew } = useCollection('crew')
  const options = useEventOptions()
  const defaultType = options.types[0] || 'Wedding'
  const [tab, setTab] = useState('upcoming')
  const [q, setQ] = useState('')
  const [form, setForm] = useState(null) // { editing, initial }
  const [del, setDel] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [manage, setManage] = useState(false)

  // Links like /events?new=1 or /events?new=1&client=ID open the new event form
  const [params, setParams] = useSearchParams()
  useEffect(() => {
    if (loading || clientsLoading || params.get('new') !== '1') return
    const c = clients.find((x) => x.id === params.get('client'))
    setForm({
      editing: null,
      initial: { ...blankForm(undefined, defaultType), ...(c && { clientId: c.id, clientName: c.name, phone: c.phone || '' }) },
    })
    setParams({}, { replace: true })
  }, [loading, clientsLoading, clients, params, setParams, defaultType])

  const groups = useMemo(() => {
    const today = todayStr()
    const newest = (a, b) => byStart(b, a)
    const live = events.filter((e) => !isCancelled(e))
    return {
      upcoming: live.filter((e) => !isCompleted(e) && eventEnd(e) >= today).sort(byStart),
      enquiries: live.filter((e) => ['enquiry', 'tentative'].includes(statusKey(e))).sort(byStart),
      past: live.filter((e) => isCompleted(e) || eventEnd(e) < today).sort(newest),
      all: [...events].sort(newest),
    }
  }, [events])

  const TABS = [
    ['upcoming', 'Upcoming'],
    ['enquiries', 'Enquiries'],
    ['past', 'Past'],
    ['all', 'All'],
  ]

  const needle = q.trim().toLowerCase()
  const shown = groups[tab].filter(
    (e) =>
      !needle ||
      [eventTitle(e), eventClient(e), eventKind(e), e.venue, e.phone].join(' ').toLowerCase().includes(needle)
  )

  const openNew = (date) => setForm({ editing: null, initial: blankForm(date, defaultType) })
  const openEdit = (e) => setForm({ editing: e, initial: formFromEvent(e, clients, options.statuses) })

  async function confirmDelete() {
    setDeleting(true)
    try {
      const batch = writeBatch(db)
      batch.delete(doc(db, 'events', del.id))
      production.filter((p) => p.eventId === del.id).forEach((p) => batch.delete(doc(db, 'production', p.id)))
      await batch.commit()
      toast('Event deleted')
      setDel(null)
    } catch (err) {
      console.error(err)
      toast('Could not delete the event.', 'error')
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
        title="Events"
        subtitle={`${events.length} ${events.length === 1 ? 'event' : 'events'} in total`}
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setManage(true)}>
              <SlidersHorizontal className="h-4 w-4" /> Edit lists
            </Button>
            <Button variant="secondary" onClick={() => setCalendarOpen(true)}>
              <CalendarDays className="h-4 w-4" /> Calendar
            </Button>
            <Button onClick={() => openNew()}>
              <Plus className="h-4 w-4" /> New event
            </Button>
          </div>
        }
      />

      {events.length === 0 ? (
        <EmptyState
          title="No events yet"
          text="Add a booking to start tracking dates, crew and payments."
          action={<Button onClick={() => openNew()}>Add your first event</Button>}
        />
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-1 overflow-x-auto">
              {TABS.map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  className={cn(
                    'shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                    tab === key ? 'bg-ink text-white' : 'text-neutral-600 hover:bg-neutral-100'
                  )}
                >
                  {label}
                  <span className={cn('ml-1.5 text-xs', tab === key ? 'text-neutral-300' : 'text-neutral-400')}>
                    {groups[key].length}
                  </span>
                </button>
              ))}
            </div>
            <div className="sm:w-72">
              <Input placeholder="Search by name, client, venue or phone" value={q}
                onChange={(e) => setQ(e.target.value)} aria-label="Search events" />
            </div>
          </div>

          {shown.length === 0 ? (
            <EmptyState
              title={needle ? 'No events match your search' : `No ${tab === 'all' ? '' : TABS.find((t) => t[0] === tab)[1].toLowerCase() + ' '}events`}
              text={needle ? 'Try a different name, venue or phone number.' : 'Events that fit this view will show up here.'}
              action={needle ? <Button variant="secondary" onClick={() => setQ('')}>Clear search</Button> : null}
            />
          ) : (
            <Panel>
              <ul className="divide-y divide-neutral-100">
                {shown.map((e) => (
                  <EventRow key={e.id} e={e} onEdit={() => openEdit(e)} onDelete={() => setDel(e)} />
                ))}
              </ul>
            </Panel>
          )}
        </>
      )}

      {form && (
        <EventForm
          editing={form.editing}
          initial={form.initial}
          clients={clients}
          crew={crew}
          events={events}
          options={options}
          onClose={() => setForm(null)}
        />
      )}

      <Modal open={!!del} onClose={() => setDel(null)} title="Delete this event?" size="sm">
        <p className="text-sm text-neutral-600">
          {del && eventTitle(del)} will be removed permanently.
          {del && production.some((p) => p.eventId === del.id)
            ? ' Its post-production project will be removed too.'
            : ''}{' '}
          This cannot be undone.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDel(null)}>Keep event</Button>
          <Button variant="danger" loading={deleting} onClick={confirmDelete}>Delete event</Button>
        </div>
      </Modal>

      <OptionsManager open={manage} onClose={() => setManage(false)} options={options} />

      <CalendarModal
        open={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        events={events}
        onAdd={(date) => { setCalendarOpen(false); openNew(date) }}
        onEdit={(e) => { setCalendarOpen(false); openEdit(e) }}
      />
    </div>
  )
}