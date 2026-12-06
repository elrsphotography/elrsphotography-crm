import { useState } from 'react'
import { ChevronDown, ChevronUp, Lock, Pencil, Trash2 } from 'lucide-react'
import { Button, Input, Modal, toast } from './ui'

export default function StageManager({ onClose, pipeline, projects }) {
  const { custom, final } = pipeline
  const [name, setName] = useState('')
  const [busy, setBusy] = useState('')
  const [edit, setEdit] = useState(null) // { from, value }
  const [removing, setRemoving] = useState(null)
  const [askReset, setAskReset] = useState(false)

  const used = (s) => projects.filter((p) => p.stage === s).length
  const countText = (n) => (n ? `${n} ${n === 1 ? 'project' : 'projects'}` : '')

  async function run(key, fn, ok) {
    setBusy(key)
    try {
      await fn()
      if (ok) toast(ok)
    } catch (err) {
      console.error(err)
      toast(err.expected ? err.message : 'Could not save. Try again.', 'error')
    }
    setBusy('')
  }

  return (
    <Modal open onClose={onClose} title="Edit steps" size="lg">
      <p className="text-sm text-neutral-500">
        These are the steps a project moves through, in order. Every studio can use its own. Delivered always stays last.
      </p>

      <ul className="mt-4 divide-y divide-neutral-100 rounded-lg border border-neutral-200">
        {custom.length === 0 && <li className="px-3 py-3 text-sm text-neutral-400">No steps yet. Add your first one below.</li>}

        {custom.map((s, i) => (
          <li key={s} className="px-3 py-2">
            {edit?.from === s ? (
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  run('rename', async () => {
                    await pipeline.rename(s, edit.value, projects)
                    setEdit(null)
                  }, 'Step renamed')
                }}
              >
                <div className="flex-1">
                  <Input aria-label={`Rename ${s}`} autoFocus maxLength={40} value={edit.value}
                    onChange={(e) => setEdit({ from: s, value: e.target.value })} />
                </div>
                <Button type="submit" loading={busy === 'rename'}>Save</Button>
                <Button type="button" variant="ghost" onClick={() => setEdit(null)}>Cancel</Button>
              </form>
            ) : removing === s ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-neutral-600">
                  Remove "{s}"?{' '}
                  {used(s) > 0 && `${countText(used(s))} still use it and keep the name, but it will leave this list.`}
                </p>
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={() => setRemoving(null)}>Keep</Button>
                  <Button variant="danger" loading={busy === `rm-${s}`}
                    onClick={() => run(`rm-${s}`, async () => { await pipeline.remove(s); setRemoving(null) }, 'Step removed')}>
                    Remove
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="w-6 text-xs text-neutral-400">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{s}</span>
                <span className="hidden text-xs text-neutral-400 sm:block">{countText(used(s))}</span>
                <div className="flex shrink-0 gap-0.5">
                  <button disabled={!!busy || i === 0} onClick={() => run('move', () => pipeline.move(s, -1))}
                    aria-label={`Move ${s} up`}
                    className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-ink disabled:opacity-30">
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button disabled={!!busy || i === custom.length - 1} onClick={() => run('move', () => pipeline.move(s, 1))}
                    aria-label={`Move ${s} down`}
                    className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-ink disabled:opacity-30">
                    <ChevronDown className="h-4 w-4" />
                  </button>
                  <button onClick={() => setEdit({ from: s, value: s })} aria-label={`Rename ${s}`}
                    className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-ink">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button onClick={() => setRemoving(s)} aria-label={`Remove ${s}`}
                    className="rounded-lg p-1.5 text-neutral-500 hover:bg-red-50 hover:text-red-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}

        <li className="flex items-center gap-2 bg-neutral-50 px-3 py-2">
          <span className="w-6 text-xs text-neutral-400">{custom.length + 1}</span>
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{final}</span>
          <span className="hidden text-xs text-neutral-400 sm:block">{countText(used(final))}</span>
          <span className="flex items-center gap-1 text-xs text-neutral-400">
            <Lock className="h-3.5 w-3.5" /> Always last
          </span>
        </li>
      </ul>

      <form
        className="mt-4 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) return
          run('add', async () => {
            await pipeline.add(name)
            setName('')
          }, 'Step added')
        }}
      >
        <div className="flex-1">
          <Input label="Add a step" maxLength={40} placeholder="e.g. Drone footage editing" value={name}
            onChange={(e) => setName(e.target.value)} />
        </div>
        <Button type="submit" loading={busy === 'add'}>Add</Button>
      </form>
      <p className="mt-1 text-xs text-neutral-400">New steps go just before Delivered. Use the arrows to move them.</p>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-4">
        {askReset ? (
          <div className="flex flex-wrap items-center gap-2 text-sm text-neutral-600">
            Go back to the standard steps?
            <Button variant="secondary" loading={busy === 'reset'}
              onClick={() => run('reset', async () => { await pipeline.reset(); setAskReset(false) }, 'Standard steps restored')}>
              Yes, reset
            </Button>
            <Button variant="ghost" onClick={() => setAskReset(false)}>Cancel</Button>
          </div>
        ) : (
          <Button variant="ghost" onClick={() => setAskReset(true)}>Reset to standard steps</Button>
        )}
        <Button onClick={onClose}>Done</Button>
      </div>
    </Modal>
  )
}