import React from 'react'
import { Act, records, useApp, Table, select, dateKey } from '../suite/kit'
import { employeeName, periodOf } from './pay'
const note=['note','Fictional evidence / reason','text','',{maxLength:150}]
export function ClockImports({m}) {
  const {db,user,show}=useApp(), rows=records(db,'clockImport').filter(x=>x.lines.some(l=>periodOf(l.shift)===m))
  return <details className="panel">
    <summary>Clock import · {rows.length}</summary>
    <p>Paste a fictional clock export. Every line is validated before submission. Independent approval records the complete batch; duplicate dates, event IDs and frozen payroll periods are rejected.</p>
    <Act op="Submit clock import" primary wide fields={[[ 'reference','Unique import reference','text'],['csv','CSV: event,employee,date,in,out,break,shift,site','textarea'],note]} info={<p>Employee IDs: {records(db,'employee').map(e=>e.id+' · '+e.name).join(', ')||'No employees registered'}</p>}/>
    <Table headers="Import|Reference|Rows|Status|Reviewer" rows={rows.map(r=>[r.id,r.reference,r.lines.length,r.status,r.reviewer||'—'])} actions={([id])=>{const r=rows.find(x=>x.id===id);return <><button className="btn" onClick={()=>show('Clock import '+r.reference,<Table headers="Event|Employee|Date|In|Out|Break|Shift|Site" rows={r.lines.map(l=>[l.event,employeeName(db,l.employee),l.shift,l.start,l.end,l.pause,l.roster,l.site])}/>,true)}>Preview</button>{r.status==='Pending'&&r.user!==user.id&&<Act op="Review clock import" params={{id}} fields={[[ 'decision','Decision',['Import','Reject']],note]}/>}</>}}/>
  </details>
}
export function ShiftSwaps({m,self}) {
  const {db,user}=useApp()
  const roster=records(db,'roster').filter(x=>!x.cancelled&&x.start===x.end&&x.start>dateKey())
  const rows=records(db,'shiftSwap').filter(x=>(!self||x.employees.includes(self))&&periodOf(x.shift)===m)
  const label=r=>employeeName(db,r.employee)+' · '+r.start+' · '+r.clockIn+'–'+r.clockOut+' · '+r.site
  return <details className="panel" open={!!self&&rows.some(r=>r.status==='Pending')}>
    <summary>Shift swaps · {rows.length}</summary>
    <p>For future single-day rosters on the same date. Both employees must consent in their own accounts; independent review changes the assignments only if rosters and payroll state are still valid.</p>
    {!self&&<Act op="Request shift swap" disabled={roster.length<2} fields={[select('original','First roster',roster,label),select('replacement','Second roster',roster,label),note]}/>}
    <Table headers="Swap|Date|Employees|Consent|Status" rows={rows.map(x=>[x.id,x.shift,x.employees.map(id=>employeeName(db,id)).join(' / '),x.consents.map(c=>employeeName(db,c.employee)+': '+c.decision).join(' · ')||'Awaiting consent',x.status])} actions={([id])=>{const x=rows.find(r=>r.id===id);if(x.status!=='Pending')return null;return self?(!x.consents.some(c=>c.employee===self)&&<Act op="Consent to shift swap" params={{id}} fields={[[ 'decision','Your decision',['Consent','Decline']],note]}/>):x.user!==user.id&&<Act op="Review shift swap" params={{id}} fields={[[ 'decision','Decision',['Approve','Reject']],note]}/>}}/>
  </details>
}
