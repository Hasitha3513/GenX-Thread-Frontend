import RecruitmentControls from './RecruitmentControls'
import { acceptedOffer } from './offerRules.js'
import React from 'react'
import { Act, Table, select, when, note, num, dateKey, records, useApp } from '../suite/kit'
import { workers, employeeName } from './pay'
import { files, stages } from './lifecycle'
import { StaffForm, text, personField } from './team'
export function Recruitment({ m }) {
  const { db, show } = useApp()
  const jobs = records(db, 'vacancy'),
    people = records(db, 'candidate')
  return (
    <>
      <div className="row wrap">
        <Act
          primary
          op="Create vacancy"
          fields={[
            text('role', 'Job title'),
            text('department', 'Department'),
            num('spots', 'Positions', 1, 1),
            when('close', 'Applications close', dateKey(21)),
          ]}
        />
        <Act
          op="Add applicant"
          disabled={!jobs.length}
          fields={[
            select('job', 'Vacancy', jobs, (x) => x.id + ' · ' + x.role),
            text('name', 'Candidate'),
            text('contact', 'Contact reference'),
            ['workflow','Hiring workflow',['Controlled','Legacy']],
          ]}
        />
      </div>
      <Table
        headers="Role|Department|Closing date|Positions|Hired|Applicants"
        rows={jobs.map((j) => [
          j.role,
          j.department,
          j.close,
          j.spots,
          people.filter((x) => x.job === j.id && x.employee).length,
          people.filter((x) => x.job === j.id).length,
        ])}
      />
      <Table
        headers="Applicant|Name|Role|Stage|Interview date|Latest note"
        rows={people.map((c) => {
          const note = records(db, 'candidateReview').find((x) => x.candidate === c.id)
          return [c.id, c.name, c.role, c.stage, note?.meeting, note?.note]
        })}
        actions={([id, , , stage]) => {
          const c = people.find((x) => x.id === id)
          if (['Declined', 'Hired'].includes(stage)) return null
          return (
            <>
              {stage === 'Offered' && (!c.controlled||acceptedOffer(db,c,dateKey())) && (
                <button
                  className="btn"
                  onClick={() => show('New hire', <StaffForm candidate={c} m={m} />, true)}
                >
                  Hire
                </button>
              )}
              <Act
                op="Update application"
                params={{ id }}
                fields={[
                  ['stage', 'Stage', c.controlled?(stage==='Applied'?['Shortlisted','Declined']:['Declined']):Array.from(new Set([stages[stages.indexOf(stage) + 1], 'Declined']))],
                  ['meeting', 'Interview date', 'date', '', { optional: true }],
                  note('Decision details'),
                ]}
              />
            </>
          )
        }}
      />
      <RecruitmentControls />
    </>
  )
}
export function Records() {
  const { db, user } = useApp(),
    list = records(db, 'staffFile'),
    people = workers(db),
    admin = user.role === 'Manager'
  return (
    <>
      <div className="between wrap">
        <Act
          op="Open HR task"
          disabled={!people.length}
          primary
          fields={[
            personField(people),
            ['record', 'Type', files],
            text('title', 'Task / document / asset reference'),
            text('owner', 'Assigned to'),
            when('due', 'Due or renewal date'),
            ['score', 'Performance score · 0–100', 'number', '', { optional: true, min: 0, max: 100 }],
            note(),
          ]}
        />
        <small>Training, contracts, appraisals, benefits, assets and employee relations</small>
      </div>
      <Table
        headers="Ref|Employee|Type|Subject|Assigned|Due|Score|Status|Details"
        rows={list.map((x) => [
          x.id,
          employeeName(db, x.employee),
          x.record,
          x.title,
          x.owner,
          x.due,
          x.score ?? '—',
          x.closed ? 'Closed' : x.due < dateKey() ? 'Overdue' : 'Open',
          x.result || x.note,
        ])}
        actions={([id, , , , , , , state]) =>
          state !== 'Closed' && (
            <Act op="Close HR task" params={{ id }} fields={[note('Outcome or return reference')]} />
          )
        }
      />
      {admin && (
        <section className="panel stack">
          <div className="between wrap">
            <h3>Employee portal & exit controls</h3>
            <a className="btn" href="#settings/access">
              Manage ERP access
            </a>
          </div>
          <small>
            Append .HMTP to the assigned username and use Demo123 in a separate browser tab. Only sample identities and
            payroll data belong here.
          </small>
          <Table
            headers="ID|Employee|Portal username|End date"
            rows={people.map((p) => [
              p.id,
              p.name,
              records(db, 'staff').find((s) => s.employee === p.id && s.active && s.role === 'Employee')
                ?.login,
              p.exit,
            ])}
            actions={([id, , login, exit]) => {
              const s = records(db, 'staff').find(
                (x) => x.active && x.employee === id && x.role === 'Employee',
              )
              return (
                !exit && (
                  <>
                    {s ? (
                      <Act op="Disable self service" params={{ id: s.id }} fields={[note()]} />
                    ) : (
                      <Act
                        op="Enable self service"
                        params={{ id }}
                        fields={[text('login', 'Username suffix · staff- is added')]}
                      />
                    )}
                    <Act
                      op="Record employment end"
                      params={{ id }}
                      fields={[when('exit', 'Last working day'), note('Reason for immediate access revocation')]}
                      info={<p>Revoke ERP and employee portal access now. Unresolved custody, loans and final settlement remain open for authorized recovery.</p>}
                    />
                    <Act
                      op="Exit employee"
                      params={{ id }}
                      fields={[
                        when('exit', 'Last working day'),
                        note('Reason and final settlement reference'),
                      ]}
                    />
                  </>
                )
              )
            }}
          />
        </section>
      )}
    </>
  )
}
