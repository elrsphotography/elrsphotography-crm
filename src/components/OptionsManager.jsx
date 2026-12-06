import { useState } from 'react'
import { X } from 'lucide-react'
import { Button, Input, Modal, toast } from './ui'
import { BASE_STATUSES } from '../eventOptions'

function OptionSection({ title, hint, items, locked = [], onAdd, onRemove }) {
  const [v, setV] = useState('')
  const [busy, setBusy] = useState(false)

  async function add(e) {
    e.preventDefault()
    if (!v.trim()) return
    setBusy(true)
    try {
      await onAdd(v)
      setV('')
    } catch (err) {
      console.error(err)
      toast(err.expected ? err.message : 'Could not save. Try again.', 'error')
    }
    setBusy(false)
  }

  async function remove(item) {
    try {
      await onRemove(item)
    } catch (err) {
      console.error(err)
      toast('Could not remove it. Try again.', 'error')
    }
  }

  return (
    <section>
      <h4 className="text-sm font-semibold">{title}</h4>
      {hint && <p className="text-xs text-neutral-500">{hint}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {items.length === 0 && <p className="text-sm text-neutral-400">Nothing here yet.</p>}
        {items.map((item) => (
          <span
            key={item}
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-white py-1 pl-3 pr-2 text-sm"
          >
            {item}
            {locked.includes(item) ? (
              <span className="w-1" />
            ) : (
              <button
                type="button"
                onClick={() => remove(item)}
                aria-label={`Remove ${item}`}
                className="rounded-full p-0.5 text-neutral-400 hover:bg-red-50 hover:text-red-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </span>
        ))}
      </div>
      <form onSubmit={add} className="mt-3 flex gap-2">
        <div className="flex-1">
          <Input aria-label={`Add to ${title.toLowerCase()}`} maxLength={40} placeholder="Add your own"
            value={v} onChange={(e) => setV(e.target.value)} />
        </div>
        <Button type="submit" loading={busy}>Add</Button>
      </form>
    </section>
  )
}

export default function OptionsManager({ open, onClose, options }) {
  return (
    <Modal open={open} onClose={onClose} title="Edit lists" size="lg">
      <p className="text-sm text-neutral-500">
        These lists feed the Events form. Removing an option does not change events that already use it.
      </p>
      <div className="mt-5 space-y-6">
        <OptionSection
          title="Event types"
          items={options.types}
          onAdd={(v) => options.add('types', v)}
          onRemove={(v) => options.remove('types', v)}
        />
        <OptionSection
          title="Statuses"
          hint="The five built-in statuses cannot be removed. Your own statuses count as active bookings."
          items={options.statuses}
          locked={BASE_STATUSES}
          onAdd={(v) => options.add('statuses', v)}
          onRemove={(v) => options.remove('statuses', v)}
        />
        <OptionSection
          title="Services"
          items={options.services}
          onAdd={(v) => options.add('services', v)}
          onRemove={(v) => options.remove('services', v)}
        />
      </div>
      <div className="mt-6 flex justify-end border-t border-neutral-100 pt-4">
        <Button onClick={onClose}>Done</Button>
      </div>
    </Modal>
  )
}