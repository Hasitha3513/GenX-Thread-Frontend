import { amount, choice, ensure, required, get, total, finance, supply, date } from '../suite/core.js'
import { supplierEligible } from './procurement.js'
import { approvedBeneficiary, advanceRemaining, reservedPayments } from '../../domain/rules/supplierSettlement.ts'
import { purchaseLiability, purchasePayable, strictPurchase } from '../../domain/rules/purchaseMatching.js'
const approve = (r,u,a,day) => {
  ensure(r.status==='Pending' && r.user!==u.id,'Independent pending review required.')
  return Object.assign(r,{status:choice(a.decision,['Approved','Rejected']),reviewer:u.id,reviewed:day,reason:required(a.note)})
}
const operator = (r,u) => ensure(r.status==='Approved'&&r.user===u.id&&r.reviewer!==u.id,'Only the original maker can record this independently approved action.')
const unique = (db,kind,ref) => ensure(!db.ops.some(r=>r.kind===kind&&r.reference===ref),'Reference already exists.')
const reference = a => required(a.reference).toUpperCase()
const proof = a => required(a.note)
const payable = (db,d,except='') => purchaseLiability(d)-d.paid-reservedPayments(db,d.id,except)
function requireMatched(db,d) {
  ensure(strictPurchase(d) && purchasePayable(d) && d.status!=='Cancelled' && !db.ops.some(r=>r.kind==='supplierBill'&&r.po===d.id&&r.variance),'Select an undisputed recognized strict purchase liability.')
}
export const settlementActions = {
  'Propose supplier beneficiary': [finance,({db,a,add,rows})=>{
    const party=get(db.suppliers,a.party).id
    ensure(!rows('supplierBeneficiary').some(r=>r.party===party&&r.status==='Pending'),'Review the current change first.')
    const ref=reference(a)
    ensure(/^\*{4}-?\d{4}$/.test(a.masked),'Use masked account reference ****-1234 only.')
    unique(db,'supplierBeneficiary',ref)
    return add('supplierBeneficiary',{party,reference:ref,bank:required(a.bank),masked:required(a.masked),note:proof(a),status:'Pending'},'BEN')
  }],
  'Review supplier beneficiary': [finance,({a,u,day,find})=>approve(find('supplierBeneficiary'),u,a,day)],
  'Request supplier advance': [finance,({db,a,add,rows})=>{
    const d=get(db.docs,a.document)
    ensure(strictPurchase(d)&&['Ordered','Partial','Received'].includes(d.status),'Order a strict purchase first.')
    const already=total(rows('supplierAdvance').filter(r=>r.order===d.id&&['Pending','Approved','Posted'].includes(r.status)), 'amount')
    const method=choice(a.method,['Cash','Bank transfer']),ref=reference(a)
    unique(db,'supplierAdvance',ref)
    const beneficiary=method==='Bank transfer'?approvedBeneficiary(db,d.party):''
    return add('supplierAdvance',{order:d.id,party:d.party,amount:amount(a.amount,1,d.total-d.paid-already),method,beneficiary,reference:ref,note:proof(a),status:'Pending'},'ADV')
  }],
  'Review supplier advance': [finance,({a,u,day,find})=>approve(find('supplierAdvance'),u,a,day)],
  'Record supplier advance': [finance,({db,a,u,day,find,cash})=>{
    const r=find('supplierAdvance'),d=get(db.docs,r.order)
    operator(r,u)
    const other=total(db.ops.filter(x=>x.kind==='supplierAdvance'&&x.order===d.id&&x.id!==r.id&&['Pending','Approved','Posted'].includes(x.status)),'amount')
    ensure(['Ordered','Partial','Received'].includes(d.status)&&r.amount<=d.total-d.paid-other,'Order commitment changed.')
    if(r.method==='Bank transfer')approvedBeneficiary(db,r.party,r.beneficiary)
    r.evidence=proof(a)
    cash(-r.amount,'Supplier advance',r.id,r.method,r.reference+' · '+r.evidence)
    return Object.assign(r,{status:'Posted',posted:day})
  }],
  'Request supplier advance allocation': [finance,({db,a,add,find})=>{
    const advance=find('supplierAdvance',a.advance),d=get(db.docs,a.document)
    requireMatched(db,d)
    ensure(advance.party===d.party,'Choose a matched bill for this supplier.')
    return add('supplierAdvanceAllocation',{advance:advance.id,document:d.id,party:d.party,amount:amount(a.amount,1,Math.min(advanceRemaining(db,advance.id),payable(db,d))),note:proof(a),status:'Pending'},'ALOC')
  }],
  'Review supplier advance allocation': [finance,({a,u,day,find})=>approve(find('supplierAdvanceAllocation'),u,a,day)],
  'Post supplier advance allocation': [finance,({db,a,u,day,find})=>{
    const r=find('supplierAdvanceAllocation'),d=get(db.docs,r.document)
    operator(r,u);requireMatched(db,d)
    ensure(r.amount<=advanceRemaining(db,r.advance,false)&&r.amount<=payable(db,d,r.id),'Available advance or payable changed.')
    d.paid+=r.amount
    if(d.paid===purchaseLiability(d))d.settled=day
    return Object.assign(r,{status:'Posted',posted:day,evidence:proof(a)})
  }],
  'Request supplier advance refund': [finance,({db,a,add,find})=>{
    const advance=find('supplierAdvance',a.advance),ref=reference(a)
    unique(db,'supplierAdvanceRefund',ref)
    return add('supplierAdvanceRefund',{advance:advance.id,party:advance.party,amount:amount(a.amount,1,advanceRemaining(db,advance.id)),method:choice(a.method,['Cash','Bank transfer']),reference:ref,note:proof(a),status:'Pending'},'AREF')
  }],
  'Review supplier advance refund': [finance,({a,u,day,find})=>approve(find('supplierAdvanceRefund'),u,a,day)],
  'Record supplier advance refund': [finance,({db,a,u,day,find,cash})=>{
    const r=find('supplierAdvanceRefund');operator(r,u)
    ensure(r.amount<=advanceRemaining(db,r.advance,false),'Advance balance changed.')
    r.evidence=proof(a);cash(r.amount,'Supplier advance',r.id,r.method,r.reference+' · '+r.evidence)
    return Object.assign(r,{status:'Posted',posted:day})
  }],
  'Create supplier payment batch': [finance,({a,db,u,add,rows})=>{
    const ids=required(a.requests).split(',').map(x=>x.trim())
    ensure(ids.length<=50&&new Set(ids).size===ids.length,'Use up to 50 distinct request IDs.')
    const payments=ids.map(id=>get(rows('supplierPayment'),id))
    ensure(payments.every(r=>r.status==='Approved'&&!r.batch&&r.user===u.id&&r.method==='Bank transfer'),'Include only your approved unbatched bank requests.')
    for(const r of payments) approvedBeneficiary(db,r.party,r.beneficiary)
    unique(db,'supplierBatch',reference(a))
    const batch=add('supplierBatch',{reference:reference(a),lines:payments.map(r=>({request:r.id,amount:r.amount,party:r.party,status:'Ready',attempts:[]})),amount:total(payments,'amount'),status:'Pending',note:proof(a)},'BATCH')
    for(const r of payments)r.batch=batch.id
    return batch
  }],
  'Review supplier payment batch': [finance,({a,u,day,find,rows})=>{
    const b=find('supplierBatch');approve(b,u,a,day)
    if(b.status==='Rejected')for(const r of rows('supplierPayment').filter(r=>r.batch===b.id))delete r.batch
    return b
  }],
  'Record batch line outcome': [finance,({db,a,u,day,find,execute})=>{
    const b=find('supplierBatch');operator(b,u)
    const line=get(b.lines.map(l=>({...l,id:l.request})),a.request)
    const target=b.lines.find(l=>l.request===line.id),r=find('supplierPayment',line.id)
    ensure(['Ready','Confirmed'].includes(target.status)&&r.batch===b.id&&r.status==='Approved','Resolve uncertain/failed lines before another attempt.')
    const result=choice(a.result,target.status==='Confirmed'?['Posted']:['Posted','Failed','Uncertain'])
    if(result==='Posted'){
      approvedBeneficiary(db,r.party,r.beneficiary)
      execute({type:'payPO',id:r.document,amount:r.amount,method:r.method,paymentRequest:r.id,batch:b.id,evidence:proof(a)})
    }
    if(result!=='Posted'){target.status=result;target.attempts.push({day,user:u.id,result,evidence:proof(a)})}
    if(b.lines.every(l=>['Posted','Cancelled'].includes(l.status)))b.status='Completed'
    return b
  }],
  'Reconcile uncertain batch line': [finance,({a,u,day,find})=>{
    const b=find('supplierBatch'),l=b.lines.find(x=>x.request===a.request)
    ensure(b.status==='Approved'&&l?.status==='Uncertain'&&b.user!==u.id,'An independent reviewer must resolve uncertain evidence.')
    l.status=choice(a.result,['Confirmed','Failed']);l.attempts.push({day,user:u.id,result:l.status,evidence:proof(a)})
    return b
  }],
  'Retry failed batch line': [finance,({a,u,day,find})=>{
    const b=find('supplierBatch');operator(b,u)
    const l=b.lines.find(x=>x.request===a.request)
    ensure(l?.status==='Failed','Only verified failed lines may retry.')
    l.status='Ready';l.attempts.push({day,user:u.id,result:'Retry authorized',evidence:proof(a)})
    return b
  }],
  'Cancel unposted batch line': [finance,({a,u,day,find})=>{
    const b=find('supplierBatch'),l=b.lines.find(x=>x.request===a.request)
    ensure(b.status==='Approved'&&['Ready','Failed'].includes(l?.status)&&b.user!==u.id,'Independent reviewer can cancel only ready or verified failed lines.')
    const r=find('supplierPayment',a.request)
    ensure(r.status==='Approved'&&r.batch===b.id,'Request unavailable.')
    r.status='Cancelled';r.cancelled=day;r.cancellation=proof(a);r.cancelledBy=u.id
    l.status='Cancelled';l.attempts.push({day,user:u.id,result:'Cancelled',evidence:proof(a)})
    if(b.lines.every(x=>['Posted','Cancelled'].includes(x.status)))b.status='Completed'
    return b
  }],
  'Propose service contract': [supply,({db,a,add,day})=>{
    const party=get(db.suppliers,a.party).id,ref=reference(a),from=date(a.from,day)
    ensure(supplierEligible(db,party,day),'Supplier approval is suspended or expired.')
    unique(db,'serviceContract',ref)
    return add('serviceContract',{party,reference:ref,service:required(a.service),units:amount(a.units,1,999999),rate:amount(a.rate),from,until:date(a.until,from),status:'Pending',note:proof(a)},'SCON')
  }],
  'Review service contract': [finance,({a,u,day,find})=>approve(find('serviceContract'),u,a,day)],
  'Certify service completion': [supply,({a,day,find,rows,add})=>{
    const c=find('serviceContract',a.contract),ref=reference(a)
    ensure(c.status==='Approved'&&day>=c.from&&day<=c.until,'Select a currently approved contract.')
    ensure(!rows('serviceCertificate').some(r=>r.reference===ref),'Certificate reference already used.')
    const used=total(rows('serviceCertificate').filter(r=>r.contract===c.id&&r.status!=='Rejected'),'units')
    const units=amount(a.units,1,c.units-used)
    ensure(Number.isSafeInteger(units*c.rate)&&units*c.rate<=1e10,'Service certificate exceeds demo amount limit.')
    return add('serviceCertificate',{contract:c.id,party:c.party,reference:ref,units,value:units*c.rate,status:'Pending',note:proof(a)},'SCERT')
  }],
  'Review service completion': [finance,({a,u,day,find})=>approve(find('serviceCertificate'),u,a,day)],
  'Submit service invoice': [finance,({db,a,add,find,rows})=>{
    const c=find('serviceCertificate',a.certificate),ref=reference(a)
    ensure(c.status==='Approved'&&!rows('serviceInvoice').some(r=>r.certificate===c.id&&r.status!=='Rejected'),'Select an uninvoiced approved certificate.')
    ensure(!db.ops.some(r=>['supplierBill','serviceInvoice'].includes(r.kind)&&r.party===c.party&&(r.bill||r.reference)===ref&&r.status!=='Rejected'),'Invoice reference already exists for this supplier.')
    return add('serviceInvoice',{certificate:c.id,party:c.party,reference:ref,amount:c.value,paid:0,status:'Pending',note:proof(a)},'SINV')
  }],
  'Review service invoice': [finance,({a,u,day,find})=>approve(find('serviceInvoice'),u,a,day)],
  'Request service payment': [finance,({db,a,add,find,rows})=>{
    const d=find('serviceInvoice',a.invoice),ref=reference(a)
    ensure(d.status==='Approved','Approve service invoice first.')
    unique(db,'servicePayment',ref)
    const reserved=total(rows('servicePayment').filter(r=>r.invoice===d.id&&['Approved','Pending'].includes(r.status)),'amount')
    const method=choice(a.method,['Cash','Bank transfer'])
    return add('servicePayment',{invoice:d.id,party:d.party,amount:amount(a.amount,1,d.amount-d.paid-reserved),method,beneficiary:method==='Bank transfer'?approvedBeneficiary(db,d.party):'',reference:ref,status:'Pending',note:proof(a)},'SPAY')
  }],
  'Review service payment': [finance,({a,u,day,find})=>approve(find('servicePayment'),u,a,day)],
  'Record service payment': [finance,({db,a,u,day,find,cash})=>{
    const r=find('servicePayment'),d=find('serviceInvoice',r.invoice);operator(r,u)
    ensure(d.status==='Approved'&&r.amount<=d.amount-d.paid,'Service invoice balance changed.')
    if(r.method==='Bank transfer')approvedBeneficiary(db,r.party,r.beneficiary)
    r.evidence=proof(a);d.paid+=r.amount
    cash(-r.amount,'Service purchase',r.id,r.method,r.reference+' · '+r.evidence)
    return Object.assign(r,{status:'Posted',posted:day})
  }],
}
