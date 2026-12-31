import React from 'react'
import { Act, Entry, Actions, Table, txt, select, useApp, records, dateKey, when } from '../advanced/Board'
import { moduleEnabled, optionalModules } from '../../domain/rules/entitlements.js'
import { canReadDoc } from '../access'
import { staffStatus } from '../hr/permissions.js'

export function Entitlements() {
  const { db } = useApp()
  const history = records(db, 'moduleEntitlement')
  return (
    <>
      <Actions>
        <Entry op="Set module entitlement" fields={[
          ['module', 'Optional module', Object.entries(optionalModules)],
          ['state', 'New state', ['Enabled', 'Disabled']],
          when('from', 'Effective date', dateKey(), { min: dateKey() }),
          txt('note', 'Reason for change'),
        ]} />
      </Actions>
      <p>Local branch policy only. Standard sales, stock, finance and manual delivery remain available. These settings are separate from the HMTP subscriber invoice.</p>
      <Table headers="Module|Current access"
        rows={Object.entries(optionalModules).map(([id, label]) => [label, moduleEnabled(db, id) ? 'Enabled' : 'Disabled'])} />
      <Table headers="Reference|Module|Effective from|State|Changed by|Reason"
        rows={history.map(r => [r.id, optionalModules[r.module], r.from, r.enabled ? 'Enabled' : 'Disabled', r.user, r.reason])} />
    </>
  )
}
export function AccessReviews() {
  const { db, user } = useApp()
  const manager = user.role === 'Manager'
  const staff = records(db, 'staff').filter(s => staffStatus(db, s) === 'Active')
  const rows = records(db, 'accessReview')
  return (
    <>
      {manager && <Actions><Entry op="Open access review" disabled={!staff.length}
        fields={[select('account', 'Active account', staff, s => s.login + ' · ' + s.role), when('due', 'Review deadline', dateKey(), { min: dateKey() }), txt('note', 'Review reason')]} /></Actions>}
      <p>Each review is tied to one exact local account, role, branch and access version. Changed assignments require a new review. Overdue items remain visible.</p>
      <Table headers="Reference|Account|Role|Version|Deadline|Status|Reviewer|Reason"
        rows={rows.map(r => [r.id, r.login, r.role, r.accessVersion, r.due, r.status === 'Pending' && r.due < dateKey() ? 'Overdue' : r.status, r.reviewer || '—', r.reason || r.note])}
        actions={([id]) => {
          const r = rows.find(x => x.id === id)
          return r.status === 'Pending' && <>
            {r.user !== user.id && r.login !== user.id && <Act op="Decide access review" params={{ id }} fields={[
              ['decision', 'Access decision', ['Retain', 'Revoke']], txt('note', 'Independent review evidence'),
            ]} />}
            {manager && <Act op="Cancel access review" params={{ id }} fields={[txt('note', 'Reason')]} />}
          </>
        }}
      />
    </>
  )
}
export function DocumentControls() {
  const { db, user } = useApp()
  const manager = user.role === 'Manager'
  const controls = records(db, 'documentControl').filter(r => canReadDoc(user, db.docs.find(d => d.id === r.document)))
  const allowed = new Set(controls.map(r => r.id))
  const holds = records(db, 'documentHold').filter(r => allowed.has(r.control))
  const reviews = records(db, 'disposalReview').filter(r => allowed.has(r.control))
  const available = db.docs.filter(d => canReadDoc(user, d) && !controls.some(r => r.document === d.id))
  return (
    <>
      <p>This is a retention and legal-hold evidence register, not a file storage or destruction service. No source invoices or accounting records are deleted.</p>
      <Actions>
        <Entry op="Register document control" disabled={!available.length} fields={[select('document', 'Document', available, d => d.id + ' · ' + d.type), when('retainUntil', 'Retain until', dateKey(), { min: dateKey() }), txt('note', 'Approved retention basis')]} />
        {manager && <Act op="Place document hold" disabled={!controls.length} fields={[select('id', 'Controlled document', controls, r => r.document), txt('case', 'Hold case reference'), txt('note', 'Hold reason')]} />}
        <Act op="Request document disposal review" disabled={!controls.length} fields={[select('id', 'Controlled document', controls, r => r.document), txt('note', 'Disposal eligibility evidence')]} />
      </Actions>
      <Table headers="Control|Document|Type|Retain until|Active holds"
        rows={controls.map(r => [r.id, r.document, r.documentType, r.retainUntil, holds.filter(h => h.control === r.id && !h.releasedOn).length])} />
      <Table headers="Hold|Control|Case|Reason|Placed by|Status"
        rows={holds.map(r => [r.id, r.control, r.case, r.reason, r.user, r.releasedOn ? 'Released ' + r.releasedOn : 'Active'])}
        actions={([id]) => { const r = holds.find(x => x.id === id); return !r.releasedOn && r.user !== user.id && <Act op="Release document hold" params={{ id }} fields={[txt('note', 'Independent release evidence')]} /> }} />
      <Table headers="Review|Document|Requested|Status|Reviewer"
        rows={reviews.map(r => [r.id, r.document, r.date, r.status, r.reviewer || '—'])}
        actions={([id]) => manager && reviews.find(r => r.id === id).status === 'Pending' && reviews.find(r => r.id === id).user !== user.id && <Act op="Decide document disposal review" params={{ id }} fields={[
          ['decision', 'Decision', ['Approve eligibility', 'Reject']], txt('note', 'Reason'),
        ]} />}
      />
    </>
  )
}
