import { ensure, records } from '../suite/core.js'
import { periodOf, workers } from './pay.js'
import { addDays } from '../orders.js'

// Synthetic branch data only. Never issue payments, create logins or submit approvals during setup.
const team = [
  ['Amaya · Demo', 'People', 'HR officer', 'Monthly', 96000, 'Head office', 'Day'],
  ['Imran · Demo', 'Finance', 'Accountant', 'Monthly', 116000, 'Head office', 'Day'],
  ['Ruwan · Demo', 'Logistics', 'Dispatch coordinator', 'Monthly', 71000, 'Depot', 'Early'],
  ['Maya · Demo', 'Sales', 'Counter assistant', 'Daily', 3000, 'Showroom', 'Day'],
  ['Suri · Demo', 'Workshop', 'Technician', 'Hourly', 510, 'Service bay', 'Late'],
  ['Sam · Demo', 'Sales', 'Coordinator', 'Monthly', 80000, 'Showroom', 'Day'],
  ['Nila · Demo', 'Workshop', 'Tyre fitter', 'Daily', 3200, 'Service bay', 'Day'],
  ['Kavi · Demo', 'Warehouse', 'Store assistant', 'Hourly', 400, 'Depot', 'Day'],
]
export const sampleAdded = (db) => records(db, 'hrSample').some((x) => x.version === 2)
export function addSampleTeam({ day, db, add, execute }) {
  ensure(!sampleAdded(db), 'Sample team already added.')
  const run = (op, data) => execute({ type: 'operation', op, ...data })
  const period = periodOf(day),
    previous = records(db, 'hrSample').flatMap((x) => x.employees || [])
  const codes = new Set(workers(db).map((x) => x.code))
  const employees = []
  for (const [i, [name, department, title, basis, salary, site, roster]] of team.entries()) {
    if (previous.some((id) => workers(db).some((p) => p.id === id && p.name === name))) continue
    let code = 'SAMPLE-' + String(i + 1).padStart(2, '0')
    while (codes.has(code)) code += 'X'
    const employee = run('Save employment', {
      name,
      code,
      department,
      title,
      basis,
      salary,
      site,
      roster,
      joined: period + '-01',
      from: period,
      contract: basis === 'Monthly' ? 'Permanent' : 'Casual labour',
      rate: 600,
      standard: 8,
      allowance: basis === 'Monthly' ? 5000 : 0,
      note: 'Fictional profile for training',
    })
    const [clockIn, clockOut] =
      roster === 'Early' ? ['06:00', '15:00'] : roster === 'Late' ? ['13:00', '22:00'] : ['08:00', '17:00']
    run('Plan shifts', { employee, start: day, end: addDays(day, 4), roster, clockIn, clockOut, site })
    run('Mark shift', {
      employee,
      shift: day,
      status: 'Present',
      roster,
      site,
      start: i === 3 ? '08:15' : clockIn,
      end: i >= 5 ? '18:00' : clockOut,
      pause: 60,
    })
    if (i === 2 || i === 5)
      run('Add pay item', {
        employee,
        period,
        component: i === 2 ? 'Bonus' : 'Incentive',
        amount: i === 2 ? 4500 : 3000,
        note: 'Sample monthly award',
      })
    if (i < 3)
      run('Open HR task', {
        employee,
        record: ['Training', 'Onboarding', 'Safety training'][i],
        title: ['Interview skills', 'Finance induction', 'Loading bay briefing'][i],
        owner: 'HR',
        due: addDays(day, i * 3),
        note: 'Demo record',
      })
    employees.push(employee)
  }
  return add('hrSample', { employees, version: 2 }, 'DEMO')
}
export function needsInitialTeam(db, day) {
  return (
    !db.branchId &&
    !workers(db).length &&
    !records(db, 'hrSample').length &&
    (!db.closedThrough || periodOf(day) > periodOf(db.closedThrough))
  )
}
