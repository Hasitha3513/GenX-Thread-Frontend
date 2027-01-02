// @ts-check
/** @typedef {{status: string, date: string, credit: string, debit: string, amount: number}} Entry */
/** @param {{journals: readonly Entry[]}} db @param {string} from @param {string} to */
export function journalImpact(db, from, to) {
  const pnl = ['Operating expenses', 'Other income', 'Depreciation expense']
  return db.journals
    .filter((j) => j.status === 'Posted' && j.date >= from && j.date <= to)
    .reduce((s, j) => s + (Number(pnl.includes(j.credit)) - Number(pnl.includes(j.debit))) * j.amount, 0)
}
