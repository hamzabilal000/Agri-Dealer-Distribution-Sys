const rs = (n) => `₨${(Number(n) || 0).toLocaleString()}`

// What deleting this bill will do, worked out the same way as deleteSale on the server
export function billEffects(sale) {
  const back = (sale.items || [])
    .map((it) => ({ name: it.productName, unit: it.unit, quantity: it.quantity - (it.returnedQuantity || 0) }))
    .filter((it) => it.quantity > 0)
  const due = ['credit', 'partial'].includes(sale.status) ? sale.totalAmount - sale.paidAmount : 0
  const cashIn = (sale.payments || []).reduce((sum, p) => sum + (p.mode === 'cash' ? p.amount : 0), 0)
  const cash = Math.min(cashIn, sale.paidAmount || 0)
  return {
    stock: back.length ? `${back.map((it) => `${it.name} (${it.quantity} ${it.unit})`).join(', ')} will go back to stock.` : 'No change.',
    khata: sale.customer && due > 0 ? `${sale.customerName} will owe ${rs(due)} less.` : 'No change.',
    cash: cash > 0 ? `${rs(cash)} will be taken out of today's cash.` : 'No change.',
  }
}
