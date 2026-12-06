import { doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore'
import { db } from './firebase'
import { useDoc } from './hooks'

// "Delivered" is built in and always last. The Dashboard and Production rely on it.
export const FINAL_STAGE = 'Delivered'
export const DEFAULT_STAGES = [
  'Data Backup', 'Culling', 'Photo Editing', 'Video Editing', 'Client Review', 'Album Design', 'Printing', 'Ready for Delivery',
]

const bad = (message) => Object.assign(new Error(message), { expected: true })
const same = (a, b) => a.toLowerCase() === b.toLowerCase()

function clean(raw) {
  const v = (raw || '').trim().replace(/\s+/g, ' ')
  if (!v) throw bad('Enter a name first.')
  if (v.length > 40) throw bad('Use 40 characters or fewer.')
  return v
}

export function usePipelineStages() {
  const { data, loading } = useDoc('settings/productionStages')
  const saved = Array.isArray(data?.stages) ? data.stages : null

  // the studio's own steps, without Delivered
  const custom = (saved ?? DEFAULT_STAGES).filter(
    (s, i, a) => typeof s === 'string' && s && !same(s, FINAL_STAGE) && a.indexOf(s) === i
  )
  const stages = [...custom, FINAL_STAGE]

  const save = (list) =>
    setDoc(doc(db, 'settings', 'productionStages'), { stages: list, updatedAt: serverTimestamp() }, { merge: true })

  // Returns the saved name (or the existing one if it was already there)
  async function add(raw) {
    const name = clean(raw)
    const hit = stages.find((s) => same(s, name))
    if (hit) return hit
    await save([...custom, name])
    return name
  }

  async function remove(name) {
    await save(custom.filter((s) => s !== name))
  }

  async function move(name, dir) {
    const i = custom.indexOf(name)
    const j = i + dir
    if (i < 0 || j < 0 || j >= custom.length) return
    const next = [...custom]
    const [item] = next.splice(i, 1)
    next.splice(j, 0, item)
    await save(next)
  }

  // Renames the step and every project that uses it
  async function rename(from, raw, projects) {
    const to = clean(raw)
    if (to === from) return
    if (stages.some((s) => s !== from && same(s, to))) throw bad(`"${to}" is already a step.`)
    const hit = projects.filter((p) => p.stage === from)
    await save(custom.map((s) => (s === from ? to : s)))
    for (let i = 0; i < hit.length; i += 400) {
      const batch = writeBatch(db)
      hit.slice(i, i + 400).forEach((p) =>
        batch.update(doc(db, 'production', p.id), { stage: to, updatedAt: serverTimestamp() })
      )
      await batch.commit()
    }
  }

  const reset = () => save(DEFAULT_STAGES)

  return { stages, custom, final: FINAL_STAGE, loading, add, remove, move, rename, reset }
}