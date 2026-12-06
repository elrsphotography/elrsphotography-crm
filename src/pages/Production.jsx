import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CalendarDays, Loader2, Pencil, Plus, SlidersHorizontal, Trash2, TriangleAlert, CircleCheck } from 'lucide-react'
import { addItem, removeItem, updateItem, useCollection } from '../hooks'
import { usePipelineStages, FINAL_STAGE } from '../pipeline'
import { Badge, Button, EmptyState, Input, Modal, PageHeader, Panel, Select, Textarea, toast } from '../components/ui'
import StageManager from '../components/StageManager'
import { balanceOf, byStart, cn, eventClient, eventTitle, formatDate, formatINR, todayStr } from '../utils'

// Steps the studio has not named itself get a plain badge
const STAGE_TONE = { Delivered: 'success', 'Ready for Delivery': 'dark', 'Client Review': 'warning', Printing: 'warning' }

const servicesText = (e) => Object.keys(e?.services || {}).filter((k) => e.services[k]).join(', ')

const blankForm = (ev, stage) => ({
  eventId: ev?.id || '', eventName: '', stage, dueDate: '', editor: '', notes: ev ? servicesText(ev) : '',
})
const formFromProject = (p, stage) => ({
  eventId: p.eventId || '', eventName: p.eventName || '', stage: p.stage || stage,
  dueDate: p.dueDate || '', editor: p.editor || '', notes: p.notes || '',
})

// Small "add your own" box. It sits inside the project form, so it uses buttons instead of a nested form.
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
      toast(err.expected ? err.message : 'Could not save the new step. Try again.', 'error')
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

function ProjectForm({ editing, initial, events, crew, projects, pipeline, onClose }) {
  const [f, setF] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))

  const sortedEvents = useMemo(() => [...events].sort((a, b) => byStart(b, a)), [events])
  const ev = events.find((x) => x.id === f.eventId)
  const editors = [...new Set([...crew.filter((c) => c.status === 'Active').map((c) => c.name), initial.editor].filter(Boolean))]
  const stageList = pipeline.stages.includes(f.stage) ? pipeline.stages : [f.stage, ...pipeline.stages]
  const existing = f.eventId && projects.find((p) => p.eventId === f.eventId && p.id !== editing?.id)

  function pickEvent(e) {
    const id = e.target.value
    const found = events.find((x) => x.id === id)
    // Fill the deliverables from the event's services if notes are still empty
    setF((s) => ({ ...s, eventId: id, notes: s.notes.trim() ? s.notes : servicesText(found) }))
  }

  async function addStage(v) {
    const name = await pipeline.add(v)
    setF((s) => ({ ...s, stage: name }))
    setAdding(false)
  }

  async function save(e) {
    e.preventDefault()
    if (!f.eventId) return toast('Choose the event for this project.', 'error')
    const data = {
      eventId: f.eventId,
      eventName: ev ? eventTitle(ev) : f.eventName || 'Project',
      stage: f.stage,
      dueDate: f.dueDate,
      editor: f.editor,
      notes: f.notes.trim(),
    }
    setBusy(true)
    try {
      if (editing) await updateItem('production', editing.id, data)
      else await addItem('production', data)
      toast(editing ? 'Project updated' : 'Project added')
      onClose()
    } catch (err) {
      console.error(err)
      toast('Could not save the project. Try again.', 'error')
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={editing ? 'Edit project' : 'New project'} size="md">
      <form onSubmit={save} className="space-y-4">
        <Select label="Event" required value={f.eventId} onChange={pickEvent}
          hint="The client's balance and deliverables come from the event">
          <option value="" disabled>Select an event</option>
          {f.eventId && !ev && <option value={f.eventId}>{f.eventName || 'Project'} (event deleted)</option>}
          {sortedEvents.map((x) => (
            <option key={x.id} value={x.id}>{eventTitle(x)}, {formatDate(x.date)}</option>
          ))}
        </Select>
        {existing && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
            A project already exists for this event. Add another only if it is a separate deliverable.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Current step"
            value={f.stage}
            onChange={(e) => (e.target.value === '__add' ? setAdding(true) : set('stage')(e))}
          >
            {stageList.map((s) => <option key={s} value={s}>{s}</option>)}
            <option value="__add">Add a new step</option>
          </Select>
          <Input label="Target delivery date" type="date" value={f.dueDate} onChange={set('dueDate')} />
          {adding && (
            <div className="sm:col-span-2">
              <AddRow label="New step" onAdd={addStage} onCancel={() => setAdding(false)} />
            </div>
          )}
        </div>
        <Select label="Editor" value={f.editor} onChange={set('editor')}>
          <option value="">Unassigned</option>
          {editors.map((n) => <option key={n}>{n}</option>)}
        </Select>
        <Textarea label="Deliverables and notes" value={f.notes} onChange={set('notes')}
          placeholder="e.g. 2 matte albums, 1 acrylic frame, reel video" />
        <div className="flex justify-end gap-2 border-t border-neutral-100 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>{editing ? 'Save changes' : 'Add project'}</Button>
        </div>
      </form>
    </Modal>
  )
}

function ProjectCard({ row, stages, handoff, onEdit, onDelete, onStage }) {
  const { p, ev, balance, overdue, gone } = row
  const done = p.stage === FINAL_STAGE
  const total = Number(ev?.totalAmount) || 0
  const step = stages.indexOf(p.stage)
  const stageList = stages.includes(p.stage) ? stages : [p.stage, ...stages].filter(Boolean)
  const client = ev ? eventClient(ev) : ''
  const atHandoff = !!handoff && p.stage === handoff

  return (
    <Panel className="flex flex-col p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold">{ev ? eventTitle(ev) : p.eventName || 'Project'}</h3>
          <p className="truncate text-xs text-neutral-500">
            {gone ? 'The linked event was deleted' : [client, ev?.date && formatDate(ev.date)].filter(Boolean).join(', ') || 'No event linked'}
          </p>
        </div>
        <div className="flex shrink-0 gap-0.5">
          <button onClick={onEdit} aria-label="Edit project"
            className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-ink">
            <Pencil className="h-4 w-4" />
          </button>
          <button onClick={onDelete} aria-label="Remove project"
            className="rounded-lg p-1.5 text-neutral-500 hover:bg-red-50 hover:text-red-600">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Badge tone={STAGE_TONE[p.stage] || 'neutral'}>{p.stage}</Badge>
        {p.dueDate && !done && (
          <Badge tone={overdue ? 'danger' : 'neutral'} className="gap-1">
            <CalendarDays className="h-3 w-3" />
            {overdue ? 'Overdue, was due' : 'Due'} {formatDate(p.dueDate)}
          </Badge>
        )}
      </div>

      {step >= 0 && (
        <div className="mt-3" aria-label={`Step ${step + 1} of ${stages.length}`}>
          <div className="flex gap-1">
            {stages.map((s, i) => (
              <span key={s} className={cn('h-1 flex-1 rounded-full', i <= step ? 'bg-ink' : 'bg-neutral-200')} />
            ))}
          </div>
          <p className="mt-1 text-[11px] text-neutral-400">Step {step + 1} of {stages.length}</p>
        </div>
      )}

      <dl className="mt-3 space-y-1 text-xs text-neutral-600">
        <div className="flex gap-1.5">
          <dt className="font-medium text-neutral-800">Editor</dt>
          <dd>{p.editor || 'Unassigned'}</dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="shrink-0 font-medium text-neutral-800">Deliverables</dt>
          <dd className="line-clamp-2">{p.notes || 'No notes'}</dd>
        </div>
      </dl>

      {!done && ev && total > 0 &&
        (balance > 0 ? (
          <div
            className={cn(
              'mt-3 flex items-start gap-2 rounded-lg border p-2 text-xs font-medium',
              atHandoff ? 'border-red-200 bg-red-50 text-red-700' : 'border-amber-200 bg-amber-50 text-amber-800'
            )}
          >
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {atHandoff
              ? `Do not deliver yet. ${formatINR(balance)} is unpaid.`
              : `${formatINR(balance)} unpaid. Collect it before delivery.`}
          </div>
        ) : (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-xs font-medium text-emerald-700">
            <CircleCheck className="h-3.5 w-3.5 shrink-0" /> Fully paid, safe to deliver.
          </div>
        ))}

      <div className="mt-auto pt-4">
        <Select value={p.stage || ''} onChange={(e) => onStage(e.target.value)} aria-label="Change step">
          {stageList.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
      </div>
    </Panel>
  )
}

export default function Production() {
  const { data: projects, loading } = useCollection('production')
  const { data: events, loading: eventsLoading } = useCollection('events')
  const { data: crew } = useCollection('crew')
  const pipeline = usePipelineStages()
  const stages = pipeline.stages
  const handoff = stages[stages.length - 2] // the step just before Delivered
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState('active')
  const [q, setQ] = useState('')
  const [form, setForm] = useState(null) // { editing, initial }
  const [del, setDel] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [ask, setAsk] = useState(null) // { row, stage } when marking delivered with a balance due
  const [moving, setMoving] = useState(false)
  const [manage, setManage] = useState(false)

  // Links like /production?new=1&event=ID open the form for that event
  useEffect(() => {
    if (loading || eventsLoading || pipeline.loading || params.get('new') !== '1') return
    setForm({ editing: null, initial: blankForm(events.find((x) => x.id === params.get('event')), stages[0]) })
    setParams({}, { replace: true })
  }, [loading, eventsLoading, pipeline.loading, events, params, setParams, stages])

  const rows = useMemo(() => {
    const today = todayStr()
    const byDue = (a, b) => (a.p.dueDate || '9999').localeCompare(b.p.dueDate || '9999')
    return projects
      .map((p) => {
        const ev = events.find((e) => e.id === p.eventId)
        return {
          p,
          ev,
          balance: ev ? balanceOf(ev) : 0,
          overdue: !!p.dueDate && p.dueDate < today && p.stage !== FINAL_STAGE,
          gone: !!p.eventId && !eventsLoading && !ev,
        }
      })
      .sort(
        (a, b) =>
          (a.p.stage === FINAL_STAGE ? 1 : 0) - (b.p.stage === FINAL_STAGE ? 1 : 0) || byDue(a, b)
      )
  }, [projects, events, eventsLoading])

  const counts = {
    active: rows.filter((r) => r.p.stage !== FINAL_STAGE).length,
    delivered: rows.filter((r) => r.p.stage === FINAL_STAGE).length,
    all: rows.length,
  }
  const needle = q.trim().toLowerCase()
  const shown = rows.filter(
    (r) =>
      (tab === 'all' || (tab === 'delivered' ? r.p.stage === FINAL_STAGE : r.p.stage !== FINAL_STAGE)) &&
      (!needle ||
        [r.p.eventName, r.ev && eventTitle(r.ev), r.ev && eventClient(r.ev), r.p.editor, r.p.notes]
          .join(' ')
          .toLowerCase()
          .includes(needle))
  )
  const overdueCount = rows.filter((r) => r.overdue).length

  const openNew = () => setForm({ editing: null, initial: blankForm(undefined, stages[0]) })

  async function setStage(row, stage) {
    // Handing over with money still owed needs a deliberate yes
    if (stage === FINAL_STAGE && row.balance > 0) return setAsk({ row, stage })
    try {
      await updateItem('production', row.p.id, { stage })
      toast(`Moved to ${stage}`)
    } catch (err) {
      console.error(err)
      toast('Could not update the step.', 'error')
    }
  }

  async function confirmDeliver() {
    setMoving(true)
    try {
      await updateItem('production', ask.row.p.id, { stage: ask.stage })
      toast('Marked as delivered')
      setAsk(null)
    } catch (err) {
      console.error(err)
      toast('Could not update the step.', 'error')
    }
    setMoving(false)
  }

  async function confirmDelete() {
    setDeleting(true)
    try {
      await removeItem('production', del.p.id)
      toast('Project removed')
      setDel(null)
    } catch (err) {
      console.error(err)
      toast('Could not remove the project.', 'error')
    }
    setDeleting(false)
  }

  if (loading || eventsLoading || pipeline.loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-neutral-400" />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Post-production"
        subtitle={
          projects.length
            ? `${counts.active} in progress${overdueCount ? `, ${overdueCount} overdue` : ''}`
            : 'Track every project from data backup to delivery'
        }
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setManage(true)}>
              <SlidersHorizontal className="h-4 w-4" /> Edit steps
            </Button>
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" /> New project
            </Button>
          </div>
        }
      />

      {projects.length === 0 ? (
        <EmptyState
          title="No projects yet"
          text="Add a project for each event you are editing. You will see its step, editor, due date and whether the client has paid. You can set your own steps with Edit steps."
          action={<Button onClick={openNew}>Add your first project</Button>}
        />
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-1 overflow-x-auto">
              {[['active', 'In progress'], ['delivered', 'Delivered'], ['all', 'All']].map(([key, label]) => (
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
            <div className="sm:w-72">
              <Input placeholder="Search by event, client or editor" value={q}
                onChange={(e) => setQ(e.target.value)} aria-label="Search projects" />
            </div>
          </div>

          {shown.length === 0 ? (
            <EmptyState
              title={needle ? 'No projects match your search' : 'Nothing here'}
              text={needle ? 'Try a different event, client or editor.' : 'Projects that fit this view will show up here.'}
              action={<Button variant="secondary" onClick={() => { setQ(''); setTab('all') }}>Show all projects</Button>}
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {shown.map((row) => (
                <ProjectCard
                  key={row.p.id}
                  row={row}
                  stages={stages}
                  handoff={handoff}
                  onEdit={() => setForm({ editing: row.p, initial: formFromProject(row.p, stages[0]) })}
                  onDelete={() => setDel(row)}
                  onStage={(stage) => setStage(row, stage)}
                />
              ))}
            </div>
          )}
        </>
      )}

      {form && (
        <ProjectForm
          editing={form.editing}
          initial={form.initial}
          events={events}
          crew={crew}
          projects={projects}
          pipeline={pipeline}
          onClose={() => setForm(null)}
        />
      )}

      {manage && <StageManager pipeline={pipeline} projects={projects} onClose={() => setManage(false)} />}

      <Modal open={!!ask} onClose={() => setAsk(null)} title="Mark as delivered?" size="sm">
        <p className="text-sm text-neutral-600">
          {ask && (ask.row.ev ? eventTitle(ask.row.ev) : ask.row.p.eventName)} still has {ask && formatINR(ask.row.balance)} unpaid.
          Delivering now means collecting that amount later.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setAsk(null)}>Not yet</Button>
          <Button loading={moving} onClick={confirmDeliver}>Mark as delivered</Button>
        </div>
      </Modal>

      <Modal open={!!del} onClose={() => setDel(null)} title="Remove this project?" size="sm">
        <p className="text-sm text-neutral-600">
          {del && (del.ev ? eventTitle(del.ev) : del.p.eventName)} will be removed from post-production. The event itself is not affected.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDel(null)}>Keep project</Button>
          <Button variant="danger" loading={deleting} onClick={confirmDelete}>Remove project</Button>
        </div>
      </Modal>
    </div>
  )
}