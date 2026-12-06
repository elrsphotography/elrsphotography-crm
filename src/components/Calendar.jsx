import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Badge, Button, Modal } from './ui'
import {
  addMonths, byStart, cn, eventKind, eventOnDay, eventTitle, formatDate, isCancelled, isCompleted,
  monthLabel, timeRange, todayStr,
} from '../utils'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function CalendarBody({ events, onClose }) {
  const today = todayStr()
  const [month, setMonth] = useState(today.slice(0, 7))
  const [selected, setSelected] = useState(today)

  const [y, m] = month.split('-').map(Number)
  const leading = new Date(y, m - 1, 1).getDay()
  const daysInMonth = new Date(y, m, 0).getDate()
  const cells = [...Array(leading).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)]
  const dateOf = (d) => `${month}-${String(d).padStart(2, '0')}`

  function go(n) {
    const key = n === 0 ? today.slice(0, 7) : addMonths(month, n)
    setMonth(key)
    setSelected(key === today.slice(0, 7) ? today : `${key}-01`)
  }

  const selectedEvents = events.filter((e) => eventOnDay(e, selected)).sort(byStart)

  return (
    <Modal open onClose={onClose} title="Studio calendar" size="xl">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex gap-1">
          <Button variant="secondary" className="px-2.5" onClick={() => go(-1)} aria-label="Previous month">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="secondary" className="px-2.5" onClick={() => go(1)} aria-label="Next month">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <h4 className="font-display text-lg font-semibold">{monthLabel(month, 'long')}</h4>
        <Button variant="secondary" onClick={() => go(0)}>Today</Button>
      </div>

      <div className="mb-1 grid grid-cols-7 gap-1 text-center text-xs font-medium text-neutral-400 sm:gap-1.5">
        {DAYS.map((d) => <div key={d}>{d}</div>)}
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {cells.map((d, i) => {
          if (!d) return <div key={`blank-${i}`} />
          const ds = dateOf(d)
          const list = events.filter((e) => eventOnDay(e, ds)).sort(byStart)
          const isToday = ds === today
          return (
            <button
              key={ds}
              onClick={() => setSelected(ds)}
              className={cn(
                'flex min-h-[56px] flex-col items-stretch rounded-lg border p-1 text-left transition-colors sm:min-h-[88px] sm:p-1.5',
                ds === selected ? 'border-ink' : 'border-neutral-200 hover:border-neutral-400',
                isToday && 'bg-neutral-100'
              )}
            >
              <span
                className={cn(
                  'flex h-5 w-5 items-center justify-center self-end rounded-full text-xs font-semibold',
                  isToday ? 'bg-ink text-white' : 'text-neutral-700'
                )}
              >
                {d}
              </span>
              {list.slice(0, 2).map((e) => (
                <span
                  key={e.id}
                  className={cn(
                    'mt-1 hidden truncate rounded px-1 py-0.5 text-[10px] font-medium sm:block',
                    isCancelled(e) || isCompleted(e) ? 'bg-neutral-200 text-neutral-600' : 'bg-ink text-white',
                    isCancelled(e) && 'line-through'
                  )}
                >
                  {eventTitle(e)}
                </span>
              ))}
              {list.length > 2 && (
                <span className="mt-0.5 hidden text-[10px] text-neutral-500 sm:block">+{list.length - 2} more</span>
              )}
              {list.length > 0 && (
                <span className="mt-1 flex gap-0.5 sm:hidden">
                  {list.slice(0, 3).map((e) => (
                    <span key={e.id} className="h-1.5 w-1.5 rounded-full bg-ink" />
                  ))}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div className="mt-5 border-t border-neutral-200 pt-4">
        <h5 className="text-sm font-semibold">{formatDate(selected)}</h5>
        {selectedEvents.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">No events on this day.</p>
        ) : (
          <ul className="mt-2 divide-y divide-neutral-100">
            {selectedEvents.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{eventTitle(e)}</p>
                  <p className="truncate text-xs text-neutral-500">
                    {[eventKind(e), timeRange(e), e.venue].filter(Boolean).join(', ') || 'No details yet'}
                  </p>
                </div>
                <Badge tone={isCancelled(e) ? 'danger' : isCompleted(e) ? 'neutral' : 'dark'}>
                  {e.status || 'Enquiry'}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  )
}

// Mounts fresh on every open, so it always starts on the current month
export default function CalendarModal({ open, onClose, events }) {
  return open ? <CalendarBody events={events} onClose={onClose} /> : null
}