import React from 'react'
import { Act, Table, useApp, records, select, num, when, dateKey, money } from '../suite/kit'
import { contractTypes,bases,shifts } from './people'
const txt=(key,title)=>[key,title,'text','',{maxLength:150}]
const note=txt('note','Fictional evidence / reason')
export default function RecruitmentControls(){
 const {db,user}=useApp(),candidates=records(db,'candidate').filter(x=>x.controlled&&!x.employee&&x.stage!=='Declined')
 const interviews=records(db,'controlledInterview'),offers=records(db,'employmentOffer')
 const label=c=>c.id+' · '+c.name+' · '+c.role
 return <details className="panel" open>
 <summary>Controlled interviews and dated offers</summary>
 <p>For newly registered controlled applicants: schedule, record evaluation, independently review, approve dated offer, record candidate response, then hire using the exact accepted terms. All documents and responses are fictional/manual evidence.</p>
 <div className="row wrap">
 <Act op="Schedule controlled interview" disabled={!candidates.some(c=>['Shortlisted','Interview'].includes(c.stage))} fields={[select('candidate','Applicant',candidates.filter(c=>['Shortlisted','Interview'].includes(c.stage)),label),when('meeting','Interview date'),txt('panel','Interview panel reference'),note]}/>
 <Act op="Propose controlled employment offer" disabled={!candidates.some(c=>['Interview','Offered'].includes(c.stage))} wide fields={[select('candidate','Applicant',candidates.filter(c=>['Interview','Offered'].includes(c.stage)),label),when('joined','Start date',dateKey(14)),when('validThrough','Offer valid through',dateKey(7)),txt('site','Site'),['contract','Contract',contractTypes],['basis','Pay basis',bases],num('salary','Agreed wage LKR',100000,1),num('rate','OT per hour',0),num('allowance','Fixed allowance',0),num('standard','Regular hours',8,1,16),['roster','Usual shift',shifts],['until','Contract end (optional)','date','',{optional:true}],note]}/>
 </div>
 <Table headers="Interview|Applicant|Meeting|Panel|Score|Outcome|Status" rows={interviews.map(x=>[x.id,x.candidate,x.meeting,x.panel,x.score??'—',x.outcome||'—',x.status])} actions={([id])=>{const r=interviews.find(x=>x.id===id);return <>{['Scheduled','Returned'].includes(r.status)&&<Act op="Record interview evaluation" params={{id}} fields={[num('score','Score / 100',0,0,100),['outcome','Recommendation',['Pass','Repeat','Fail']],note]}/>}
 {r.status==='Pending'&&r.user!==user.id&&r.assessor!==user.id&&<Act op="Review interview evaluation" params={{id}} fields={[[ 'decision','Independent decision',['Approved','Returned']],note]}/>}</>}}/>
 <Table headers="Offer|Candidate|Start|Expiry|Contract|Wage|Status" rows={offers.map(x=>[x.id,x.candidate,x.joined,x.validThrough,x.contract,money(x.salary),x.status])} actions={([id])=>{const r=offers.find(x=>x.id===id);return <>
 {r.status==='Pending'&&r.user!==user.id&&<Act op="Review controlled employment offer" params={{id}} fields={[[ 'decision','Independent decision',['Approved','Rejected']],note]}/>}
 {r.status==='Approved'&&<Act op="Record candidate offer response" params={{id}} fields={[[ 'response','Recorded response',['Accepted','Declined']],note]}/>}
 {['Pending','Approved','Accepted'].includes(r.status)&&r.user!==user.id&&<Act op="Withdraw controlled employment offer" params={{id}} fields={[note]}/>}
 </>}}/>
 </details>
}
