import { useRef, useState } from 'react'
import { deleteApp, initializeApp } from 'firebase/app'
import { createUserWithEmailAndPassword, getAuth, signOut } from 'firebase/auth'
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { Download, Loader2, Trash2, Upload, UserPlus } from 'lucide-react'
import { app, db } from '../firebase'
import { useAuth } from '../AuthContext'
import { useStudio } from '../StudioContext'
import { useCollection, useDoc } from '../hooks'
import { Badge, Button, Input, Modal, PageHeader, Panel, Textarea, toast } from '../components/ui'
import { compressLogo, compressPhoto, compressSeal } from '../image'
import { exportBackup, parseBackup, restoreBackup } from '../backup'
import { clearDemoData, seedDemoData } from '../seed'
import { DEFAULT_TERMS } from '../invoiceUtils'

function Card({ title, text, children }) {
  return (
    <Panel className="p-5">
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      {text && <p className="mt-1 text-sm text-neutral-500">{text}</p>}
      <div className="mt-4">{children}</div>
    </Panel>
  )
}

// Compress first, then store the base64 text on a settings document
async function saveImage(make, path, field, okMessage) {
  let image
  try {
    image = await make()
  } catch (err) {
    return toast(
      err.message === 'too-large'
        ? 'This image is too large even after compressing. Try a smaller one.'
        : 'Could not read this image. Use a JPG or PNG.',
      'error'
    )
  }
  try {
    await setDoc(doc(db, ...path), { [field]: image, updatedAt: serverTimestamp() }, { merge: true })
    toast(okMessage)
  } catch (err) {
    console.error(err)
    toast('Could not save the image. Try again.', 'error')
  }
}

function ImageField({ label, hint, value, round, onFile, onRemove }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)

  async function pick(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    await onFile(file)
    setBusy(false)
  }

  return (
    <div>
      <p className="mb-1 text-xs font-medium text-neutral-700">{label}</p>
      <div className="flex flex-wrap items-center gap-4">
        {value ? (
          <img
            src={value}
            alt=""
            className={round ? 'h-16 w-16 rounded-full border border-neutral-200 object-cover' : 'h-24 w-40 rounded-lg border border-neutral-200 object-cover'}
          />
        ) : (
          <div className={round ? 'flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-neutral-300 text-xs text-neutral-400' : 'flex h-24 w-40 items-center justify-center rounded-lg border border-dashed border-neutral-300 text-xs text-neutral-400'}>
            None
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept="image/*" className="sr-only" onChange={pick} />
          <Button variant="secondary" loading={busy} onClick={() => input.current.click()}>
            <Upload className="h-4 w-4" /> {value ? 'Replace' : 'Choose image'}
          </Button>
          {value && <Button variant="ghost" onClick={onRemove}>Remove</Button>}
        </div>
      </div>
      {hint && <p className="mt-1 text-xs text-neutral-400">{hint}</p>}
    </div>
  )
}

/* ---------- Studio ---------- */
function StudioCard() {
  const { studio, logo } = useStudio()
  const [name, setName] = useState(studio?.name || '')
  const [busy, setBusy] = useState(false)

  async function saveName(e) {
    e.preventDefault()
    const n = name.trim()
    if (!n) return toast('Enter the studio name.', 'error')
    setBusy(true)
    try {
      await setDoc(doc(db, 'settings', 'studio'), { name: n, updatedAt: serverTimestamp() }, { merge: true })
      toast('Studio name saved')
    } catch (err) {
      console.error(err)
      toast('Could not save the name. Try again.', 'error')
    }
    setBusy(false)
  }

  return (
    <Card title="Studio" text="The name and logo appear on the landing page, login screen, sidebar and invoices.">
      <form onSubmit={saveName} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Input label="Studio name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <Button type="submit" loading={busy} disabled={name.trim() === (studio?.name || '')}>Save name</Button>
      </form>
      <div className="mt-5">
        <ImageField
          label="Logo"
          round
          value={logo}
          hint="A square image works best. It is shrunk automatically."
          onFile={(file) => saveImage(() => compressLogo(file), ['settings', 'studio'], 'logo', 'Logo updated')}
          onRemove={() => saveImage(async () => '', ['settings', 'studio'], 'logo', 'Logo removed')}
        />
      </div>
    </Card>
  )
}

function BackgroundsCard() {
  const { appBg } = useStudio()
  const { data: inv } = useDoc('settings/invoiceBg')
  const invoiceBg = inv?.image || ''
  const go = (path, field, msg) => (file) => saveImage(() => compressPhoto(file), path, field, msg)

  return (
    <Card title="Background photos" text="Both are shown very faintly behind text, so any photo of your work is fine.">
      <div className="space-y-6">
        <ImageField
          label="App background"
          value={appBg}
          hint="Faint, greyscale backdrop behind every page."
          onFile={go(['settings', 'appBg'], 'image', 'App background updated')}
          onRemove={() => saveImage(async () => '', ['settings', 'appBg'], 'image', 'App background removed')}
        />
        <ImageField
          label="Invoice background"
          value={invoiceBg}
          hint="Faint watermark on printed invoices."
          onFile={go(['settings', 'invoiceBg'], 'image', 'Invoice background updated')}
          onRemove={() => saveImage(async () => '', ['settings', 'invoiceBg'], 'image', 'Invoice background removed')}
        />
      </div>
    </Card>
  )
}
/* ---------- Invoice seal ---------- */
function SealCard() {
  const { data } = useDoc('settings/invoiceSeal')
  const seal = data?.image || ''
  const input = useRef(null)
  const [busy, setBusy] = useState(false)

  async function pick(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    await saveImage(() => compressSeal(file), ['settings', 'invoiceSeal'], 'image', 'Seal updated')
    setBusy(false)
  }

  return (
    <Card
      title="Invoice seal and signature"
      text="Printed above the authorised signatory on every invoice, in place of the signature line. Use your stamp or signed seal."
    >
      <div className="flex flex-wrap items-center gap-4">
        {seal ? (
          <img src={seal} alt="" className="h-28 w-28 rounded-lg border border-neutral-200 bg-white object-contain p-1" />
        ) : (
          <div className="flex h-28 w-28 items-center justify-center rounded-lg border border-dashed border-neutral-300 text-xs text-neutral-400">
            None
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept="image/*" className="sr-only" onChange={pick} />
          <Button variant="secondary" loading={busy} onClick={() => input.current.click()}>
            <Upload className="h-4 w-4" /> {seal ? 'Replace' : 'Choose image'}
          </Button>
          {seal && (
            <Button variant="ghost" onClick={() => saveImage(async () => '', ['settings', 'invoiceSeal'], 'image', 'Seal removed')}>
              Remove
            </Button>
          )}
        </div>
      </div>
      <p className="mt-2 text-xs text-neutral-400">
        A PNG with a transparent background is best. A white or checkered background is removed automatically and the empty margins are trimmed.
      </p>
    </Card>
  )
}
/* ---------- Invoice defaults ---------- */
function DefaultsForm({ initial }) {
  const [f, setF] = useState({
    terms: initial?.terms ?? DEFAULT_TERMS,
    notes: initial?.notes || '',
    paymentInfo: initial?.paymentInfo || '',
    address: initial?.studio?.address || '',
    phone: initial?.studio?.phone || '',
    email: initial?.studio?.email || '',
    gstin: initial?.studio?.gstin || '',
  })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await setDoc(
        doc(db, 'settings', 'invoiceDefaults'),
        {
          terms: f.terms.trim(),
          notes: f.notes.trim(),
          paymentInfo: f.paymentInfo.trim(),
          studio: { address: f.address.trim(), phone: f.phone.trim(), email: f.email.trim(), gstin: f.gstin.trim() },
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
      toast('Invoice defaults saved')
    } catch (err) {
      console.error(err)
      toast('Could not save the defaults. Try again.', 'error')
    }
    setBusy(false)
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <Textarea label="Address" rows={2} value={f.address} onChange={set('address')} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Input label="Phone" value={f.phone} onChange={set('phone')} />
        <Input label="Email" value={f.email} onChange={set('email')} />
        <Input label="GSTIN" value={f.gstin} onChange={set('gstin')} hint="Optional" />
      </div>
      <Textarea label="Payment details" rows={3} value={f.paymentInfo} onChange={set('paymentInfo')}
        placeholder={'UPI: name@bank\nAccount name, number, IFSC'} />
      <Textarea label="Notes" rows={2} value={f.notes} onChange={set('notes')} placeholder="Optional line printed on every invoice" />
      <Textarea label="Terms and conditions" rows={10} value={f.terms} onChange={set('terms')} hint="One term per line. They print as a numbered list." />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy}>Save defaults</Button>
        <Button type="button" variant="secondary" onClick={() => setF((s) => ({ ...s, terms: DEFAULT_TERMS }))}>
          Reset terms to standard
        </Button>
      </div>
    </form>
  )
}

function DefaultsCard() {
  const { data, loading } = useDoc('settings/invoiceDefaults')
  return (
    <Card title="Invoice defaults" text="New invoices start with these details. You can still edit each invoice before printing.">
      {loading ? <Loader2 className="h-5 w-5 animate-spin text-neutral-400" /> : <DefaultsForm initial={data} />}
    </Card>
  )
}

/* ---------- Team (owner only) ---------- */
function TeamCard() {
  const { user } = useAuth()
  const { data: staff, loading } = useCollection('staff')
  const [f, setF] = useState({ name: '', email: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [del, setDel] = useState(null)
  const [removing, setRemoving] = useState(false)
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))

  async function add(e) {
    e.preventDefault()
    const email = f.email.trim().toLowerCase()
    if (!email) return toast('Enter an email address.', 'error')
    if (f.password.length < 6) return toast('Use a password with at least 6 characters.', 'error')

    setBusy(true)
    let secondary
    try {
      // A second Firebase app creates the login, so the owner stays signed in here
      secondary = initializeApp(app.options, `staff-${Date.now()}`)
      const auth2 = getAuth(secondary)
      const cred = await createUserWithEmailAndPassword(auth2, email, f.password)
      await signOut(auth2)
      await setDoc(doc(db, 'staff', cred.user.uid), {
        email,
        name: f.name.trim(),
        role: 'staff',
        createdAt: serverTimestamp(),
      })
      toast('Team member added')
      setF({ name: '', email: '', password: '' })
    } catch (err) {
      console.error(err)
      toast(
        err.code === 'auth/email-already-in-use'
          ? 'This email already has a login. Use a different email, or delete that login in Firebase Authentication first.'
          : err.code === 'auth/weak-password'
            ? 'Use a password with at least 6 characters.'
            : err.code === 'auth/invalid-email'
              ? 'Enter a valid email address.'
              : 'Could not add the team member. Try again.',
        'error'
      )
    }
    if (secondary) await deleteApp(secondary).catch(() => {})
    setBusy(false)
  }

  async function remove() {
    setRemoving(true)
    try {
      await deleteDoc(doc(db, 'staff', del.id))
      toast('Access removed')
      setDel(null)
    } catch (err) {
      console.error(err)
      toast('Could not remove access.', 'error')
    }
    setRemoving(false)
  }

  const sorted = [...staff].sort((a, b) => (a.role === 'owner' ? 0 : 1) - (b.role === 'owner' ? 0 : 1) || (a.email || '').localeCompare(b.email || ''))

  return (
    <Card title="Team" text="People you add here can sign in with their email and password and use the studio data. Only you can manage the team.">
      {loading ? (
        <Loader2 className="h-5 w-5 animate-spin text-neutral-400" />
      ) : (
        <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">
          {sorted.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {s.name || s.email} {s.id === user.uid && <span className="font-normal text-neutral-400">(you)</span>}
                </p>
                {s.name && <p className="truncate text-xs text-neutral-500">{s.email}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Badge tone={s.role === 'owner' ? 'dark' : 'neutral'}>{s.role === 'owner' ? 'Owner' : 'Staff'}</Badge>
                {s.role !== 'owner' && (
                  <button onClick={() => setDel(s)} aria-label={`Remove ${s.email}`}
                    className="rounded-lg p-2 text-neutral-500 hover:bg-red-50 hover:text-red-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="mt-5 space-y-3 border-t border-neutral-100 pt-5">
        <h4 className="text-sm font-semibold">Add a team member</h4>
        <div className="grid gap-3 sm:grid-cols-3">
          <Input label="Name" value={f.name} onChange={set('name')} />
          <Input label="Email" type="email" required value={f.email} onChange={set('email')} />
          <Input label="Temporary password" type="text" required minLength={6} value={f.password} onChange={set('password')} autoComplete="off" />
        </div>
        <p className="text-xs text-neutral-400">Share the email and password with them privately. They sign in on the login page with email and password.</p>
        <Button type="submit" loading={busy}><UserPlus className="h-4 w-4" /> Add team member</Button>
      </form>

      <Modal open={!!del} onClose={() => setDel(null)} title="Remove access?" size="sm">
        <p className="text-sm text-neutral-600">
          {del?.email} will no longer be able to open this studio's data. Their login still exists in Firebase, but it has no access. You can add them again later.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDel(null)}>Keep access</Button>
          <Button variant="danger" loading={removing} onClick={remove}>Remove access</Button>
        </div>
      </Modal>
    </Card>
  )
}

/* ---------- Backup ---------- */
function BackupCard({ canRestore }) {
  const { name } = useStudio()
  const input = useRef(null)
  const [exporting, setExporting] = useState(false)
  const [pending, setPending] = useState(null) // { fileName, parsed }
  const [restoring, setRestoring] = useState(false)

  async function doExport() {
    setExporting(true)
    try {
      const n = await exportBackup(name)
      toast(`Backup downloaded, ${n} records`)
    } catch (err) {
      console.error(err)
      toast('Could not create the backup. Try again.', 'error')
    }
    setExporting(false)
  }

  async function pick(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      setPending({ fileName: file.name, parsed: parseBackup(await file.text()) })
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  async function doRestore() {
    setRestoring(true)
    try {
      const n = await restoreBackup(pending.parsed)
      toast(`Restored ${n} records`)
      setPending(null)
    } catch (err) {
      console.error(err)
      toast('Restore failed part way. Run it again with the same file to finish.', 'error')
    }
    setRestoring(false)
  }

  const counts = pending ? Object.entries(pending.parsed.counts).filter(([, n]) => n > 0) : []

  return (
    <Card title="Backup and restore" text="Download all your events, clients, crew, projects and invoices. The ZIP holds one Excel file for each and a restore file.">
      <div className="flex flex-wrap gap-2">
        <Button loading={exporting} onClick={doExport}><Download className="h-4 w-4" /> Download backup</Button>
        {canRestore && (
          <>
            <input ref={input} type="file" accept=".json,application/json" className="sr-only" onChange={pick} />
            <Button variant="secondary" onClick={() => input.current.click()}><Upload className="h-4 w-4" /> Restore from file</Button>
          </>
        )}
      </div>
      {canRestore && (
        <p className="mt-3 text-xs text-neutral-400">
          To restore, choose <span className="font-medium">System_Restore_Data.json</span> from inside the ZIP. Backups from your old app work too. Background photos and team logins are not part of a backup.
        </p>
      )}

      <Modal open={!!pending} onClose={() => !restoring && setPending(null)} title="Restore this backup?" size="sm">
        <p className="text-sm text-neutral-600">
          {pending?.fileName} contains {counts.map(([k, n]) => `${n} ${k}`).join(', ') || 'invoice defaults only'}.
          Records with the same ID will be overwritten, and the rest are added. Nothing is deleted.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" disabled={restoring} onClick={() => setPending(null)}>Cancel</Button>
          <Button loading={restoring} onClick={doRestore}>Restore data</Button>
        </div>
      </Modal>
    </Card>
  )
}

/* ---------- Demo data (only while running npm run dev) ---------- */
function DemoCard() {
  const { name } = useStudio()
  const [busy, setBusy] = useState('')

  async function run(kind) {
    setBusy(kind)
    try {
      if (kind === 'add') {
        const c = await seedDemoData(name)
        toast(`Added ${c.events} events, ${c.clients} clients, ${c.crew} crew, ${c.projects} projects and ${c.invoices} invoices`)
      } else {
        toast(`Removed ${await clearDemoData()} demo records`)
      }
    } catch (err) {
      console.error(err)
      toast('Could not complete that. Check the console.', 'error')
    }
    setBusy('')
  }

  return (
    <Card title="Demo data" text="For testing only. Adds sample clients, crew, events, projects and invoices dated around today. Removing it deletes only the sample records.">
      <div className="flex flex-wrap gap-2">
        <Button loading={busy === 'add'} disabled={!!busy} onClick={() => run('add')}>Add demo data</Button>
        <Button variant="danger" loading={busy === 'remove'} disabled={!!busy} onClick={() => run('remove')}>Remove demo data</Button>
      </div>
    </Card>
  )
}

export default function Settings() {
  const { isOwner } = useAuth()

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="Settings"
        subtitle={isOwner ? 'Studio details, team, invoices and backups' : 'Invoice defaults and backups'}
      />
      {isOwner && <StudioCard />}
      {isOwner && <BackgroundsCard />}
      {isOwner && <SealCard />}
      <DefaultsCard />
      {isOwner && <TeamCard />}
      <BackupCard canRestore={isOwner} />
      {isOwner && import.meta.env.DEV && <DemoCard />}
    </div>
  )
}