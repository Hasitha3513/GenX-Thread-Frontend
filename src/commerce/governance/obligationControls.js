import { ensure, required, date, choice, finance, supply, get } from '../suite/core.js'
const independent=(r,u)=>ensure(r.user!==u.id,'Independent review required.')
const note=a=>required(a.note)
export const obligationControls={
 'Propose policy obligation':[finance,({a,day,rows,add})=>{
  const reference=required(a.reference).toUpperCase()
  ensure(!rows('policyObligation').some(x=>x.reference===reference),'Obligation reference already exists.')
  return add('policyObligation',{reference,title:required(a.title),owner:required(a.owner),category:choice(a.category,['Finance','Safety','Quality','HR','Data governance','Other']),due:date(a.due,day),frequency:choice(a.frequency,['Once','Monthly','Quarterly','Annual']),note:note(a),status:'Pending',evidence:[]},'OBL')
 }],
 'Review policy obligation':[[],({a,u,day,find})=>{
  const r=find('policyObligation');independent(r,u);ensure(r.status==='Pending','Obligation not pending.')
  return Object.assign(r,{status:choice(a.decision,['Active','Rejected']),reviewer:u.id,reviewed:day,reason:note(a)})
 }],
 'Submit obligation evidence':[finance,({a,u,day,find})=>{
  const r=find('policyObligation');ensure(r.status==='Active','Only active obligation evidence can submit.')
  r.evidence.push({due:r.due,fulfilled:date(a.fulfilled,'1900-01-01',day),reference:required(a.reference),note:note(a),user:u.id,submitted:day})
  r.status='Evidence pending';return r
 }],
 'Review obligation evidence':[[],({a,u,day,find})=>{
  const r=find('policyObligation'),e=r.evidence.at(-1)
  ensure(r.status==='Evidence pending'&&e.user!==u.id,'Independent pending evidence review required.')
  const decision=choice(a.decision,['Accepted','Returned'])
  if(decision==='Accepted'&&r.frequency!=='Once'){
   const next=date(a.nextDue,day);ensure(next>r.due,'Next due date must follow the prior deadline.');r.due=next
  }
  Object.assign(e,{decision,reviewer:u.id,reviewed:day,reason:note(a)})
  r.status=decision==='Accepted'&&r.frequency==='Once'?'Closed':'Active'
  return r
 }],
 'Report safety incident':[supply,({a,day,add})=>{
  return add('safetyIncident',{occurred:date(a.occurred,'1900-01-01',day),site:required(a.site),category:choice(a.category,['Near miss','Equipment','Storage','Workplace','Other']),severity:choice(a.severity,['Low','Medium','High']),summary:required(a.summary),containment:required(a.containment),owner:required(a.owner),due:date(a.due,day),status:'Open',reviews:[]},'INC')
 }],
 'Submit incident correction':[supply,({a,u,day,find})=>{
  const r=find('safetyIncident');ensure(['Open','Returned'].includes(r.status),'Incident not open for correction.')
  r.reviews.push({cause:required(a.cause),action:required(a.action),verification:required(a.verification),user:u.id,submitted:day})
  r.status='Review pending';return r
 }],
 'Review incident correction':[[],({a,u,day,find})=>{
  const r=find('safetyIncident'),e=r.reviews.at(-1)
  ensure(r.status==='Review pending'&&r.user!==u.id&&e.user!==u.id,'Independent incident review required.')
  const decision=choice(a.decision,['Closed','Returned'])
  Object.assign(e,{decision,reviewer:u.id,reviewed:day,reason:note(a)})
  r.status=decision;return r
 }],
 'Record trade document discrepancy':[supply,({a,db,rows,add})=>{
  const d=get(db.docs,a.purchase)
  ensure(d.type==='Purchase'&&['Draft','Ordered','Partial'].includes(d.status),'Select an open purchase.')
  const reference=required(a.reference).toUpperCase()
  ensure(!rows('tradeDiscrepancy').some(x=>x.reference===reference),'Discrepancy reference already exists.')
  return add('tradeDiscrepancy',{purchase:d.id,reference,document:choice(a.document,['Invoice','Packing list','Bill of lading','Certificate','Customs entry','Other']),issue:required(a.issue),hold:choice(a.hold,['Hold receipt','Evidence only'])==='Hold receipt',status:'Open',corrections:[]},'DISC')
 }],
 'Submit trade document correction':[supply,({a,u,day,find})=>{
  const r=find('tradeDiscrepancy');ensure(['Open','Returned'].includes(r.status),'Discrepancy not open.')
  r.corrections.push({reference:required(a.reference),note:note(a),user:u.id,day})
  r.status='Review pending';return r
 }],
 'Review trade document correction':[finance,({a,u,day,find})=>{
  const r=find('tradeDiscrepancy'),c=r.corrections.at(-1)
  ensure(r.status==='Review pending'&&r.user!==u.id&&c.user!==u.id,'Independent document correction review required.')
  const decision=choice(a.decision,['Cleared','Returned'])
  Object.assign(c,{decision,reviewer:u.id,reviewed:day,reason:note(a)})
  r.status=decision;return r
 }],
}
