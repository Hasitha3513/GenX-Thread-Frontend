import { money } from '../suite/kit'

const payFields = [
  ['Basic earnings', 'base'],
  ['Fixed and other allowances', 'allowance'],
  ['Overtime', 'overtime'],
  ['Commission', 'commission'],
  ['Bonus', 'bonus'],
  ['Incentive', 'incentive'],
  ['Arrears', 'arrears'],
  ['Gross pay', 'gross'],
  ['Employee EPF', 'staffEPF'],
  ['APIT', 'apit'],
  ['Loan recovery', 'recovery'],
  ['Other deductions', 'deduction'],
] as const

type PayLine = (typeof payFields)[number][1]
type Pay = Partial<Record<PayLine, number | null>>

export function PayLines({ pay }: { pay: Pay }) {
  return (
    <div className="hr-lines">
      {payFields
        .filter(([, k]) => pay[k] != null)
        .map(([title, k]) => (
          <div key={k}>
            <span>{title}</span>
            <b>{money(pay[k])}</b>
          </div>
        ))}
    </div>
  )
}
