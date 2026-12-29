import { ensure, required, choice, date, amount, records } from '../suite/core.js'
import { people, workers, debtBalance, periodOf } from './pay.js'
export const stages = ['Applied', 'Shortlisted', 'Interview', 'Offered', 'Declined']
export const files = [
  'Onboarding',
  'Contract',
  'Training',
  'Safety training',
  'Benefit',
  'Asset',
  'Performance',
  'Grievance',
  'Disciplinary',
  'Offboarding',
]
export const portalProfile = (db, user) =>
  records(db, 'staff').find((x) => x.role === 'Employee' && x.active && x.login === user.id)
export const talentActions = {
  'Create vacancy': [
    people,
    ({ a, add }) =>
      add(
        'vacancy',
        {
          role: required(a.role),
          department: required(a.department),
          spots: amount(a.spots, 1, 500),
          close: date(a.close),
        },
        'VAC',
      ),
  ],
  'Add applicant': [
    people,
    ({ a, add, find, rows, day }) => {
      const job = find('vacancy', a.job)
      ensure(
        job.close >= day &&
          rows('candidate').filter((x) => x.job === job.id && x.stage === 'Hired').length < job.spots,
        'Vacancy closed.',
      )
      ensure(
        !rows('candidate').some((c) => c.job === job.id && c.contact === required(a.contact)),
        'Applicant already registered.',
      )
      return add(
        'candidate',
        {
          name: required(a.name),
          contact: required(a.contact),
          job: job.id,
          department: job.department,
          role: job.role,
          stage: 'Applied',
        },
        'CV',
      )
    },
  ],
  'Update application': [
    people,
    ({ a, find, add }) => {
      const c = find('candidate')
      ensure(!c.employee && c.stage !== 'Declined')
      const stage = choice(a.stage, stages.slice(1))
      ensure(
        stage === 'Declined' || stages.indexOf(stage) === stages.indexOf(c.stage) + 1,
        'Complete the next stage first.',
      )
      c.stage = stage
      return add(
        'candidateReview',
        { candidate: c.id, stage, note: required(a.note), meeting: a.meeting ? date(a.meeting) : '' },
        'INT',
      )
    },
  ],
  'Open HR task': [
    people,
    ({ a, find, add }) => {
      const emp = find('employee', a.employee),
        type = choice(a.record, files)
      ensure(!emp.exit || type === 'Offboarding', 'Employee has exited.')
      return add(
        'staffFile',
        {
          employee: emp.id,
          record: type,
          title: required(a.title),
          owner: required(a.owner),
          due: date(a.due),
          score: type === 'Performance' ? amount(a.score, 0, 100) : undefined,
          note: required(a.note),
        },
        'HR',
      )
    },
  ],
  'Close HR task': [
    people,
    ({ a, find, u, day }) => {
      const x = find('staffFile')
      ensure(!x.closed)
      return Object.assign(x, { closed: day, closedBy: u.id, result: required(a.note) })
    },
  ],
  'Enable self service': [
    [],
    ({ a, find, add, rows, db }) => {
      const p = find('employee'),
        login = 'staff-' + required(a.login).toLowerCase()
      ensure(
        !p.exit && /^staff-[a-z0-9-]{2,24}$/.test(login),
        'Use a short username with letters, numbers or hyphens.',
      )
      ensure(
        !rows('staff').some((x) => x.login === login || (x.active && x.employee === p.id)),
        'Username or employee already linked.',
      )
      return add(
        'staff',
        {
          login,
          name: p.name,
          employee: p.id,
          branch: db.branchId || 'HQ',
          active: true,
          role: 'Employee',
          readOnly: false,
        },
        'ESS',
      )
    },
  ],
  'Disable self service': [
    [],
    ({ a, find }) => {
      const s = find('staff')
      ensure(s.role === 'Employee' && s.active)
      return Object.assign(s, { active: false, reason: required(a.note) })
    },
  ],
  'Exit employee': [
    [],
    ({ db, find, a, rows, day }) => {
      const p = find('employee'),
        exit = date(a.exit, p.joined, day)
      ensure(!p.exit && p.code, 'Set up HR terms first.')
      ensure(
        !rows('attendance').some((x) => x.employee === p.id && x.shift > exit) &&
          !rows('payroll').some((x) => x.employee === p.id && x.period > periodOf(exit)),
        'Resolve later attendance or payroll first.',
      )
      ensure(
        !rows('staffFile').some(
          (x) => x.employee === p.id && !x.closed && ['Asset', 'Offboarding'].includes(x.record),
        ),
        'Return assigned assets and complete exit tasks first.',
      )
      ensure(
        !rows('staffLoan').some((x) => x.employee === p.id && debtBalance(db, x) > 0),
        'Recover outstanding advances first.',
      )
      ensure(
        !rows('absence').some((x) => x.employee === p.id && x.status === 'Pending'),
        'Decide pending leave first.',
      )
      ensure(
        !rows('payItem').some((x) => x.employee === p.id && !x.cancelled && x.period > periodOf(exit)),
        'Cancel future pay items before exit.',
      )
      for (const s of rows('staff').filter((x) => x.employee === p.id)) s.active = false
      for (const plan of rows('roster').filter((x) => x.employee === p.id && x.end > exit))
        if (plan.start > exit) plan.cancelled = day
        else {
          plan.originalEnd = plan.end
          plan.end = exit
        }
      return Object.assign(p, { exit, reason: required(a.note) })
    },
  ],
  'Create sample team': [
    [],
    ({ a, day, execute, db, add }) => {
      const period = periodOf(day)
      ensure(!workers(db).length, 'Only available in an empty HR directory.')
      const ids = ['Monthly', 'Daily', 'Hourly'].map((basis, i) => {
        const employee = execute({
          type: 'operation',
          op: 'Save employment',
          name: ['Sam · Demo', 'Nila · Demo', 'Kavi · Demo'][i],
          code: 'DEMO-' + (i + 1),
          department: ['Sales', 'Workshop', 'Warehouse'][i],
          title: ['Coordinator', 'Tyre fitter', 'Store assistant'][i],
          salary: [80000, 3200, 400][i],
          basis,
          site: 'HQ',
          joined: period + '-01',
          from: period,
          contract: i ? 'Casual labour' : 'Permanent',
          rate: 600,
          standard: 8,
          roster: 'Day',
          allowance: i ? 0 : 5000,
          note: 'Demo profile',
        })
        execute({
          type: 'operation',
          op: 'Mark shift',
          employee,
          shift: day,
          start: '08:00',
          end: '18:00',
          pause: 60,
          status: 'Present',
        })
        return employee
      })
      return add('hrSample', { employees: ids }, 'DEMO')
    },
  ],
}
