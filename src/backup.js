import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore'
import { db } from './firebase'
import { todayStr } from './utils'

export const BACKUP_COLLECTIONS = ['events', 'clients', 'crew', 'production', 'invoices']

const stripStamps = (o) => {
  const { createdAt, updatedAt, ...rest } = o // eslint-disable-line no-unused-vars
  return rest
}

// Make nested data readable in an Excel cell
function flatten(row) {
  const out = {}
  for (const [k, v] of Object.entries(row)) {
    if (v === null || v === undefined) out[k] = ''
    else if (k === 'services' && typeof v === 'object') out[k] = Object.keys(v).filter((x) => v[x]).join(', ')
    else if (k === 'items' && Array.isArray(v)) out[k] = v.map((i) => `${i.description} (${i.qty} x ${i.rate})`).join(' | ')
    else if (k === 'payments' && Array.isArray(v)) out[k] = v.map((p) => `${p.amount}${p.date ? ` on ${p.date}` : ''}`).join(' | ')
    else if (Array.isArray(v)) out[k] = v.map((x) => (typeof x === 'object' ? JSON.stringify(x) : x)).join(' | ')
    else if (typeof v === 'object') out[k] = Object.entries(v).filter(([, x]) => x).map(([a, b]) => `${a}: ${b}`).join(', ')
    else out[k] = v
  }
  return out
}

export async function exportBackup(studioName) {
  const [{ default: JSZip }, XLSX] = await Promise.all([import('jszip'), import('xlsx')])

  const data = { _metadata: { exportedAt: new Date().toISOString(), version: '3.0', studio: studioName } }
  for (const name of BACKUP_COLLECTIONS) {
    const snap = await getDocs(collection(db, name))
    data[name] = snap.docs.map((d) => ({ _id: d.id, ...stripStamps(d.data()) }))
  }
  const defaults = await getDoc(doc(db, 'settings', 'invoiceDefaults'))
  if (defaults.exists()) data.settings = { invoiceDefaults: stripStamps(defaults.data()) }

  const zip = new JSZip()
  zip.file('System_Restore_Data.json', JSON.stringify(data, null, 2))
  for (const name of BACKUP_COLLECTIONS) {
    if (!data[name].length) continue
    const sheet = XLSX.utils.json_to_sheet(data[name].map(flatten))
    const book = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(book, sheet, name)
    zip.file(`${name[0].toUpperCase()}${name.slice(1)}.xlsx`, XLSX.write(book, { bookType: 'xlsx', type: 'array' }))
  }

  const blob = await zip.generateAsync({ type: 'blob' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const slug = (studioName || 'studio').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  a.href = url
  a.download = `${slug}-backup-${todayStr()}.zip`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
  return BACKUP_COLLECTIONS.reduce((n, c) => n + data[c].length, 0)
}

// Checks a JSON file before anything is written
export function parseBackup(text) {
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('This is not a valid JSON file.')
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('This file is not a studio backup.')

  const counts = {}
  let total = 0
  for (const name of BACKUP_COLLECTIONS) {
    const list = data[name]
    if (list === undefined) continue
    if (!Array.isArray(list)) throw new Error(`The "${name}" section is not a list.`)
    for (const row of list) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error(`The "${name}" section has an invalid record.`)
      if (row._id !== undefined && (typeof row._id !== 'string' || !row._id || row._id.includes('/')))
        throw new Error(`The "${name}" section has a record with an invalid ID.`)
    }
    counts[name] = list.length
    total += list.length
  }
  const defaults = data.settings?.invoiceDefaults
  const hasDefaults = !!defaults && typeof defaults === 'object' && !Array.isArray(defaults)
  if (!total && !hasDefaults) throw new Error('No studio data found in this file.')
  return { data, counts, total, hasDefaults }
}

export async function restoreBackup({ data, hasDefaults }) {
  const ops = []
  for (const name of BACKUP_COLLECTIONS) {
    for (const row of data[name] || []) {
      const { _id, ...rest } = row
      const ref = _id ? doc(db, name, _id) : doc(collection(db, name))
      // old backups stored timestamps as plain objects, so they are dropped and refreshed
      ops.push((batch) => batch.set(ref, { ...stripStamps(rest), updatedAt: serverTimestamp() }, { merge: true }))
    }
  }
  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(db)
    ops.slice(i, i + 400).forEach((op) => op(batch))
    await batch.commit()
  }
  if (hasDefaults) {
    await setDoc(
      doc(db, 'settings', 'invoiceDefaults'),
      { ...stripStamps(data.settings.invoiceDefaults), updatedAt: serverTimestamp() },
      { merge: true }
    )
  }
  return ops.length
}