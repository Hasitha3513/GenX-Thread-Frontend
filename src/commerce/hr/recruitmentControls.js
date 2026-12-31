import { amount, choice, date, ensure, required } from '../suite/core.js'
import { people } from './pay.js'
import { bases, contractTypes, shifts } from './people.js'
const active=(candidate)=>ensure(candidate.controlled&&!candidate.employee&&candidate.stage!=='Declined','Use an active controlled applicant.')
const independent=(r,u)=>ensure(r.user!==u.id&&r.assessor!==u.id,'Independent review required.')
export const recruitmentControls={
 'Schedule controlled interview':[people,({a,day,find,rows,add})=>{
  const c=find('candidate',a.candidate);active(c)
  ensure(['Shortlisted','Interview'].includes(c.stage),'Shortlist the applicant before interviewing.')
  ensure(!rows('employmentOffer').some(o=>o.candidate===c.id&&['Pending','Approved','Accepted'].includes(o.status)),'Resolve the open offer first.')
  ensure(!rows('controlledInterview').some(r=>r.candidate===c.id&&['Scheduled','Pending','Returned'].includes(r.status)),'Finish current interview first.')
  c.stage='Interview'
  return add('controlledInterview',{candidate:c.id,meeting:date(a.meeting,day),panel:required(a.panel),note:required(a.note),status:'Scheduled',attempts:[]},'CINT')
 }],
 'Record interview evaluation':[people,({a,day,u,find})=>{
  const r=find('controlledInterview'),c=find('candidate',r.candidate);active(c)
  ensure(['Scheduled','Returned'].includes(r.status)&&r.meeting<=day,'Evaluation requires a completed scheduled interview.')
  r.assessor=u.id;r.score=amount(a.score,0,100);r.outcome=choice(a.outcome,['Pass','Repeat','Fail']);r.status='Pending'
  r.attempts.push({score:r.score,outcome:r.outcome,note:required(a.note),user:u.id,day})
  return r
 }],
 'Review interview evaluation':[people,({a,day,u,find})=>{
  const r=find('controlledInterview'),c=find('candidate',r.candidate);active(c)
  ensure(r.status==='Pending','Interview evaluation not pending.');independent(r,u)
  const decision=choice(a.decision,['Approved','Returned']);r.status=decision
  r.attempts.push({reviewer:u.id,decision,note:required(a.note),day})
  r.reviewer=u.id;r.reviewed=day;return r
 }],
 'Propose controlled employment offer':[people,({a,day,find,rows,add})=>{
  const c=find('candidate',a.candidate);active(c)
  ensure(['Interview','Offered'].includes(c.stage),'Complete interview review before offering.')
  const last=rows('controlledInterview').find(r=>r.candidate===c.id)
  ensure(last?.status==='Approved'&&last.outcome==='Pass','Latest interview must be independently passed.')
  ensure(!rows('employmentOffer').some(r=>r.candidate===c.id&&(['Pending','Approved'].includes(r.status)||(r.status==='Accepted'&&r.validThrough>=day))),'Resolve existing offer before proposing another.')
  const job=find('vacancy',c.job)
  const hired=rows('candidate').filter(x=>x.job===job.id&&x.stage==='Hired').length
  const reserved=rows('employmentOffer').filter(o=>['Pending','Approved','Accepted'].includes(o.status)&&o.validThrough>=day&&rows('candidate').some(x=>x.id===o.candidate&&x.job===job.id&&!x.employee&&x.stage!=='Declined')).length
  ensure(hired+reserved<job.spots,'All vacancy positions are hired or reserved by active offers.')
  const joined=date(a.joined,day),validThrough=date(a.validThrough,day,joined)
  const contract=choice(a.contract,contractTypes),until=a.until?date(a.until,joined):''
  if(contract==='Fixed term')ensure(until,'Fixed-term offer requires an end date.')
  c.stage='Interview'
  return add('employmentOffer',{candidate:c.id,interview:last.id,joined,validThrough,department:c.department,title:c.role,site:required(a.site),contract,basis:choice(a.basis,bases),salary:amount(a.salary,1),rate:amount(a.rate,0),allowance:amount(a.allowance,0),standard:amount(a.standard,1,16),roster:choice(a.roster,shifts),until,note:required(a.note),status:'Pending'},'OFFER')
 }],
 'Review controlled employment offer':[people,({a,u,day,find})=>{
  const r=find('employmentOffer'),c=find('candidate',r.candidate);active(c)
  ensure(r.status==='Pending','Offer not pending.');independent(r,u)
  const decision=choice(a.decision,['Approved','Rejected'])
  if(decision==='Approved')ensure(r.validThrough>=day,'Offer expired.')
  return Object.assign(r,{status:decision,reviewer:u.id,reviewed:day,reviewNote:required(a.note)})
 }],
 'Record candidate offer response':[people,({a,u,day,find})=>{
  const r=find('employmentOffer'),c=find('candidate',r.candidate);active(c)
  ensure(r.status==='Approved'&&r.validThrough>=day,'Approved, unexpired offer required.')
  const response=choice(a.response,['Accepted','Declined'])
  r.status=response;r.responseUser=u.id;r.responseDate=day;r.responseEvidence=required(a.note)
  c.stage=response==='Accepted'?'Offered':'Declined'
  return r
 }],
 'Withdraw controlled employment offer':[people,({a,u,day,find})=>{
  const r=find('employmentOffer'),c=find('candidate',r.candidate);active(c)
  ensure(['Pending','Approved','Accepted'].includes(r.status)&&r.user!==u.id,'Independent withdrawal of open offer required.')
  r.status='Withdrawn';r.withdrawnBy=u.id;r.withdrawn=day;r.withdrawalReason=required(a.note)
  c.stage='Interview';return r
 }],
}
