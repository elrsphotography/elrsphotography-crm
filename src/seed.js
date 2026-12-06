import { collection, doc, getDocs, query, serverTimestamp, where, writeBatch } from 'firebase/firestore'
import { db } from './firebase'
import { DEFAULT_TERMS } from './invoiceUtils'
import { formatDate } from './utils'

const COLLECTIONS = ['events', 'clients', 'crew', 'production', 'invoices']

const pad = (n) => String(n).padStart(2, '0')
// offset 0 = today, 7 = a week from now, -7 = a week ago
const dayStr = (offset) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const CLIENTS = [
  { key: 'priya', name: 'Priya Raman', phone: '90000 00001', email: 'priya@example.com' },
  { key: 'arun', name: 'Arun Kumar', phone: '90000 00002', email: 'arun@example.com' },
  { key: 'meena', name: 'Meena Iyer', phone: '90000 00003', email: '' },
  { key: 'karthik', name: 'Karthik Subramanian', phone: '90000 00004', email: 'karthik@example.com' },
  { key: 'divya', name: 'Divya Nair', phone: '90000 00005', email: '' },
  { key: 'rahul', name: 'Rahul Menon', phone: '90000 00006', email: 'rahul@example.com' },
]

const CREW = [
  { key: 'suresh', name: 'Suresh Babu', role: 'Photographer', phone: '90000 10001', status: 'Active' },
  { key: 'anitha', name: 'Anitha Selvam', role: 'Videographer', phone: '90000 10002', status: 'Active' },
  { key: 'vignesh', name: 'Vignesh Raj', role: 'Candid Specialist', phone: '90000 10003', status: 'Active' },
  { key: 'lakshmi', name: 'Lakshmi Priya', role: 'Editor', phone: '90000 10004', status: 'Active' },
  { key: 'ravi', name: 'Ravi Chandran', role: 'Drone Operator', phone: '90000 10005', status: 'Inactive' },
]

// at: days from today, extra: extra days for multi-day events
const EVENTS = [
  { key: 'wedding', client: 'priya', name: 'Priya and Arun wedding', type: 'Wedding', at: 21, extra: 1, start: '07:00', end: '22:00', venue: 'Grand Palace, Coimbatore', status: 'Confirmed', total: 250000, advance: 100000, services: ['Photography', 'Videography', 'Candid', 'Drone', 'Album'], crew: ['suresh', 'anitha', 'vignesh'], notes: 'Two-day wedding, muhurtham at 7 AM on day one.' },
  { key: 'babyshower', client: 'divya', name: 'Divya baby shower', type: 'Baby shower', at: 0, start: '16:00', end: '19:00', venue: 'Lotus Banquet, Peelamedu', status: 'Confirmed', total: 35000, advance: 15000, services: ['Photography', 'Candid'], crew: ['vignesh'] },
  { key: 'maternity', client: 'meena', name: 'Meena maternity shoot', type: 'Maternity', at: 3, start: '10:00', end: '12:30', venue: 'Studio shoot', status: 'Tentative', total: 18000, advance: 5000, services: ['Photography'], crew: ['suresh'] },
  { key: 'corporate', client: 'karthik', name: 'Karthik annual day', type: 'Corporate', at: 9, start: '09:00', end: '17:00', venue: 'Tech Park Auditorium', status: 'Confirmed', total: 60000, advance: 30000, services: ['Photography', 'Videography'], crew: ['anitha'] },
  { key: 'engagement', client: 'rahul', name: 'Rahul engagement', type: 'Engagement', at: 14, start: '17:00', end: '21:00', venue: 'Hotel Orchid, Coimbatore', status: 'Enquiry', total: 45000, advance: 0, services: ['Photography', 'Videography'], crew: [] },
  { key: 'housewarming', client: 'meena', name: 'Meena housewarming', type: 'Other', at: 40, start: '08:00', end: '12:00', venue: 'Saibaba Colony', status: 'Confirmed', total: 20000, advance: 10000, services: ['Photography'], crew: ['vignesh'] },
  { key: 'reception', client: 'arun', name: 'Arun reception', type: 'Reception', at: -10, start: '18:00', end: '22:00', venue: 'Royal Hall, Tiruppur', status: 'Cancelled', total: 50000, advance: 10000, services: ['Photography'], crew: [] },
  { key: 'birthday', client: 'divya', name: 'Divya birthday party', type: 'Birthday', at: -7, start: '18:00', end: '21:00', venue: 'Green Garden, Race Course', status: 'Completed', total: 22000, advance: 22000, services: ['Photography', 'Candid'], crew: ['vignesh'] },
  { key: 'prewedding', client: 'priya', name: 'Priya pre-wedding shoot', type: 'Pre-wedding', at: -20, start: '06:00', end: '11:00', venue: 'Valparai tea estate', status: 'Completed', total: 80000, advance: 50000, services: ['Photography', 'Videography', 'Drone', 'Reels'], crew: ['suresh', 'anitha', 'ravi'] },
  { key: 'portrait', client: 'karthik', name: 'Karthik family portraits', type: 'Portrait', at: -45, start: '10:00', end: '12:00', venue: 'Studio shoot', status: 'Completed', total: 15000, advance: 15000, services: ['Photography'], crew: ['suresh'] },
  { key: 'cousin', client: 'meena', name: 'Meena cousin wedding', type: 'Wedding', at: -70, extra: 1, start: '07:00', end: '21:00', venue: 'Kalyana Mandapam, Pollachi', status: 'Completed', total: 160000, advance: 160000, services: ['Photography', 'Videography', 'Candid', 'Album'], crew: ['suresh', 'anitha'] },
]

const PROJECTS = [
  { event: 'birthday', stage: 'Photo Editing', due: 5, editor: 'lakshmi', notes: 'Edited gallery link and 1 photo book' },
  { event: 'prewedding', stage: 'Album Design', due: -2, editor: 'lakshmi', notes: '1 matte album, teaser reel and 30 edited photos' },
  { event: 'cousin', stage: 'Client Review', due: 1, editor: 'lakshmi', notes: '2 albums and a highlight film' },
  { event: 'portrait', stage: 'Delivered', due: -30, editor: 'lakshmi', notes: '20 edited photos and 1 framed print' },
]

export async function clearDemoData() {
  let removed = 0
  for (const name of COLLECTIONS) {
    const snap = await getDocs(query(collection(db, name), where('demo', '==', true)))
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = writeBatch(db)
      snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref))
      await batch.commit()
    }
    removed += snap.size
  }
  return removed
}

export async function seedDemoData(studioName = 'Studio') {
  await clearDemoData() // never doubles up

  const batch = writeBatch(db)
  const put = (col, data) => {
    const ref = doc(collection(db, col))
    batch.set(ref, { ...data, demo: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
    return ref.id
  }

  const clients = {}
  CLIENTS.forEach((c) => {
    clients[c.key] = { ...c, id: put('clients', { name: c.name, phone: c.phone, email: c.email }) }
  })

  const crew = {}
  CREW.forEach((c) => {
    crew[c.key] = c
    put('crew', { name: c.name, phone: c.phone, role: c.role, status: c.status })
  })
  const label = (key) => `${crew[key].name} (${crew[key].role})`

  const events = {}
  EVENTS.forEach((e) => {
    const c = clients[e.client]
    const id = put('events', {
      eventName: e.name,
      clientId: c.id,
      clientName: c.name,
      phone: c.phone,
      eventType: e.type,
      date: dayStr(e.at),
      endDate: dayStr(e.at + (e.extra || 0)),
      startTime: e.start,
      endTime: e.end,
      venue: e.venue,
      status: e.status,
      totalAmount: e.total,
      advance: e.advance,
      services: Object.fromEntries(e.services.map((s) => [s, true])),
      assignedCrew: e.crew.map(label),
      notes: e.notes || '',
    })
    events[e.key] = { ...e, id, c }
  })

  PROJECTS.forEach((p) => {
    const e = events[p.event]
    put('production', {
      eventId: e.id,
      eventName: e.name,
      stage: p.stage,
      dueDate: dayStr(p.due),
      editor: crew[p.editor].name,
      notes: p.notes,
    })
  })

  const invoice = (number, key, issueAt, dueAt, payments) => {
    const e = events[key]
    put('invoices', {
      number,
      eventId: e.id,
      clientId: e.c.id,
      clientName: e.c.name,
      issueDate: dayStr(issueAt),
      dueDate: dayStr(dueAt),
      billTo: { name: e.c.name, phone: e.c.phone, email: e.c.email, address: '' },
      eventInfo: { title: e.name, when: formatDate(dayStr(e.at)), venue: e.venue },
      studio: { name: studioName, address: '12, Sample Street, Coimbatore', phone: '90000 99999', email: 'hello@example.com', gstin: '' },
      showLogo: true,
      items: [{ id: 'i1', description: e.name, detail: e.services.join(', '), qty: 1, rate: e.total }],
      discount: 0,
      taxRate: 0,
      payments: payments.map((p, i) => ({ id: `p${i + 1}`, label: p.label, date: dayStr(p.at), amount: p.amount })),
      paymentInfo: 'UPI: studio@upi',
      notes: '',
      terms: DEFAULT_TERMS,
    })
  }
  invoice('INV-DEMO-001', 'prewedding', -20, -13, [{ label: 'Advance received', at: -40, amount: 50000 }]) // overdue
  invoice('INV-DEMO-002', 'birthday', -7, -7, [{ label: 'Advance received', at: -14, amount: 10000 }, { label: 'Final payment', at: -5, amount: 12000 }]) // paid

  await batch.commit()
  return { clients: CLIENTS.length, crew: CREW.length, events: EVENTS.length, projects: PROJECTS.length, invoices: 2 }
}