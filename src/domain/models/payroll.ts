export type PayTerms = {
  basis: 'Monthly' | 'Daily' | 'Hourly'
  salary: number
  allowance: number
  standard: number
}
export type AttendanceTotals = { days: number; leave: number; regular: number; unpaid: number }
