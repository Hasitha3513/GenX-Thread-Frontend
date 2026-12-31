import { choice, date, ensure, required, records, get, amount, finance } from '../suite/core.js'

const reviewers = finance
const independent = (r,u,state) => ensure(r.status === state && r.user !== u.id && r.submittedBy !== u.id, 'Independent review of the current submitted record required.')
const subjects = (db, id) => db.docs.filter(d => d.type !== 'Purchase' && d.party === id)
export const privacySummary = (db,r) => ({
  case: r.id, request: r.request, subject: r.subject,
  // Intentionally allowlisted. Never include staff names, contacts, other customers, internal notes or costs.
  records: subjects(db,r.subject).map(d => ({ id:d.id, type:d.type, date:d.date, status:d.status })),
})
function erasureEligible(db,r,day) {
  return subjects(db,r.subject).every(d => {
    const control = records(db,'documentControl').find(c => c.document === d.id)
    return control && control.retainUntil <= day && !records(db,'documentHold').some(h => h.control === control.id && !h.releasedOn)
  })
}
export const complianceActions = {
  'Open privacy request': [reviewers, ({db,a,add,rows,day}) => {
    const subject=get(db.customers,a.subject).id, request=choice(a.request,['Access summary','Erasure assessment'])
    ensure(!rows('privacyCase').some(r=>r.subject===subject && r.request===request && !['Rejected','Delivered','Eligibility reviewed','Superseded'].includes(r.status)), 'An active request already exists.')
    return add('privacyCase',{subject,request,due:date(a.due,day),verification:required(a.verification),status:'Submitted',version:1},'PRIV')
  }],
  'Review privacy request': [reviewers, ({db,a,find,u,day}) => {
    const r=find('privacyCase')
    independent(r,u,'Submitted')
    const decision=choice(a.decision,['Approve','Reject']),note=required(a.note)
    if(decision==='Approve'){
      if(r.request==='Erasure assessment') ensure(erasureEligible(db,r,day),'Retention or active legal hold prevents erasure eligibility.')
      r.approvedSummary=privacySummary(db,r)
    }
    return Object.assign(r,{status:decision==='Reject'?'Rejected':r.request==='Erasure assessment'?'Eligibility reviewed':'Approved',reviewer:u.id,reviewed:day,reason:note})
  }],
  'Record privacy response delivery': [reviewers, ({db,a,find,u,day})=>{
    const r=find('privacyCase')
    ensure(r.request==='Access summary' && r.status==='Approved' && r.user===u.id,'Only the requester handler may record delivery of an approved access summary.')
    ensure(JSON.stringify(privacySummary(db,r))===JSON.stringify(r.approvedSummary),'Source records changed. Request a new independent review.')
    return Object.assign(r,{status:'Delivered',delivered:day,deliveryEvidence:required(a.note)})
  }],
  'Return privacy request for re-review': [reviewers,({a,find,u,add})=>{
    const r=find('privacyCase')
    ensure(r.user===u.id && r.status==='Approved','Only the handler can supersede an undelivered approval.')
    const newCase=add('privacyCase',{subject:r.subject,request:r.request,due:r.due,verification:r.verification,status:'Submitted',version:r.version+1,prior:r.id,reason:required(a.note)},'PRIV')
    r.status='Superseded'
    return newCase
  }],
  'Submit risk and mitigation': [reviewers, ({a,day,add})=>{
    const likelihood=amount(a.likelihood,1,5), impact=amount(a.impact,1,5)
    return add('complianceRisk',{title:required(a.title),likelihood,impact,score:likelihood*impact,owner:choice(a.owner,['Operations','Finance','Sales','Warehouse','HR']),mitigation:required(a.note),due:date(a.due,day),status:'Pending'},'RISK')
  }],
  'Review risk assessment': [reviewers,({a,find,u,day})=>{
    const r=find('complianceRisk')
    independent(r,u,'Pending')
    return Object.assign(r,{status:choice(a.decision,['Accepted','Rejected']),reviewer:u.id,reviewed:day,reason:required(a.note)})
  }],
  'Submit mitigation evidence': [reviewers,({a,find,u,day})=>{
    const r=find('complianceRisk')
    ensure(r.status==='Accepted' && r.user===u.id,'Only the risk owner who submitted this accepted assessment may submit mitigation evidence.')
    const likelihood=amount(a.likelihood,1,5),impact=amount(a.impact,1,5)
    ensure(likelihood*impact<=r.score,'Submit a new risk assessment if residual exposure has increased.')
    return Object.assign(r,{status:'Mitigation submitted',residualLikelihood:likelihood,residualImpact:impact,residual:likelihood*impact,evidence:required(a.note),submittedBy:u.id,submitted:day})
  }],
  'Review mitigation evidence': [reviewers,({a,find,u,day})=>{
    const r=find('complianceRisk')
    independent(r,u,'Mitigation submitted')
    const decision=choice(a.decision,['Accept residual risk','Return'])
    ;(r.decisions??=[]).push({decision,reviewer:u.id,day,reason:required(a.note),residual:r.residual,evidence:r.evidence})
    r.status=decision==='Return'?'Accepted':'Mitigation reviewed'
    return r
  }],
  'Open audit finding': [reviewers,({a,add,day})=>add('auditFinding',{scope:required(a.scope),finding:required(a.note),severity:choice(a.severity,['Critical','Major','Minor']),owner:choice(a.owner,['Operations','Finance','Sales','Warehouse','HR']),due:date(a.due,day),status:'Open'},'FIND')],
  'Submit finding correction': [reviewers,({a,find,u,day})=>{
    const r=find('auditFinding')
    ensure(['Open','Returned'].includes(r.status) && r.user===u.id,'Only the finding handler may submit an open correction.')
    return Object.assign(r,{status:'Correction submitted',evidence:required(a.note),submittedBy:u.id,submitted:day})
  }],
  'Retest audit finding': [reviewers,({a,find,u,day})=>{
    const r=find('auditFinding')
    independent(r,u,'Correction submitted')
    const decision=choice(a.decision,['Passed','Failed'])
    ;(r.retests??=[]).push({decision,reviewer:u.id,day,evidence:required(a.note),correction:r.evidence})
    r.status=decision==='Passed'?'Closed':'Returned'
    return r
  }],
}
