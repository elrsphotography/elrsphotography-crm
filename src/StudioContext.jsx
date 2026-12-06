import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from './firebase'
import { useAuth } from './AuthContext'
import { useDoc } from './hooks'

const Ctx = createContext(null)
export const useStudio = () => useContext(Ctx)

// Branding for THIS studio: name, logo (public) and app background (staff only).
export function StudioProvider({ children }) {
  const { isStaff } = useAuth()
  const [state, setState] = useState({ studio: null, ready: false })

  useEffect(
    () =>
      onSnapshot(
        doc(db, 'settings', 'studio'),
        (snap) => setState({ studio: snap.exists() ? snap.data() : null, ready: true }),
        (err) => {
          console.error('studio listener', err)
          setState({ studio: null, ready: true })
        }
      ),
    []
  )

  const { data: bg } = useDoc(isStaff ? 'settings/appBg' : null)

  const name = state.studio?.name || 'Your Studio'
  const logo = state.studio?.logo || ''

  useEffect(() => {
    document.title = `${name} | Studio Portal`
  }, [name])

  useEffect(() => {
    if (!logo) return
    let link = document.querySelector("link[rel~='icon']")
    if (!link) {
      link = document.createElement('link')
      link.rel = 'icon'
      document.head.appendChild(link)
    }
    link.href = logo
  }, [logo])

  const value = useMemo(
    () => ({
      studio: state.studio,
      ready: state.ready,
      hasOwner: !!state.studio,
      name,
      logo,
      appBg: bg?.image || '',
    }),
    [state, name, logo, bg]
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}