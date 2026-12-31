import React from 'react'
import { Actions, Entry, Act, Table, select, num, txt, when, useApp, records, dateKey, Button } from '../advanced/Board'
import { privacySummary } from './compliance.js'
const due = when('due','Response or remediation deadline',dateKey(14))
const owner = ['owner','Responsible department',['Operations','Finance','Sales','Warehouse','HR']]
const scoreFields = [num('likelihood','Likelihood (1–5)',1,1,5),num('impact','Impact (1–5)',1,1,5)]
function reviewFields(values){return [['decision','Decision',values],txt('note','Independent review evidence')]}
const overdue = (r, closed) => !closed.includes(r.status) && r.due < dateKey() ? r.status+' · Overdue' : r.status

export function Privacy() {
  const {db,user,show} = useApp()
  const rows=records(db,'privacyCase')
  return <>
    <Actions><Entry op="Open privacy request" fields={[select('subject','Sample customer',db.customers),['request','Request',['Access summary','Erasure assessment']],due,txt('verification','Manual identity-check reference (no personal ID)')]} /></Actions>
    <p>Local manual evidence only. The approved summary contains the selected customer's document references, not third-party data or internal notes. No personal data is erased or externally transmitted. Record only synthetic or non-sensitive evidence here.</p>
    <Table headers="Case|Request|Subject reference|Verification evidence|Revision|Due|Status|Handler|Reviewer" rows={rows.map(r=>[r.id,r.request,r.subject,r.verification,r.version,r.due,overdue(r,['Rejected','Delivered','Eligibility reviewed','Superseded']),r.user,r.reviewer||'—'])} actions={([id])=>{
      const r=rows.find(x=>x.id===id)
      return <>
        {r.status==='Submitted' && r.user!==user.id && <Act op="Review privacy request" params={{id}} fields={reviewFields(['Approve','Reject'])}/>}
        {r.status==='Approved' && r.request==='Access summary' && (r.user===user.id||user.role==='Manager') && <Button onClick={()=>show('Approved redacted summary', JSON.stringify(privacySummary(db,r))===JSON.stringify(r.approvedSummary) ? <pre>{JSON.stringify(r.approvedSummary,null,2)}</pre> : <p>Source records changed. Submit a fresh review before disclosure.</p>,true)}>View approved summary</Button>}
        {r.status==='Approved' && r.user===user.id && <><Act op="Record privacy response delivery" params={{id}} fields={[txt('note','Manual secure-delivery evidence')]}/><Act op="Return privacy request for re-review" params={{id}} fields={[txt('note','Reason for fresh review')]}/></>}
      </>
    }}/>
  </>
}

export function Risks() {
  const {db,user}=useApp()
  const rows=records(db,'complianceRisk')
  return <>
    <Actions><Entry op="Submit risk and mitigation" fields={[txt('title','Risk'),...scoreFields,owner,due,txt('note','Response and mitigation plan')]} /></Actions>
    <Table headers="Risk|Title|Exposure (L × I)|Owner|Mitigation|Deadline|Residual|Evidence|State" rows={rows.map(r=>[r.id,r.title,r.score,r.owner,r.mitigation,r.due,r.residual??'—',r.evidence||'—',overdue(r,['Rejected','Mitigation reviewed'])])} actions={([id])=>{
      const r=rows.find(x=>x.id===id)
      return <>
        {r.status==='Pending' && r.user!==user.id && <Act op="Review risk assessment" params={{id}} fields={reviewFields(['Accepted','Rejected'])}/>}
        {r.status==='Accepted' && r.user===user.id && <Act op="Submit mitigation evidence" params={{id}} fields={[...scoreFields,txt('note','Control test and residual risk evidence')]}/>}
        {r.status==='Mitigation submitted' && r.user!==user.id && <Act op="Review mitigation evidence" params={{id}} fields={reviewFields(['Accept residual risk','Return'])}/>}
      </>
    }}/>
  </>
}

export function Findings() {
  const {db,user}=useApp()
  const rows=records(db,'auditFinding')
  return <>
    <Actions><Entry op="Open audit finding" fields={[txt('scope','Source audit / process'),['severity','Severity',['Critical','Major','Minor']],owner,due,txt('note','Finding and expected correction')]} /></Actions>
    <Table headers="Finding|Source|Severity|Owner|Issue|Deadline|Correction evidence|Status|Retests" rows={rows.map(r=>[r.id,r.scope,r.severity,r.owner,r.finding,r.due,r.evidence||'—',overdue(r,['Closed']),r.retests?.length||0])} actions={([id])=>{
      const r=rows.find(x=>x.id===id)
      return <>
        {['Open','Returned'].includes(r.status) && r.user===user.id && <Act op="Submit finding correction" params={{id}} fields={[txt('note','Correction and evidence')]}/>}
        {r.status==='Correction submitted' && r.user!==user.id && <Act op="Retest audit finding" params={{id}} fields={reviewFields(['Passed','Failed'])}/>}
      </>
    }}/>
  </>
}
