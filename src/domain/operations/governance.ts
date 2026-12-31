import {
  active,
  check,
  choice,
  clean,
  date,
  dated,
  distinct,
  F,
  get,
  group,
  H,
  I,
  key,
  link,
  month,
  number,
  S,
  sum,
  text,
  tickets,
  vnum as n,
  type DB,
  type Flow,
  type Source,
  type User,
} from './model.ts'
const access = group('Access & policy', H),
  data = group('Master data & documents', F),
  tenant = group('Subscriber records', F)
const staff = link('staff', 'Active staff account'),
  document = link('document', 'Source document')
const account = (db: DB, id: string | undefined, u: User) => {
  const member = get(db.ops, id)
  check(member.login !== u.id, 'An account holder cannot administer their own access.')
  return member
}
const nextRevision = (db: DB, id: string, field: string, value: string | undefined) =>
  tickets(db, id).filter(
    (t) => key(t.values[field]) === key(value) && ['Approved', 'Closed'].includes(t.status),
  ).length + 1
export function staffSuspended(db: DB, id: string, day: string) {
  return active(db, 'M02.02').some(
    (x) =>
      x.values.staff === id &&
      x.values.mode === 'Suspend' &&
      clean(x.values.start) <= day &&
      clean(x.values.end) >= day,
  )
}
export function policyLimit(db: DB, day: string, kind: string, previous: number) {
  const policy = active(db, 'M04.01').find(
    (x) => x.values.kind === kind && clean(x.values.start) <= day && day <= clean(x.values.end),
  )
  return policy ? Math.min(previous || Infinity, n(policy.values, 'ceiling')) : previous
}
export function deputy(
  db: DB,
  day: string,
  user: User,
  request: Source & { reason: string; action: { id?: string; amount?: number } },
) {
  const row = active(db, 'M04.03').find(
    (x) =>
      x.result.Login === user.id &&
      x.values.kind === request.reason &&
      clean(x.values.start) <= day &&
      day <= clean(x.values.end),
  )
  if (!row || user.role !== 'Accounts' || request.user === user.id) return false
  const member = db.ops.find((x) => x.id === row.values.staff && x.active)
  if (!member || member.accessVersion !== row.result.Version || member.role !== 'Accounts') return false
  const amount =
    request.reason === 'Expense'
      ? request.action.amount
      : db.docs.find((x) => x.id === request.action.id)?.total
  return Number(amount) > 0 && Number(amount) <= n(row.values, 'ceiling')
}
export const governanceFlows: Flow[] = [
  tenant(
    'M01.01',
    'Onboarding evidence',
    'Track the subscriber handoff only. This public frontend cannot provision a tenant database.',
    [
      text('company', 'Company code'),
      text('owner', 'Owner contact reference'),
      text('handoff', 'Provisioning receipt'),
    ],
    ({ db, v, unique }) => {
      check(key(v.company) === 'HMTP', 'This preview is bound to HMTP.')
      unique('company')
      return { Branch: db.branchId || 'HQ', Company: db.settings.name }
    },
  ),
  tenant(
    'M01.03',
    'Support consent',
    'Control the requested support window and evidence. No provider login or access grant is created.',
    [
      text('ticket', 'Support ticket'),
      choice('scope', 'Requested scope', 'Diagnostics', 'Invoice query', 'Data export'),
      ...dated,
    ],
    ({ v, day, unique }) => {
      unique('ticket')
      check(
        clean(v.end) >= day && Date.parse(clean(v.end)) - Date.parse(clean(v.start)) <= 6 * 86400000,
        'Support consent can cover at most seven days.',
      )
      return { Scope: clean(v.scope), Expiry: clean(v.end) }
    },
  ),
  tenant(
    'M01.04',
    'Exit readiness',
    'Review open commitments and an export receipt before sending an exit request to the private provider.',
    [
      date('end', 'Requested exit'),
      text('export', 'Export evidence'),
      choice('retention', 'Records', 'Legal hold', 'Retain archive'),
    ],
    ({ db, v, day }) => {
      check(clean(v.end) >= day, 'Select a future exit date.')
      return {
        'Open orders': db.docs.filter((x) =>
          ['Ready', 'Ordered', 'Partial', 'Placed', 'Confirmed'].includes(x.status || ''),
        ).length,
        Documents: db.docs.length,
        Retention: clean(v.retention),
      }
    },
  ),
  tenant(
    'M01.05',
    'Configuration release',
    'Apply reviewed changes to the printed business identity. Closing the latest release rolls it back while issued documents keep their snapshots.',
    [text('business', 'Issuer name'), text('address', 'Address'), text('phone', 'Phone')],
    ({ db }) => ({ Name: db.settings.name, Address: db.settings.address, Phone: db.settings.phone }),
    {
      apply: ({ db, v }) =>
        Object.assign(db.settings, { name: v.business, address: v.address, phone: v.phone }),
      finish: ({ db, v }, t) => {
        check(
          db.settings.name === v.business &&
            db.settings.phone === v.phone &&
            db.settings.address === v.address &&
            active(db, 'M01.05')[0]?.id === t.id,
          'Roll back the most recent configuration first.',
        )
        Object.assign(db.settings, { name: t.result.Name, address: t.result.Address, phone: t.result.Phone })
      },
    },
  ),
  access(
    'M02.01',
    'Sign-in identity review',
    'Verify a claimed company suffix and capture test identity evidence. Federation stays outside this browser.',
    [
      staff,
      text('login', 'Username.HMTP'),
      choice('factor', 'Verification evidence', 'Authenticator', 'Security key'),
      text('receipt', 'Test verification record'),
    ],
    ({ db, u, v, unique }) => {
      const member = account(db, v.staff, u)
      unique('receipt')
      check(key(v.login) === key(member.login + '.HMTP'), 'Company or account mismatch.')
      return { Identity: clean(member.login), Version: member.accessVersion || 0 }
    },
  ),
  access(
    'M02.02',
    'Membership suspension',
    'Suspend an HR-linked membership for a dated period. Approval invalidates the prior session version.',
    [staff, choice('mode', 'Action', 'Suspend'), ...dated],
    ({ db, u, v, day, active }) => {
      const member = account(db, v.staff, u)
      distinct(active('M02.02'), v, 'staff', true)
      check(clean(v.end) >= day && member.branch === (db.branchId || 'HQ'), 'Check expiry and branch.')
      return { Role: clean(member.role), Version: member.accessVersion || 0 }
    },
    {
      apply: ({ db, v }) => {
        const s = get(db.ops, v.staff)
        s.accessVersion = (s.accessVersion || 0) + 1
      },
    },
  ),
  access(
    'M02.04',
    'Role conflict check',
    'Review live assignment and incompatible duties before a role change in Settings. This does not grant permissions.',
    [
      staff,
      choice('target', 'Requested role', 'Sales', 'Inventory', 'Accounts', 'HR'),
      choice('duty', 'Existing duty', 'None', 'Supplier creation', 'Payment approval', 'Payroll release'),
    ],
    ({ db, v, u }) => {
      const s = account(db, v.staff, u)
      check(
        !(
          (v.target === 'Accounts' && v.duty === 'Supplier creation') ||
          (v.target === 'Inventory' && v.duty === 'Payment approval') ||
          (v.target === 'HR' && v.duty === 'Payroll release')
        ),
        'Incompatible duties. Remove the conflicting duty first.',
      )
      return { From: clean(s.role), To: clean(v.target), Version: s.accessVersion || 0 }
    },
  ),
  access(
    'M02.05',
    'Revoke staff sessions',
    'Revoke the active local session version across open tabs. The employee may sign in again if still eligible.',
    [staff, text('device', 'Device label'), text('incident', 'Incident reference')],
    ({ db, u, v, unique }) => {
      unique('incident')
      const s = account(db, v.staff, u)
      return { Account: clean(s.login), Version: s.accessVersion || 0 }
    },
    {
      permanent: true,
      apply: ({ db, v }) => {
        const m = get(db.ops, v.staff)
        m.accessVersion = (m.accessVersion || 0) + 1
      },
    },
  ),
  access(
    'M02.06',
    'Service identity register',
    'Track a responsible employee, limited purpose and key rotation date. Record a key label only.',
    [
      link('employee', 'Responsible employee'),
      text('client', 'Service identifier'),
      choice('scope', 'Read scope', 'Inventory', 'Orders', 'Reporting'),
      text('keyRef', 'Key label only'),
      ...dated,
    ],
    ({ active, v, day, db }) => {
      distinct(active('M02.06'), v, 'client', true)
      check(
        clean(v.end) >= day && /^[A-Za-z0-9_-]{1,24}$/.test(clean(v.keyRef)),
        'Check key label or expiry.',
      )
      return { Owner: get(db.ops, v.employee).id, Rotation: clean(v.end) }
    },
    { roles: [...H, ...F] },
  ),
  data(
    'M03.01',
    'Legal entity record',
    'Keep a branch-local registration and base currency consistent with the LKR trading ledger.',
    [
      text('registration', 'Registration ID'),
      choice('currency', 'Base currency', 'LKR'),
      text('legal', 'Legal name'),
    ],
    ({ db, active }) => {
      check(!active('M03.01').length, 'Entity record already established.')
      return { Branch: db.branchId || 'HQ', Currency: 'LKR' }
    },
    { permanent: true },
  ),
  data(
    'M03.09',
    'Versioned product attributes',
    'Capture typed product attributes without replacing older versions.',
    [
      link('product', 'Product'),
      text('attribute', 'Field name'),
      choice('format', 'Data type', 'Text', 'Number', 'Yes or No'),
      text('value', 'Value'),
    ],
    ({ db, v }) => {
      if (v.format === 'Number') check(Number.isFinite(n(v, 'value')), 'Expected a number.')
      if (v.format === 'Yes or No') check(['Yes', 'No'].includes(clean(v.value)), 'Expected Yes or No.')
      const revision =
        tickets(db, 'M03.09').filter(
          (x) =>
            x.values.product === v.product &&
            key(x.values.attribute) === key(v.attribute) &&
            x.status === 'Approved',
        ).length + 1
      return { Revision: revision, Value: clean(v.value) }
    },
    { roles: I, permanent: true },
  ),
  data(
    'M03.10',
    'Document series',
    'Allocate the next reference to a source document. Closing a number voids it permanently and retains its reason.',
    [document, text('series', 'Series prefix')],
    ({ db, v, unique }) => {
      unique('document')
      check(/^[A-Z]{2,8}$/.test(key(v.series) || ''), 'Use 2 to 8 letters.')
      return {
        Number: key(v.series) + '-' + String(nextRevision(db, 'M03.10', 'series', v.series)).padStart(6, '0'),
      }
    },
  ),
  data(
    'M03.11',
    'Duplicate customer resolution',
    'Link duplicate accounts to a surviving record for future counter sales. Original invoices retain their party.',
    [
      link('old', 'Duplicate customer', 'customer'),
      link('keep', 'Surviving customer', 'customer'),
      text('proof', 'Identity evidence reference'),
    ],
    ({ v, active }) => {
      check(
        v.old !== v.keep &&
          !active('M03.11').some(
            (x) => x.values.old === v.old || x.values.keep === v.old || x.values.old === v.keep,
          ),
        'Duplicate or circular alias.',
      )
      return { Survivor: clean(v.keep) }
    },
  ),
  data(
    'M04.01',
    'Approval threshold',
    'Add a stricter branch purchase or expense threshold. Existing lower limits remain in force.',
    [choice('kind', 'Policy', 'Purchase', 'Expense'), number('ceiling', 'Approval above LKR', 1), ...dated],
    ({ v, active }) => {
      distinct(active('M04.01'), v, 'kind', true)
      return { Ceiling: n(v, 'ceiling'), Through: clean(v.end) }
    },
  ),
  data(
    'M04.03',
    'Deputy limits',
    'Delegate eligible approvals to an active Accounts colleague for a bounded period. Cannot authorize own transactions.',
    [staff, choice('kind', 'Route', 'Purchase', 'Expense'), number('ceiling', 'Maximum LKR', 1), ...dated],
    ({ v, active, db, u }) => {
      const member = account(db, v.staff, u)
      check(member.role === 'Accounts' && member.accessVersion, 'Select a versioned Accounts user.')
      distinct(
        active('M04.03').filter((x) => x.values.staff === v.staff),
        v,
        'kind',
        true,
      )
      return { Login: clean(member.login), Version: member.accessVersion }
    },
  ),
  data(
    'M04.05',
    'Approval exception',
    'Escalate a pending approval with a reason and deadline. Original review gates still apply.',
    [link('approval', 'Pending approval'), date('due', 'Escalate by'), text('owner', 'Escalation owner')],
    ({ v, db, day, unique }) => {
      unique('approval')
      check(
        get(db.ops, v.approval).status === 'Pending' && clean(v.due) >= day,
        'Review an open exception and due date.',
      )
      return { Due: clean(v.due), Request: clean(v.approval) }
    },
  ),
  data(
    'M05.01',
    'Document versions',
    'Register reference-only evidence after checking the parent document. Only cleared revisions can be signed.',
    [document, text('file', 'Evidence identifier'), choice('scan', 'Scan result', 'Cleared', 'Quarantined')],
    ({ db, v, unique }) => {
      unique('file')
      const d = get(db.docs, v.document)
      return {
        Version: nextRevision(db, 'M05.01', 'document', d.id),
        Amount: d.total || 0,
        Status: clean(d.status),
      }
    },
    {
      permanent: true,
      apply: ({ v, active, day, u }) => {
        for (const sign of active('M05.03').filter((x) => x.result.Document === v.document)) {
          Object.assign(sign, {
            status: 'Closed',
            closed: day,
            closedBy: u.id,
            closingNote: 'Superseded by a new document revision',
          })
        }
      },
    },
  ),
  data(
    'M05.03',
    'Signature validation',
    'Bind a signer to the latest cleared evidence version. A later document revision invalidates the previous sign-off.',
    [
      link('revision', 'Document version', 'M05.01'),
      text('signer', 'Signer ID'),
      text('receipt', 'Signature evidence'),
    ],
    ({ db, active, v, unique }) => {
      unique('receipt')
      const version = get(active('M05.01'), v.revision),
        doc = get(db.docs, version.values.document)
      check(
        version.values.scan === 'Cleared' &&
          active('M05.01').find((x) => x.values.document === doc.id)?.id === version.id &&
          doc.total === version.result.Amount &&
          doc.status === version.result.Status,
        'Recheck the latest cleared revision.',
      )
      return { Document: doc.id, Revision: Number(version.result.Version) }
    },
  ),
  data(
    'M05.05',
    'Inbound capture',
    'Classify incoming evidence against a source document and identify mismatches.',
    [
      document,
      text('inbound', 'Capture ID'),
      choice('classification', 'Classification', 'Purchase', 'Sale', 'Quote'),
      number('total', 'Captured total'),
    ],
    ({ db, v, unique }) => {
      unique('inbound')
      const doc = get(db.docs, v.document)
      check(
        doc.total === n(v, 'total') && doc.type === v.classification,
        'Type or amount differs from the source.',
      )
      return { Document: doc.id, Total: doc.total }
    },
  ),
  data(
    'M06.03',
    'Message receipt',
    'Apply a verified demo delivery callback to an existing outgoing attempt. Repeated receipts cannot overwrite a success.',
    [
      link('outgoing', 'Outgoing message'),
      text('event', 'Provider event reference'),
      choice('outcome', 'Outcome', 'Delivered', 'Failed'),
    ],
    ({ db, v, unique }) => {
      unique('event')
      const row = get(db.ops, v.outgoing)
      check(row.status !== 'Delivered', 'Delivery already confirmed.')
      const preference = db.ops.find((x) => x.kind === 'preference' && x.party === row.party)
      check(
        preference &&
          'channel' in preference &&
          'channel' in row &&
          'topic' in row &&
          preference.channel === row.channel &&
          Reflect.get(preference, clean(row.topic)) === 'Yes',
        'Consent or channel changed.',
      )
      return { Previous: clean(row.status), Result: clean(v.outcome) }
    },
    {
      roles: S,
      permanent: true,
      apply: ({ db, v, day }) => {
        const row = get(db.ops, v.outgoing)
        check('attempts' in row && Array.isArray(row.attempts), 'Missing dispatch history.')
        row.status = v.outcome
        row.attempts.push({ day, status: v.outcome, event: v.event })
      },
    },
  ),
  tenant(
    'M07.02',
    'Monthly usage samples',
    'Record one dated seat count per event. Compare cumulative samples separately from provider invoices.',
    [month('period', 'Usage period'), text('event', 'Usage event'), date('sample', 'Sample date')],
    ({ db, v, unique, day }) => {
      unique('event')
      check(clean(v.sample).startsWith(clean(v.period)) && clean(v.sample) <= day, 'Invalid sample period.')
      return {
        'Active staff': db.ops.filter((x) => x.kind === 'staff' && x.active && x.role !== 'Employee').length,
        Submission: day.slice(0, 7) === v.period ? 'Current' : 'Late',
      }
    },
  ),
  tenant(
    'M07.04',
    'Collection follow-up',
    'Review the subscriber invoice deadline and grace period. Only the provider controls service status.',
    [
      text('invoice', 'Provider invoice reference'),
      date('due', 'Due date'),
      number('grace', 'Grace days', 0, 90),
      number('balance', 'Outstanding', 1),
    ],
    ({ v, unique }) => {
      unique('invoice')
      return {
        'Grace through': new Date(Date.parse(clean(v.due)) + n(v, 'grace') * 86400000)
          .toISOString()
          .slice(0, 10),
        Exposure: n(v, 'balance'),
      }
    },
  ),
  tenant(
    'M07.05',
    'Billing dispute',
    'Record a company billing dispute for provider review. Trading cash and sales stay separate.',
    [
      link('followup', 'Collection record', 'M07.04'),
      number('disputed', 'Amount disputed', 1),
      text('caseRef', 'Provider case'),
    ],
    ({ v, active, unique }) => {
      unique('caseRef')
      const amount = n(v, 'disputed'),
        other = sum(
          active('M07.05').filter((x) => x.values.followup === v.followup),
          (x) => n(x.values, 'disputed'),
        )
      const balance = Number(get(active('M07.04'), v.followup).result.Exposure) - amount - other
      check(balance >= 0, 'Disputes exceed the outstanding charge.')
      return { Undisputed: balance }
    },
  ),
]
