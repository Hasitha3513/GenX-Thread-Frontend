import React from 'react'
import { Act, Table, select, when, dateKey, useApp, records } from '../suite/kit'
const text=(key,title)=>[key,title,'text','',{maxLength:150}]
const note=text('note','Fictional evidence / reason')
export function Obligations(){
 const {db,user,show}=useApp(),rows=records(db,'policyObligation')
 return <>
 <p>Track accountable owners, due dates and independently reviewed work evidence. A closed item is a local evidence decision—not official legal or statutory compliance.</p>
 <Act op="Propose policy obligation" primary fields={[text('reference','Obligation reference'),text('title','Policy / obligation'),text('owner','Responsible role'),['category','Category',['Finance','Safety','Quality','HR','Data governance','Other']],when('due','Due date'),['frequency','Frequency',['Once','Monthly','Quarterly','Annual']],note]}/>
 <Table headers="Reference|Obligation|Owner|Frequency|Due|Status|Deadline" rows={rows.map(x=>[x.id,x.title,x.owner,x.frequency,x.due,x.status,!['Closed','Rejected'].includes(x.status)&&x.due<dateKey()?'Overdue':'—'])} actions={([id])=>{const r=rows.find(x=>x.id===id);return <>
 <button className="btn" onClick={()=>show('Obligation evidence',<Table headers="Deadline|Fulfilled|Evidence|Decision|Reason" rows={r.evidence.map(e=>[e.due,e.fulfilled,e.reference,e.decision||'Pending',e.reason||e.note])}/>)}>Evidence</button>
 {user.role==='Manager'&&r.user!==user.id&&r.status==='Pending'&&<Act op="Review policy obligation" params={{id}} fields={[[ 'decision','Decision',['Active','Rejected']],note]}/>}
 {r.status==='Active'&&<Act op="Submit obligation evidence" params={{id}} fields={[when('fulfilled','Fulfilled on'),text('reference','Evidence reference'),note]}/>}
 {user.role==='Manager'&&r.status==='Evidence pending'&&r.evidence.at(-1).user!==user.id&&<Act op="Review obligation evidence" params={{id}} fields={[[ 'decision','Decision',['Accepted','Returned']],['nextDue','Next due (required if recurring and accepted)','date','',{optional:true}],note]}/>}
 </>}}/>
 </>
}
export function Incidents(){
 const {db,user,show}=useApp(),rows=records(db,'safetyIncident')
 return <>
 <p>Use fictional, non-identifying incident descriptions. This local review is not emergency reporting, professional safety clearance or an official investigation.</p>
 <Act op="Report safety incident" primary wide fields={[when('occurred','Incident date'),text('site','Site'),['category','Category',['Near miss','Equipment','Storage','Workplace','Other']],['severity','Severity',['Low','Medium','High']],text('summary','Non-identifying summary'),text('containment','Recorded containment'),text('owner','Responsible role'),when('due','Corrective action deadline')]}/>
 <Table headers="Incident|Date|Site|Category|Severity|Owner|Due|Status" rows={rows.map(r=>[r.id,r.occurred,r.site,r.category,r.severity,r.owner,r.due,r.status])} actions={([id])=>{const r=rows.find(x=>x.id===id);return <>
 <button className="btn" onClick={()=>show(r.id,<><p>{r.summary}</p><p>{r.containment}</p><Table headers="Cause|Correction|Verification|Review" rows={r.reviews.map(e=>[e.cause,e.action,e.verification,e.decision||'Pending'])}/></>)}>Evidence</button>
 {['Open','Returned'].includes(r.status)&&<Act op="Submit incident correction" params={{id}} fields={[text('cause','Documented root cause'),text('action','Correction'),text('verification','Verification evidence')]}/>}
 {user.role==='Manager'&&r.status==='Review pending'&&r.user!==user.id&&r.reviews.at(-1).user!==user.id&&<Act op="Review incident correction" params={{id}} fields={[[ 'decision','Independent decision',['Closed','Returned']],note]}/>}</>}}/>
 </>
}
export function TradeDiscrepancies(){
 const {db,user,show}=useApp(),rows=records(db,'tradeDiscrepancy')
 const purchases=db.docs.filter(x=>x.type==='Purchase'&&['Draft','Ordered','Partial'].includes(x.status))
 return <>
 <p>Record a purchase document discrepancy; a receipt hold blocks local goods receiving until an independent reviewer clears corrected evidence. No official customs clearance or claim of external document verification.</p>
 {user.role!=='Accounts'&&<Act op="Record trade document discrepancy" disabled={!purchases.length} fields={[select('purchase','Open purchase',purchases,x=>x.id+' · '+x.name),text('reference','Discrepancy reference'),['document','Document',['Invoice','Packing list','Bill of lading','Certificate','Customs entry','Other']],text('issue','Discrepancy'),['hold','Control',['Hold receipt','Evidence only']]]}/>}
 <Table headers="Discrepancy|PO|Reference|Document|Issue|Hold|Status" rows={rows.map(r=>[r.id,r.purchase,r.reference,r.document,r.issue,r.hold?'Receipt':'Evidence',r.status])} actions={([id])=>{const r=rows.find(x=>x.id===id);return <><button className="btn" onClick={()=>show(id,<Table headers="Correction ref|Evidence|Decision" rows={r.corrections.map(x=>[x.reference,x.note,x.decision||'Pending'])}/>)}>Evidence</button>{user.role!=='Accounts'&&['Open','Returned'].includes(r.status)&&<Act op="Submit trade document correction" params={{id}} fields={[text('reference','Corrected document reference'),note]}/>}
 {user.role!=='Inventory'&&r.status==='Review pending'&&r.user!==user.id&&r.corrections.at(-1).user!==user.id&&<Act op="Review trade document correction" params={{id}} fields={[[ 'decision','Decision',['Cleared','Returned']],note]}/>}</>}}/>
 </>
}
