import React, { useState } from 'react'
import {
  Act,
  Field,
  Form,
  Inputs,
  Metrics,
  Table,
  dateKey,
  note,
  num,
  records,
  useApp,
  money,
  Print,
} from '../suite/kit'
import {
  estimate,
  employeeName,
  terms,
  workers,
  payTypes,
  policy,
  debtBalance,
  dues,
  dueRows,
  methods,
} from './pay'
import { total } from '../suite/core'
import { personOptions, personField, text, monthField } from './team'
const payrollRows = (db, m) => records(db, 'payroll').filter((x) => x.period === m)
const bankFields = [['method', 'Payment method', methods], text('reference', 'Payment reference')]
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
]
function Lines({ pay }) {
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
export function Slip({ r }) {
  const { db } = useApp(),
    b = r.base,
    x = records(db, 'payroll').find((p) => p.slip === r.id)
  return (
    <div className="hr-slip stack">
      <div className="between">
        <h2>{db.settings.name}</h2>
        <b>{r.period}</b>
      </div>
      <strong>
        {b.name || employeeName(db, r.employee)} · {b.code || r.employee}
      </strong>
      <small>
        {[b.department, b.title, b.basis, b.epfNo && 'EPF ' + b.epfNo].filter(Boolean).join(' · ')}
      </small>
      <p>
        {r.id} · {r.status} · {b.days} worked days · {b.leave} paid leave days
      </p>
      {b.coveredDays < b.calendarDays && (
        <small>
          Employment · {b.coveredDays} of {b.calendarDays} days · {b.proration} proration
        </small>
      )}
      <Lines pay={b} />
      {!b.hr && (
        <small>
          Other earnings {money(r.additions)} · Deductions {money(r.deductions)}
        </small>
      )}
      <div className="hr-total">
        <span>Net pay</span>
        <strong>{money(r.net)}</strong>
      </div>
      {b.hr && (
        <>
          <small>
            Employer EPF {money(b.employerEPF)} · Employer ETF {money(b.employerETF)} · Cost {money(b.cost)}
          </small>
          <small>
            Contribution bases · EPF {money(b.epfBase)} · ETF {money(b.etfBase)}
          </small>
        </>
      )}
      <small>
        Prepared by {r.user} · Reviewed by {r.reviewedBy || 'Pending'} · {r.note}
      </small>
      {x && (
        <b>
          {x.date} · {x.method} · {x.reference || x.id}
        </b>
      )}
      <small>HMTP demo payslip · No funds transferred.</small>
      <Print />
    </div>
  )
}
export function PayItems({ m }) {
  const { db, user } = useApp(),
    people = personOptions(db, m).filter((x) => terms(db, x.id, m))
  const flags = ['Exclude', 'Include']
  return (
    <>
      <div className="row wrap">
        <Act
          op="Add pay item"
          primary
          params={{ period: m }}
          disabled={!people.length}
          fields={[
            personField(people),
            ['component', 'Type', payTypes],
            num('amount', 'Amount · LKR', undefined, 1),
            ['epf', 'Include earning in EPF base', flags],
            ['etf', 'Include earning in ETF base', flags],
            note('Reason / tax reference'),
          ]}
        />
        <small>
          APIT and deductions are entered as positive amounts. Check bonus and allowance treatment with
          Accounts.
        </small>
      </div>
      <Table
        name="Pay-items"
        headers="Ref|Employee|Type|Amount|EPF|ETF|Reference|Status"
        rows={records(db, 'payItem')
          .filter((x) => x.period === m)
          .map((x) => [
            x.id,
            employeeName(db, x.employee),
            x.component,
            money(x.amount),
            x.epf ? 'Yes' : 'No',
            x.etf ? 'Yes' : 'No',
            x.note,
            x.cancelled ? 'Cancelled' : 'Added',
          ])}
        actions={([id, , , , , , , state]) =>
          state === 'Added' &&
          user.role !== 'HR' && <Act op="Cancel pay item" params={{ id }} fields={[note()]} />
        }
      />
    </>
  )
}
export function Advances({ m }) {
  const { db, user } = useApp(),
    people = personOptions(db, m).filter((x) => terms(db, x.id, m)),
    rows = records(db, 'staffLoan')
  return (
    <>
      <Metrics
        items={[
          ['Issued', money(total(rows, 'amount'))],
          ['Balance', money(total(rows, (x) => debtBalance(db, x)))],
          ['Recovered this month', money(total(payrollRows(db, m), 'recovery'))],
        ]}
      />
      {user.role === 'Manager' && (
        <div>
          <Act
            primary
            op="Issue staff advance"
            disabled={!people.length}
            info={<p>Records a simulated cash or bank outflow and schedules recovery from paid salaries.</p>}
            fields={[
              personField(people),
              ['purpose', 'Type', ['Salary advance', 'Staff loan']],
              num('amount', 'Principal', undefined, 1),
              num('installment', 'Recovery per salary', undefined, 1),
              monthField('start', 'First payroll month', m),
              ...bankFields,
              note(),
            ]}
          />
        </div>
      )}
      <Table
        name="Advances"
        headers="ID|Employee|Purpose|Start|Principal|Instalment|Balance|Reference"
        rows={rows.map((x) => [
          x.id,
          employeeName(db, x.employee),
          x.purpose,
          x.start,
          money(x.amount),
          money(x.installment),
          money(debtBalance(db, x)),
          x.reference,
        ])}
      />
    </>
  )
}
function Prepare({ m, list }) {
  const { run } = useApp(),
    [selected, pick] = useState([])
  return (
    <Form
      button="Prepare selected"
      disabled={!selected.length}
      submit={(a) =>
        run(
          { ...a, type: 'operation', op: 'Prepare payroll run', employees: selected, period: m },
          'Drafts sent for independent review',
        )
      }
    >
      <button
        type="button"
        className="link"
        onClick={() => pick(selected.length ? [] : list.map((x) => x.p.id))}
      >
        {selected.length ? 'Clear selection' : 'Select all payable staff'}
      </button>
      <div className="hr-checks">
        {list.map(({ p, b }) => (
          <label key={p.id}>
            <input
              type="checkbox"
              checked={selected.includes(p.id)}
              onChange={(e) =>
                pick(e.target.checked ? [...selected, p.id] : selected.filter((x) => x !== p.id))
              }
            />
            {p.name} · {money(b.net)}{' '}
            {b.coveredDays < b.calendarDays &&
              ' · ' + b.coveredDays + '/' + b.calendarDays + ' days · ' + b.proration}
          </label>
        ))}
      </div>
      <b>
        {m} ·{' '}
        {money(
          total(
            list.filter((x) => selected.includes(x.p.id)),
            (x) => x.b.net,
          ),
        )}
      </b>
      <small>
        Re-preparing replaces earlier unpaid slips. Review unpaid time and partial months. Calendar days mode
        prorates monthly basic and fixed allowances. Manual mode keeps them in full before adjustments.
      </small>
      <label className="hr-confirm">
        <input name="confirm" required type="checkbox" /> I checked attendance, EPF/ETF bases, APIT and
        adjustments.
      </label>
      <Inputs fields={[note('Payroll review reference')]} />
    </Form>
  )
}
export function Payroll({ m }) {
  const { db, user, show } = useApp(),
    manager = user.role === 'Manager',
    editor = user.role !== 'HR'
  const slips = records(db, 'slip').filter((r) => r.period === m),
    paid = payrollRows(db, m)
  const list = personOptions(db, m).map((p) => {
    const slip = slips.find((x) => x.employee === p.id && x.status !== 'Superseded')
    return { p, slip, b: slip?.status === 'Paid' ? slip.base : estimate(db, p.id, m) }
  })
  const open = list.filter((x) => x.b.hr && x.b.net > 0 && x.slip?.status !== 'Paid')
  const runs = records(db, 'payRun').filter((x) => x.period === m)
  return (
    <>
      <Metrics
        items={[
          ['Gross', money(total(list, (x) => x.b.gross ?? x.b.net))],
          ['Net payroll', money(total(list, (x) => (x.slip?.status === 'Paid' ? x.slip.net : x.b.net)))],
          ['Paid', money(total(paid, 'net'))],
          ['Total cost', money(total(list, (x) => x.b.cost ?? x.b.net))],
        ]}
      />
      <section className="panel stack">
        <div className="between wrap">
          <h2>Pay register · {m}</h2>
          {editor && (
            <button
              disabled={!open.length}
              className="btn gold"
              onClick={() => show('Prepare payroll', <Prepare list={open} m={m} />)}
            >
              Prepare payroll
            </button>
          )}
        </div>
        <p>
          Accounts prepares the run. A different manager approves and records the simulated payment. Check
          payroll details before posting. Legacy employees can be upgraded under Employees.
        </p>
        <Table
          name={'Payroll-' + m}
          headers="Employee|Name|Pay basis|Worked|OT|Bonus|Gross|Employee EPF|APIT|Recovery|Other|Net|Status"
          rows={list.map(({ p, b, slip }) => [
            p.id,
            p.name,
            b.basis || 'Legacy',
            b.days,
            money(b.overtime),
            money(b.bonus || 0),
            money(b.gross ?? b.net),
            money(b.staffEPF || 0),
            money(b.apit || 0),
            money(b.recovery || 0),
            money(b.deduction || 0),
            money(slip?.status === 'Paid' ? slip.net : b.net),
            slip?.status || 'Estimate',
          ])}
          actions={([id]) => {
            const { p, b } = list.find((x) => x.p.id === id)
            return (
              <button
                className="btn"
                onClick={() =>
                  show(
                    p.name,
                    <div className="stack">
                      {b.coveredDays < b.calendarDays && (
                        <small>
                          Employment · {b.coveredDays} of {b.calendarDays} days · {b.proration} proration
                        </small>
                      )}
                      <Lines pay={b} />
                      <h3>Net {money(b.net)}</h3>
                      {b.hr && (
                        <small>
                          EPF base {money(b.epfBase)} · ETF base {money(b.etfBase)} · Unpaid days {b.unpaid}
                        </small>
                      )}
                    </div>,
                  )
                }
              >
                Breakdown
              </button>
            )
          }}
        />
      </section>
      {runs.length > 0 && (
        <>
          <h3>Payroll runs</h3>
          {runs.map((r) => {
            const group = r.slips.map((id) => slips.find((s) => s.id === id)),
              state = group.every((x) => x.status === group[0].status) ? group[0].status : 'Mixed'
            return (
              <div className="panel between wrap" key={r.id}>
                <div>
                  <b>
                    {r.id} · {money(total(group, 'net'))}
                  </b>
                  <p>
                    {group.length} slips · {r.user} · {state} · {r.note}
                  </p>
                </div>
                {state === 'Pending' && manager && user.id !== r.user && (
                  <Act
                    op="Review payroll run"
                    params={{ id: r.id }}
                    fields={[['status', 'Decision', ['Approved', 'Rejected']], note('Review notes')]}
                  />
                )}
                {state === 'Approved' && manager && (
                  <Act
                    primary
                    op="Record salary batch"
                    params={{ id: r.id }}
                    info={
                      <p>
                        Simulate payment of {money(total(group, 'net'))} for {group.length} approved slips. No
                        live funds move.
                      </p>
                    }
                    fields={bankFields}
                  />
                )}
              </div>
            )
          })}
        </>
      )}
      <h3>Individual payslips</h3>
      <Table
        name="Payslips"
        headers="Slip|Employee|Net|Status|Prepared by|Reviewed by|Payment"
        rows={slips.map((x) => [
          x.id,
          x.base.name || employeeName(db, x.employee),
          money(x.net),
          x.status,
          x.user,
          x.reviewedBy,
          x.payout,
        ])}
        actions={([id]) => {
          const r = slips.find((x) => x.id === id)
          return (
            <>
              <button className="btn" onClick={() => show('Payslip', <Slip r={r} />)}>
                View slip
              </button>
              {manager && r.user !== user.id && r.status === 'Pending' && (
                <Act
                  op="Review payslip"
                  params={{ id }}
                  fields={[['status', 'Decision', ['Approved', 'Rejected']]]}
                />
              )}
              {manager && r.status === 'Approved' && (
                <Act
                  op="Pay salary"
                  params={{ slip: id, period: m, employee: r.employee }}
                  fields={bankFields}
                  info={<p>Record {money(r.net)} in the demo cash book.</p>}
                />
              )}
            </>
          )
        }}
      />
    </>
  )
}
export function Contributions({ m }) {
  const { db, user } = useApp(),
    rows = payrollRows(db, m).filter((x) => x.hr)
  const funds = ['EPF', 'ETF', 'APIT', 'Other deductions']
  return (
    <>
      <p>
        Paid HR salaries only. Reconcile these figures with official statements before any payment or filing.
      </p>
      <div className="hr-funds">
        {funds.map((fund) => {
          const unpaid = dueRows(db, m, fund),
            amount = total(unpaid, (p) => dues(p)[fund])
          return (
            <section key={fund} className="panel stack">
              <small>{fund} · Outstanding</small>
              <h3>{money(amount)}</h3>
              <small>Assessed {money(total(rows, (p) => dues(p)[fund]))}</small>
              {user.role === 'Manager' && amount > 0 && (
                <Act
                  op="Record remittance"
                  params={{ period: m, fund, amount, payments: unpaid.map((x) => x.id) }}
                  fields={[text('reference', 'Payment reference'), note()]}
                  info={
                    <b>
                      {fund} · {money(amount)} · Demo settlement
                    </b>
                  }
                />
              )}
            </section>
          )
        })}
      </div>
      <Table
        name={'Contributions-' + m}
        headers="Employee|EPF no.|EPF base|Employee EPF|Employer EPF|ETF base|Employer ETF|APIT|Deductions|Employer cost"
        rows={rows.map((p) => [
          p.name,
          p.epfNo,
          p.epfBase,
          p.staffEPF,
          p.employerEPF,
          p.etfBase,
          p.employerETF,
          p.apit,
          p.deduction,
          p.cost,
        ])}
      />
      <Table
        headers="Reference|Date|Fund|Amount|Paid by|Note"
        rows={records(db, 'remittance')
          .filter((x) => x.period === m)
          .map((r) => [r.reference, r.date, r.fund, money(r.amount), r.user, r.note])}
      />
    </>
  )
}
export function Policy({ m }) {
  const { db, user } = useApp(),
    p = policy(db, m)
  return (
    <section className="panel stack">
      <h2>Payroll settings</h2>
      <p>
        Demo policy effective {p.from || 'until a new policy is set'}. Amounts round to the nearest rupee.
        Allowances and commission enter both contribution bases. Overtime is separate. Check the
        classification of additional earnings when recording them.
      </p>
      <Metrics
        items={[
          ['Employee EPF', p.employeeEPF + '%'],
          ['Employer EPF', p.companyEPF + '%'],
          ['Employer ETF', p.etf + '%'],
          ['No-pay divisor', p.divisor],
        ]}
      />
      <p>
        Partial months · {p.proration || 'Manual'}. Calendar days prorates monthly wages and fixed allowances
        for joining or leaving. Manual mode requires a separate adjustment. Local leave limits and the divisor
        are example policies. Accounts enters checked APIT amounts in Pay items. For regular and lump sum
        payments, refer to the applicable IRD tables.
      </p>
      <div className="row wrap">
        {[
          ['Department of Labour', 'https://labourdept.gov.lk/epf-division-new/'],
          ['ETF Board', 'https://etfb.lk/about-etf-board/'],
          ['IRD tax tables', 'https://www.ird.gov.lk/en/publications/sitepages/apit_tax_tables.aspx'],
        ].map(([name, url]) => (
          <a key={name} className="link" href={url} target="_blank" rel="noreferrer">
            {name} ↗
          </a>
        ))}
      </div>
      {user.role === 'Manager' && (
        <div>
          <Act
            primary
            op="Save payroll policy"
            fields={[
              monthField('from', 'Effective month', m),
              ['proration', 'Joining and exit months', ['Manual', 'Calendar days'], p.proration || 'Manual'],
              ...['employeeEPF', 'companyEPF', 'etf', 'divisor', 'annual', 'casual', 'medical'].map((k, i) =>
                num(
                  k,
                  [
                    'Employee EPF %',
                    'Employer EPF %',
                    'Employer ETF %',
                    'Unpaid day divisor',
                    'Annual leave',
                    'Casual leave',
                    'Medical leave',
                  ][i],
                  p[k],
                  [8, 12, 3, 1, 0, 0, 0][i],
                  [100, 100, 100, 31, 366, 366, 366][i],
                  i < 3 ? 0.01 : 1,
                ),
              ),
              note('Policy reference'),
            ]}
          />
        </div>
      )}
      <Table
        headers="From|Employee EPF|Employer EPF|ETF|Partial months|Annual|Casual|Medical|Reference"
        rows={records(db, 'payPolicy').map((x) => [
          x.from,
          x.employeeEPF,
          x.companyEPF,
          x.etf,
          x.proration || 'Manual',
          x.annual,
          x.casual,
          x.medical,
          x.note,
        ])}
      />
    </section>
  )
}
