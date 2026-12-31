// Legacy operation adapter. Business record mutations run inside domain.transact.
import { optionalModules, effectiveEntitlement } from '../../domain/rules/entitlements.js'
import { choice, date, ensure, required, finance, records } from '../suite/core.js'
import { canReadDoc } from '../access.js'
import { staffStatus } from '../hr/permissions.js'
export const governanceActions = {
  'Set module entitlement': [
    [],
    ({ db, a, add, day }) => {
      const module = choice(a.module, Object.keys(optionalModules))
      const from = date(a.from, day)
      const prior = effectiveEntitlement(db, module, from)
      const enabled = choice(a.state, ['Enabled', 'Disabled']) === 'Enabled'
      ensure(enabled !== (prior?.enabled !== false), 'Choose a change from the scheduled module state.')
      return add('moduleEntitlement', { module, from, enabled, reason: required(a.note), previous: prior?.id || 'Default enabled' }, 'ENT')
    },
  ],
  'Open access review': [
    [],
    ({ db, a, add, rows, find, day }) => {
      const staff = find('staff', a.account)
      ensure(staff.active && staffStatus(db, staff, day) === 'Active', 'Choose an active scoped HR account.')
      ensure(!rows('accessReview').some((r) => r.account === staff.id && r.status === 'Pending'), 'This assignment already has a pending review.')
      return add('accessReview', {
        account: staff.id, login: staff.login, branch: staff.branch, role: staff.role, accessVersion: staff.accessVersion || 0,
        policy: structuredClone(staff.policy || {}), readOnly: !!staff.readOnly,
        due: date(a.due, day), note: required(a.note), status: 'Pending',
      }, 'ACR')
    },
  ],
  'Decide access review': [
    finance,
    ({ find, a, add, day, u, db }) => {
      const review = find('accessReview')
      const staff = find('staff', review.account)
      ensure(review.status === 'Pending', 'Access review already decided.')
      ensure(review.user !== u.id && review.login !== u.id, 'Independent reviewer required.')
      ensure(review.branch === (db.branchId || 'HQ') && staff.branch === review.branch &&
        (staff.accessVersion || 0) === review.accessVersion && staff.active && staff.role === review.role &&
        !!staff.readOnly === review.readOnly && JSON.stringify(staff.policy || {}) === JSON.stringify(review.policy), 'Access assignment changed; cancel the old review and open a new one.')
      const decision = choice(a.decision, ['Retain', 'Revoke'])
      const reason = required(a.note)
      if (decision === 'Revoke') {
        staff.active = false
        staff.accessVersion = (staff.accessVersion || 0) + 1
        add('staffPermission', { account: staff.id, employee: staff.employee, login: staff.login, role: staff.role,
          active: false, readOnly: staff.readOnly, policy: staff.policy, previous: { active: true },
          note: 'Recertification ' + review.id + ' · ' + reason, version: staff.accessVersion }, 'ACL')
      }
      return Object.assign(review, { status: decision === 'Retain' ? 'Retained' : 'Revoked', reviewedOn: day, reviewer: u.id, reason })
    },
  ],
  'Cancel access review': [
    [],
    ({ find, a, day, u }) => {
      const review = find('accessReview')
      ensure(review.status === 'Pending', 'Access review already decided.')
      return Object.assign(review, { status: 'Cancelled', reviewedOn: day, reviewer: u.id, reason: required(a.note) })
    },
  ],
  'Register document control': [
    ['Accounts'],
    ({ db, a, add, rows, day, u }) => {
      const doc = db.docs.find((d) => d.id === a.document)
      ensure(canReadDoc(u, doc) && !rows('documentControl').some((x) => x.document === doc.id), 'Choose an existing document not already registered.')
      const retainUntil = date(a.retainUntil, day)
      return add('documentControl', { document: doc.id, documentType: doc.type, retainUntil,
        note: required(a.note), status: 'Retained' }, 'DCR')
    },
  ],
  'Place document hold': [
    [],
    ({ a, add, find, rows, db, u }) => {
      const doc = find('documentControl')
      ensure(canReadDoc(u, db.docs.find((d) => d.id === doc.document)), 'Document unavailable.')
      const caseRef = required(a.case)
      ensure(!rows('documentHold').some((r) => r.control === doc.id && r.case === caseRef && !r.releasedOn), 'Hold already active for this case.')
      return add('documentHold', { control: doc.id, case: caseRef, reason: required(a.note) }, 'HOLD')
    },
  ],
  'Release document hold': [
    ['Accounts'],
    ({ a, find, day, u, db }) => {
      const hold = find('documentHold')
      const doc = find('documentControl', hold.control)
      ensure(canReadDoc(u, db.docs.find((d) => d.id === doc.document)), 'Document unavailable.')
      ensure(!hold.releasedOn && hold.user !== u.id, 'Release requires a different reviewer and an active hold.')
      return Object.assign(hold, { releasedOn: day, releasedBy: u.id, releaseReason: required(a.note) })
    },
  ],
  'Request document disposal review': [
    ['Accounts'],
    ({ a, find, rows, add, day, db, u }) => {
      const doc = find('documentControl')
      ensure(canReadDoc(u, db.docs.find((d) => d.id === doc.document)), 'Document unavailable.')
      ensure(day >= doc.retainUntil, 'Retention period has not elapsed.')
      ensure(!rows('documentHold').some((r) => r.control === doc.id && !r.releasedOn), 'Active legal hold blocks disposal.')
      ensure(!rows('disposalReview').some((r) => r.control === doc.id && r.status === 'Pending'), 'Disposal review already pending.')
      return add('disposalReview', { control: doc.id, document: doc.document, note: required(a.note), status: 'Pending' }, 'DSP')
    },
  ],
  'Decide document disposal review': [
    [],
    ({ a, find, db, day, u }) => {
      const review = find('disposalReview')
      const doc = find('documentControl', review.control)
      ensure(review.status === 'Pending' && review.user !== u.id, 'Independent pending disposal review required.')
      const decision = choice(a.decision, ['Approve eligibility', 'Reject'])
      if (decision === 'Approve eligibility') {
        ensure(day >= doc.retainUntil && !records(db, 'documentHold').some((r) => r.control === doc.id && !r.releasedOn), 'Retention or legal hold blocks disposal.')
      }
      // Approval is eligibility evidence, never destruction of a financial source record.
      return Object.assign(review, { status: decision === 'Approve eligibility' ? 'Eligibility approved · no deletion' : 'Rejected', reviewedOn: day, reviewer: u.id, reason: required(a.note) })
    },
  ],
}
