import React from 'react'
import { Actions, Entry, Act, Table, select, num, txt, when, money, useApp, records, dateKey } from './Board'
import { advanceRemaining } from '../../domain/rules/supplierSettlement.ts'
import { strictPurchase, purchaseLiability } from '../../domain/rules/purchaseMatching.js'
const fields=[['decision','Decision',['Approved','Rejected']],txt('note','Independent review evidence')]
const review=(r,u,op)=>r.status==='Pending'&&r.user!==u.id&&u.role!=='Inventory'&&<Act op={op} params={{id:r.id}} fields={fields}/>
const record=(r,u,op)=>r.status==='Approved'&&r.user===u.id&&<Act op={op} params={{id:r.id}} fields={[txt('note','Manual evidence reference')]}/>
const supplier=db=>select('party','Supplier',db.suppliers)
const payment=['method','Method',['Cash','Bank transfer']]
const evidence=txt('note','Fictional purpose / evidence')
const ref=txt('reference','Unique reference')
const qty=num('amount','Amount (LKR)',1,1)
const po=db=>db.docs.filter(d=>strictPurchase(d)&&['Ordered','Partial','Received'].includes(d.status))
const docSelector=(db,name='document')=>select(name,'Strict purchase',po(db),d=>d.id+' · '+d.name+' · '+money(d.total))
export function Beneficiaries() {
  const {db,user}=useApp();const rows=records(db,'supplierBeneficiary')
  return <><Actions><Entry op="Propose supplier beneficiary" fields={[supplier(db),txt('bank','Bank label'),txt('masked','Masked account only (****-1234)'),ref,evidence]}/></Actions>
    <p>Use fictional masked references. A new pending beneficiary change blocks release of existing bank requests until independently verified. Requests tied to an older approved version cannot post.</p>
    <Table headers="Reference|Supplier|Bank|Masked reference|Version|Status" rows={rows.map(r=>[r.id,r.party,r.bank,r.masked,r.reference,r.status])} actions={([id])=>review(rows.find(r=>r.id===id),user,'Review supplier beneficiary')}/>
  </>
}
export function SupplierAdvances() {
  const {db,user}=useApp();const rows=records(db,'supplierAdvance')
  const available=rows.filter(r=>advanceRemaining(db,r.id)>0)
  const allocation=records(db,'supplierAdvanceAllocation'),refund=records(db,'supplierAdvanceRefund')
  const matched=db.docs.filter(d=>strictPurchase(d)&&purchaseLiability(d)>d.paid)
  return <><Actions><Entry op="Request supplier advance" disabled={!po(db).length} fields={[docSelector(db),qty,payment,ref,evidence]}/>
  <Entry op="Request supplier advance allocation" disabled={!available.length||!matched.length} fields={[select('advance','Posted advance',available,r=>r.id+' · '+money(advanceRemaining(db,r.id))),select('document','Matched purchase',matched,d=>d.id+' · '+d.name),qty,evidence]}/>
  <Entry op="Request supplier advance refund" disabled={!available.length} fields={[select('advance','Posted advance',available),qty,payment,ref,evidence]}/></Actions>
  <Table headers="Advance|PO|Supplier|Amount|Unreserved|Status" rows={rows.map(r=>[r.id,r.order,r.party,money(r.amount),money(advanceRemaining(db,r.id)),r.status])} actions={([id])=>{const r=rows.find(r=>r.id===id);return <>{review(r,user,'Review supplier advance')}{record(r,user,'Record supplier advance')}</>}}/>
  <Table headers="Allocation|Advance|PO|Amount|Status" rows={allocation.map(r=>[r.id,r.advance,r.document,money(r.amount),r.status])} actions={([id])=>{const r=allocation.find(r=>r.id===id);return <>{review(r,user,'Review supplier advance allocation')}{record(r,user,'Post supplier advance allocation')}</>}}/>
  <Table headers="Refund|Advance|Reference|Amount|Status" rows={refund.map(r=>[r.id,r.advance,r.reference,money(r.amount),r.status])} actions={([id])=>{const r=refund.find(r=>r.id===id);return <>{review(r,user,'Review supplier advance refund')}{record(r,user,'Record supplier advance refund')}</>}}/>
  </>
}
export function SupplierBatches() {
  const {db,user}=useApp();const rows=records(db,'supplierBatch')
  const ready=records(db,'supplierPayment').filter(r=>r.user===user.id&&r.status==='Approved'&&!r.batch&&r.method==='Bank transfer')
  return <><Actions><Entry op="Create supplier payment batch" disabled={!ready.length} fields={[txt('requests','Comma-separated approved request IDs'),ref,evidence]} /></Actions>
  <p>Available requests: {ready.map(r=>r.id+' ('+money(r.amount)+')').join(', ')||'None'}. This records manually confirmed demo outcomes, not a bank transmission.</p>
  <Table headers="Batch|Reference|Amount|Status" rows={rows.map(b=>[b.id,b.reference,money(b.amount),b.status])} actions={([id])=>review(rows.find(r=>r.id===id),user,'Review supplier payment batch')}/>
  <Table headers="Batch|Request|Amount|Status|Attempts" rows={rows.flatMap(b=>b.lines.map(l=>[b.id,l.request,money(l.amount),l.status,l.attempts.length]))} actions={([id,request])=>{const b=rows.find(r=>r.id===id);const l=b.lines.find(x=>x.request===request);return b.status==='Approved'&&<>{b.user===user.id&&['Ready','Confirmed'].includes(l.status)&&<Act op="Record batch line outcome" params={{id,request}} fields={[[ 'result','Outcome',l.status==='Confirmed'?['Posted']:['Posted','Failed','Uncertain']],evidence]}/>}
  {b.user!==user.id&&l.status==='Uncertain'&&<Act op="Reconcile uncertain batch line" params={{id,request}} fields={[[ 'result','Verified outcome',['Confirmed','Failed']],evidence]}/>}
  {b.user===user.id&&l.status==='Failed'&&<Act op="Retry failed batch line" params={{id,request}} fields={[evidence]}/>}
  {b.user!==user.id&&['Ready','Failed'].includes(l.status)&&<Act op="Cancel unposted batch line" params={{id,request}} fields={[evidence]}/>}</>}}/>
  </>
}
export function ServicePurchases() {
  const {db,user}=useApp();const contracts=records(db,'serviceContract'),certs=records(db,'serviceCertificate'),invoices=records(db,'serviceInvoice'),payments=records(db,'servicePayment')
  const supply=user.role!=='Accounts',finance=user.role!=='Inventory'
  return <><Actions>
  {supply&&<><Entry op="Propose service contract" fields={[supplier(db),ref,txt('service','Service description'),num('units','Contract service units',1,1),num('rate','Unit price (LKR)',1,1),when('from','Starts'),when('until','Ends',dateKey(30)),evidence]}/>
  <Entry op="Certify service completion" disabled={!contracts.some(x=>x.status==='Approved')} fields={[select('contract','Approved contract',contracts.filter(x=>x.status==='Approved')),ref,num('units','Completed service units',1,1),evidence]}/></>}
  {finance&&<><Entry op="Submit service invoice" disabled={!certs.some(x=>x.status==='Approved')} fields={[select('certificate','Approved certificate',certs.filter(x=>x.status==='Approved')),ref,evidence]}/>
  <Entry op="Request service payment" disabled={!invoices.some(x=>x.status==='Approved'&&x.paid<x.amount)} fields={[select('invoice','Approved invoice',invoices.filter(x=>x.status==='Approved'&&x.paid<x.amount)),qty,payment,ref,evidence]}/></>}
  </Actions><p>Services do not move tyre inventory. Approved certificate value sets the single service invoice.</p>
  <Table headers="Contract|Supplier|Service|Units|Rate|Status" rows={contracts.map(r=>[r.id,r.party,r.service,r.units,money(r.rate),r.status])} actions={([id])=>review(contracts.find(r=>r.id===id),user,'Review service contract')}/>
  <Table headers="Certificate|Contract|Units|Value|Status" rows={certs.map(r=>[r.id,r.contract,r.units,money(r.value),r.status])} actions={([id])=>review(certs.find(r=>r.id===id),user,'Review service completion')}/>
  {finance&&<><Table headers="Invoice|Certificate|Amount|Paid|Status" rows={invoices.map(r=>[r.id,r.certificate,money(r.amount),money(r.paid),r.status])} actions={([id])=>review(invoices.find(r=>r.id===id),user,'Review service invoice')}/>
  <Table headers="Payment|Invoice|Amount|Status" rows={payments.map(r=>[r.id,r.invoice,money(r.amount),r.status])} actions={([id])=>{const r=payments.find(r=>r.id===id);return <>{review(r,user,'Review service payment')}{record(r,user,'Record service payment')}</>}}/></>}
  </>
}
