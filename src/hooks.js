import { useEffect, useMemo, useState } from 'react'
import {
  collection,
  doc,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  writeBatch,
  setDoc,
} from 'firebase/firestore'
import { db } from './firebase'
import { useAuth } from './AuthContext'
import { EXPENSE_CATEGORIES } from './utils'

// Live list of every document in a collection.  const { data, loading } = useCollection('events')
export function useCollection(name) {
  const { isStaff } = useAuth()
  const [state, setState] = useState({ data: [], loading: true })

  useEffect(() => {
    if (!isStaff) return
    return onSnapshot(
      collection(db, name),
      (snap) =>
        setState({ data: snap.docs.map((d) => ({ id: d.id, ...d.data() })), loading: false }),
      (err) => {
        console.error(`[${name}]`, err)
        setState({ data: [], loading: false })
      }
    )
  }, [name, isStaff])

  return state
}

// Live single document.  useDoc('settings/appBg')   (pass null to skip)
export function useDoc(path) {
  const [state, setState] = useState({ data: null, loading: true })

  useEffect(() => {
    if (!path) return
    return onSnapshot(
      doc(db, ...path.split('/')),
      (snap) =>
        setState({ data: snap.exists() ? { id: snap.id, ...snap.data() } : null, loading: false }),
      (err) => {
        console.error(`[${path}]`, err)
        setState({ data: null, loading: false })
      }
    )
  }, [path])

  return path ? state : { data: null, loading: false }
}

// Write helpers (timestamps added automatically)
export const addItem = (col, data) =>
  addDoc(collection(db, col), { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })

export const updateItem = (col, id, data) =>
  updateDoc(doc(db, col, id), { ...data, updatedAt: serverTimestamp() })

export const removeItem = (col, id) => deleteDoc(doc(db, col, id))

// Add several documents in one atomic write
export async function addMany(col, items) {
  const batch = writeBatch(db)
  items.forEach((item) =>
    batch.set(doc(collection(db, col)), { ...item, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
  )
  await batch.commit()
}

// This studio's own expense categories (settings/expenseCategories).
// Starts with the default list; the studio can add its own and remove ones it never uses.
export function useCategories(expenses = []) {
  const { data } = useDoc('settings/expenseCategories')
  const saved = Array.isArray(data?.list) && data.list.length ? data.list : EXPENSE_CATEGORIES

  const categories = useMemo(() => {
    // Categories already used by old expenses always stay visible, even if not in the saved list
    const known = new Set(saved.map((c) => c.toLowerCase()))
    const extra = [...new Set(expenses.map((x) => x.category).filter(Boolean))].filter((c) => !known.has(c.toLowerCase()))
    return [...saved, ...extra]
  }, [saved, expenses])

  const usage = (name) => expenses.filter((x) => x.category === name).length
  const save = (list) => setDoc(doc(db, 'settings', 'expenseCategories'), { list, updatedAt: serverTimestamp() })

  return {
    categories,
    usage,
    // Returns the category name that was added (or the existing one if it is a duplicate)
    add: async (name) => {
      const clean = name.trim().replace(/\s+/g, ' ')
      if (!clean) return null
      const existing = categories.find((c) => c.toLowerCase() === clean.toLowerCase())
      if (existing) return existing
      await save([...categories, clean])
      return clean
    },
    // Only categories with no expenses can be removed
    remove: async (name) => {
      if (usage(name) > 0) return
      await save(categories.filter((c) => c !== name))
    },
  }
}