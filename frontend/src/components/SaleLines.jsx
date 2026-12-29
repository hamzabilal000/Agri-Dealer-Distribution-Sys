import { useId } from 'react'
import { HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi'
import PickOne from './PickOne.jsx'

const inp = 'w-full px-3 py-2.5 rounded-lg border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30'
const num = (value) => Number(value) || 0
const rs = (value) => `₨${num(value).toLocaleString()}`

/**
 * The product lines of a bill. Used by New Sale, Edit Bill and New Purchase.
 * fields: the number boxes, for example [{ key: 'quantity', label: 'Qty', min: 1 }]
 * lineTotal(item): the money of one line. checkStock: warn when more is typed than the shop has.
 */
export default function SaleLines({ items, inventory, fields, lineTotal, onChange, onAdd, onRemove, checkStock = false }) {
  const id = useId()
  const options = inventory.map((p) => ({
    value: p._id,
    label: `${p.productName}${p.packagingSize ? ` (${p.packagingSize})` : ''}`,
    note: `${p.quantity} ${p.unit || ''} in stock${p.companyName ? ` · ${p.companyName}` : ''}`,
    warn: checkStock && !(p.quantity > 0),
  }))
  // After the product comes the quantity, so the cursor goes there by itself
  const pick = (i, value) => { onChange(i, 'inventory', value); if (value) document.getElementById(`${id}-${i}`)?.focus() }

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs font-bold text-gv-primary uppercase tracking-wider">📦 Products</p>
        <button type="button" onClick={onAdd} className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold text-gv-accent bg-gv-accent/10 hover:bg-gv-accent/20"><HiOutlinePlus className="w-4 h-4" /> Add Product</button>
      </div>
      <div className="space-y-3">{items.map((it, i) => {
        const product = inventory.find((p) => p._id === it.inventory)
        const short = checkStock && product && num(it.quantity) > product.quantity
        return (
          <div key={i} className="grid grid-cols-6 sm:grid-cols-12 gap-2 items-end bg-gv-bg/30 rounded-xl p-3 border border-gv-border">
            <div className={`col-span-6 ${fields.length > 2 ? 'sm:col-span-4' : 'sm:col-span-6'}`}>
              <p className="text-[11px] font-semibold mb-1">Product</p>
              <PickOne options={options} value={it.inventory} onChange={(value) => pick(i, value)} label="Product" empty="Choose a product" className={inp} />
            </div>
            {fields.map((f, n) => (
              <div key={f.key} className="col-span-2">
                <label htmlFor={n ? `${id}-${i}-${f.key}` : `${id}-${i}`} className="block text-[11px] font-semibold mb-1">{f.label}</label>
                <input id={n ? `${id}-${i}-${f.key}` : `${id}-${i}`} type="number" inputMode="decimal" min={f.min || 0} value={it[f.key]} placeholder={f.placeholder} onChange={(e) => onChange(i, f.key, e.target.value)} className={`${inp} ${short && !n ? '!border-red-400' : ''}`} />
              </div>
            ))}
            <div className={`${fields.length > 2 ? 'col-span-6' : 'col-span-2'} sm:col-span-2 flex items-center justify-end gap-1 min-h-10`}>
              <span className="sm:hidden mr-auto text-xs text-gv-muted">{fields.length > 2 ? 'Line total' : ''}</span>
              <p className="text-sm font-bold text-gv-text tabular-nums">{rs(lineTotal(it))}</p>
              {items.length > 1 && <button type="button" onClick={() => onRemove(i)} aria-label="Remove this product" title="Remove this product" className="p-1.5 rounded-lg hover:bg-red-50 text-red-500"><HiOutlineTrash className="w-4 h-4" /></button>}
            </div>
            {short && <p role="alert" className="col-span-full text-xs font-semibold text-red-600">Only {product.quantity} {product.unit} in stock.</p>}
          </div>
        )
      })}</div>
    </div>
  )
}
