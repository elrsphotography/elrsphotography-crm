import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
} from 'firebase/auth'
import { doc, onSnapshot, writeBatch, serverTimestamp } from 'firebase/firestore'
import { auth, db } from './firebase'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  // staff/{uid} decides who may open this studio's data
  const [staffState, setStaffState] = useState({ uid: null, data: null })

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        setUser(u)
        setAuthReady(true)
      }),
    []
  )

  const uid = user?.uid
  useEffect(() => {
    if (!uid) return
    return onSnapshot(
      doc(db, 'staff', uid),
      (snap) => setStaffState({ uid, data: snap.exists() ? snap.data() : null }),
      (err) => {
        console.error('staff listener', err)
        setStaffState({ uid, data: null })
      }
    )
  }, [uid])

  const staff = uid && staffState.uid === uid ? staffState.data : null
  const loading = !authReady || (!!uid && staffState.uid !== uid)

  const value = useMemo(
    () => ({
      user,
      staff,
      isStaff: !!staff,
      isOwner: staff?.role === 'owner',
      loading,
      login: (email, password) => signInWithEmailAndPassword(auth, email, password),
      registerEmail: (email, password) => createUserWithEmailAndPassword(auth, email, password),
      loginWithGoogle: () => signInWithPopup(auth, new GoogleAuthProvider()),
      logout: () => signOut(auth),
      // First signup on a fresh studio: create the studio record and make this user the owner.
      claimStudio: async (studioName) => {
        const u = auth.currentUser
        const batch = writeBatch(db)
        batch.set(doc(db, 'settings', 'studio'), {
          name: studioName,
          ownerUid: u.uid,
          createdAt: serverTimestamp(),
        })
        batch.set(doc(db, 'staff', u.uid), {
          email: u.email || '',
          name: u.displayName || '',
          role: 'owner',
          createdAt: serverTimestamp(),
        })
        await batch.commit()
      },
    }),
    [user, staff, loading]
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}