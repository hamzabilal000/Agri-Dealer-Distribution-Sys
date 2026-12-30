export const rs = (n) => `₨${(Number(n) || 0).toLocaleString()}`

// How many of this line can still come back. 0.3 - 0.1 is 0.19999999999999998 for a computer.
export const canReturn = (line) => Math.round((line.quantity - (line.returnedQuantity || 0)) * 1e6) / 1e6
export const hasSomethingToReturn = (bill) => (bill.items || []).some((line) => canReturn(line) > 0)

export const returnedValue = (bill) => Math.round((bill.returns || []).reduce((sum, r) => sum + (r.totalReturnAmount || 0), 0) * 100) / 100
// What the shop still has to pay for a purchase
export const purchaseDue = (p) => Math.max(0, Math.round(((p.totalAmount || 0) - (p.discountAmount || 0) - returnedValue(p) - (p.paidAmount || 0)) * 100) / 100)
