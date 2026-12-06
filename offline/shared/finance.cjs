"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recalculateSale = recalculateSale;
/**
 * Recalculate sale totals on the backend — authoritative numbers.
 * Frontend previews may differ due to rounding; backend totals win.
 */
function recalculateSale(items, invoiceDiscountPct, storeTaxRate // fraction e.g. 0.16
) {
    const subtotal = items.reduce((acc, i) => acc + i.unitPrice * i.qty, 0);
    const itemDiscountAmt = items.reduce((acc, i) => acc + i.unitPrice * i.qty * (i.discount / 100), 0);
    const afterItemDiscount = subtotal - itemDiscountAmt;
    const invoiceDiscountAmt = afterItemDiscount * (invoiceDiscountPct / 100);
    const afterAllDiscounts = afterItemDiscount - invoiceDiscountAmt;
    // Per-item tax
    const taxAmt = items.reduce((acc, i) => {
        const lineNet = i.unitPrice * i.qty * (1 - i.discount / 100) * (1 - invoiceDiscountPct / 100);
        const rate = i.taxRate !== undefined ? i.taxRate / 100 : storeTaxRate;
        return acc + lineNet * rate;
    }, 0);
    const total = round3(afterAllDiscounts + taxAmt);
    return {
        subtotal: round3(subtotal),
        itemDiscountAmt: round3(itemDiscountAmt),
        invoiceDiscountAmt: round3(invoiceDiscountAmt),
        taxAmt: round3(taxAmt),
        total,
    };
}
function round3(n) { return Math.round(n * 1000) / 1000; }
