import { useDoc } from '../hooks'
import { amountInWords, calcTotals, lineAmount, termsList } from '../invoiceUtils'
import { cn, formatDate, formatINR } from '../utils'

function Line({ label, value, bold, muted }) {
  return (
    <div
      className={cn(
        'flex justify-between gap-4 py-1',
        bold && 'mt-1 border-t border-ink pt-2 text-[13px] font-semibold',
        muted && 'text-neutral-600'
      )}
    >
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  )
}

const Label = ({ children }) => <p className="text-[11px] font-semibold text-neutral-500">{children}</p>

// The A4 invoice. Used for the live preview and for the print copy.
export default function InvoiceSheet({ inv, logo, bg }) {
  const { data: sealDoc } = useDoc('settings/invoiceSeal')
  const seal = sealDoc?.image || ''

  const t = calcTotals(inv)
  const s = inv.studio || {}
  const b = inv.billTo || {}
  const ev = inv.eventInfo || {}
  const items = (inv.items || []).filter((i) => (i.description || '').trim() || Number(i.rate))
  const payments = (inv.payments || []).filter((p) => Number(p.amount))
  const terms = termsList(inv.terms)
  const contact = [s.phone, s.email].filter(Boolean).join('  |  ')

  return (
    <div className="inv-sheet relative mx-auto w-[210mm] min-h-[297mm] bg-white p-[12mm] text-[12px] leading-relaxed text-ink shadow-lg">
      {bg && <div aria-hidden className="inv-bg" style={{ backgroundImage: `url(${bg})` }} />}

      <div className="relative z-10">
        {/* Header */}
        <header className="flex items-start justify-between gap-6 border-b-2 border-ink pb-4">
          <div className="flex min-w-0 items-start gap-3">
            {inv.showLogo && logo && (
              <img src={logo} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" />
            )}
            <div className="min-w-0">
              <h1 className="font-display text-[22px] font-bold leading-tight">{s.name}</h1>
              {s.address && <p className="mt-1 whitespace-pre-line text-[11px] text-neutral-600">{s.address}</p>}
              {contact && <p className="text-[11px] text-neutral-600">{contact}</p>}
              {s.gstin && <p className="text-[11px] text-neutral-600">GSTIN: {s.gstin}</p>}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-display text-[28px] font-bold leading-none">Invoice</p>
            <p className="mt-2 text-[12px] font-semibold">{inv.number}</p>
            <p className="text-[11px] text-neutral-600">Issued {formatDate(inv.issueDate)}</p>
            <p className="text-[11px] text-neutral-600">{inv.dueDate ? `Due ${formatDate(inv.dueDate)}` : 'Due on receipt'}</p>
          </div>
        </header>

        {/* Client and event */}
        <section className="avoid-break mt-5 grid grid-cols-2 gap-6">
          <div>
            <Label>Billed to</Label>
            <p className="mt-1 text-[13px] font-semibold">{b.name || '—'}</p>
            {b.address && <p className="whitespace-pre-line text-[11.5px]">{b.address}</p>}
            {b.phone && <p className="text-[11.5px]">{b.phone}</p>}
            {b.email && <p className="text-[11.5px]">{b.email}</p>}
          </div>
          {(ev.title || ev.when || ev.venue) && (
            <div>
              <Label>Event</Label>
              {ev.title && <p className="mt-1 text-[13px] font-semibold">{ev.title}</p>}
              {ev.when && <p className="text-[11.5px]">{ev.when}</p>}
              {ev.venue && <p className="text-[11.5px]">{ev.venue}</p>}
            </div>
          )}
        </section>

        {/* Items */}
        <table className="mt-5 w-full border-collapse">
          <thead>
            <tr className="border-y-2 border-ink text-left">
              <th className="w-9 py-2 pr-2 font-semibold">No.</th>
              <th className="py-2 pr-2 font-semibold">Description</th>
              <th className="w-14 px-2 py-2 text-right font-semibold">Qty</th>
              <th className="w-24 px-2 py-2 text-right font-semibold">Rate</th>
              <th className="w-28 py-2 pl-2 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-4 text-center text-neutral-400">No items yet</td>
              </tr>
            ) : (
              items.map((i, n) => (
                <tr key={i.id || n} className="avoid-break border-b border-neutral-200 align-top">
                  <td className="py-2 pr-2 text-neutral-500">{n + 1}</td>
                  <td className="py-2 pr-2">
                    <p className="font-medium">{i.description}</p>
                    {i.detail && <p className="whitespace-pre-line text-[11px] text-neutral-600">{i.detail}</p>}
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums">{Number(i.qty) || 0}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{formatINR(i.rate)}</td>
                  <td className="py-2 pl-2 text-right font-medium tabular-nums">{formatINR(lineAmount(i))}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* Totals, words, payment details */}
        <section className="avoid-break mt-4 grid grid-cols-[1fr_250px] gap-6">
          <div className="space-y-3 text-[11.5px]">
            <div>
              <Label>Amount in words</Label>
              <p>{amountInWords(t.total)}</p>
            </div>
            {inv.paymentInfo && (
              <div>
                <Label>Payment details</Label>
                <p className="whitespace-pre-line">{inv.paymentInfo}</p>
              </div>
            )}
            {inv.notes && (
              <div>
                <Label>Notes</Label>
                <p className="whitespace-pre-line">{inv.notes}</p>
              </div>
            )}
          </div>

          <div className="text-[12px]">
            <dl>
              <Line label="Subtotal" value={formatINR(t.subtotal)} />
              {t.discount > 0 && <Line label="Discount" value={`− ${formatINR(t.discount)}`} />}
              {t.taxRate > 0 && <Line label={`GST (${t.taxRate}%)`} value={formatINR(t.tax)} />}
              <Line label="Total" value={formatINR(t.total)} bold />
              {payments.map((p) => (
                <Line
                  key={p.id}
                  muted
                  label={`${p.label || 'Payment received'}${p.date ? `, ${formatDate(p.date)}` : ''}`}
                  value={`− ${formatINR(p.amount)}`}
                />
              ))}
            </dl>
            <div className="mt-2 flex items-center justify-between bg-ink px-3 py-2 text-white">
              <span className="text-[12px] font-semibold">Balance due</span>
              <span className="font-display text-[18px] font-bold tabular-nums">{formatINR(t.balance)}</span>
            </div>
          </div>
        </section>

        {/* Terms */}
        {terms.length > 0 && (
          <section className="mt-5">
            <h2 className="keep-next text-[11px] font-semibold text-neutral-500">Terms and conditions</h2>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[10.5px] leading-snug text-neutral-700">
              {terms.map((x, i) => (
                <li key={i} className="avoid-break">{x}</li>
              ))}
            </ol>
          </section>
        )}

        {/* Seal and signature */}
        <footer className="avoid-break mt-8 flex items-end justify-between gap-6 text-[11px]">
          <p className="text-neutral-600">Thank you for choosing {s.name}.</p>
          <div className="w-52 text-center">
            <p className="text-neutral-600">For {s.name}</p>
            {seal ? (
              <img
                src={seal}
                alt="Authorised signature and seal"
                style={{ height: '32mm' }}
                className="mx-auto mt-1 w-auto max-w-full object-contain"
              />
            ) : (
              <p className="mt-14 text-neutral-800">Authorised signatory</p>
            )}
          </div>
        </footer>
      </div>
    </div>
  )
}