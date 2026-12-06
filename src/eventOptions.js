import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from './firebase'
import { useDoc } from './hooks'

export const DEFAULT_TYPES = ['Wedding', 'Engagement', 'Reception', 'Pre-wedding', 'Birthday', 'Baby shower', 'Maternity', 'Corporate', 'Portrait', 'Product', 'Other']
export const DEFAULT_SERVICES = ['Photography', 'Videography', 'Candid', 'Drone', 'Album', 'Reels']
// The app's logic depends on these five (upcoming, past, enquiries, cancelled), so they stay fixed
export const BASE_STATUSES = ['Enquiry', 'Tentative', 'Confirmed', 'Completed', 'Cancelled']

const bad = (message) => Object.assign(new Error(message), { expected: true })

export function useEventOptions() {
  const { data } = useDoc('settings/eventOptions')
  const types = Array.isArray(data?.types) ? data.types : DEFAULT_TYPES
  const services = Array.isArray(data?.services) ? data.services : DEFAULT_SERVICES
  const extraStatuses = Array.isArray(data?.statuses) ? data.statuses : []
  const statuses = [...BASE_STATUSES, ...extraStatuses]

  const lists = { types, services, statuses }
  // statuses saves only the custom ones; the built-in five are always added in code
  const stored = { types, services, statuses: extraStatuses }

  const save = (patch) =>
    setDoc(doc(db, 'settings', 'eventOptions'), { ...patch, updatedAt: serverTimestamp() }, { merge: true })

  // Returns the saved name (or the existing one if it was already there)
  async function add(kind, raw) {
    const value = (raw || '').trim()
    if (!value) throw bad('Enter a name first.')
    if (value.length > 40) throw bad('Use 40 characters or fewer.')
    if (value.includes('/') || /^__.*__$/.test(value)) throw bad('This name is not allowed. Remove special characters.')
    const hit = lists[kind].find((x) => x.toLowerCase() === value.toLowerCase())
    if (hit) return hit
    await save({ [kind]: [...stored[kind], value] })
    return value
  }

  async function remove(kind, value) {
    await save({ [kind]: stored[kind].filter((x) => x !== value) })
  }

  return { types, services, statuses, add, remove }
}