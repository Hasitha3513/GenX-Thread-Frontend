import React from 'react'
import { Actions, Entry, Act, Table, select, sku, num, txt, when, money, useApp, records, dateKey } from './Board'
import { costCentres } from '../suite/finance.js'
import { strictPurchase, purchaseLiability } from '../../domain/rules/purchaseMatching.js'

const centre = ['centre', 'Cost centre', costCentres]
const party = db => select('party', 'Supplier', db.suppliers)
const reviewFields = [['decision', 'Decision', ['Approved', 'Rejected']], txt('note', 'Independent review evidence')]
const review = (row, user, op) => row.status === 'Pending' && row.user !== user.id && user.role !== 'Inventory' && <Act op={op} params={{ id: row.id }} fields={reviewFields} />
const canSupply = user => user.role !== 'Accounts'
const dateFields = [when('from', 'Effective from'), when('until', 'Valid through', dateKey(30))]

export function Requisitions() {
  const { db, user } = useApp()
  const rows = records(db, 'requisition')
  return <>
    {canSupply(user) && <Actions><Entry op="Submit purchase requisition" fields={[sku(db), num('qty', 'Requested units', 1, 1, 999), num('estimate', 'Maximum unit price', 1, 1), centre, when('due', 'Required by', dateKey(7)), txt('note', 'Business purpose')]} /></Actions>}
    <Table headers="Request|Tyre|Approved or requested units|Converted|Unit ceiling|Cost centre|Required by|Status|Purchase orders" rows={rows.map(r => [r.id,r.sku,r.qty,r.converted,money(r.estimate),r.centre,r.due,r.status,(r.orders || []).join(', ')])}
      actions={([id]) => { const r = rows.find(x => x.id === id); return <>
        {review(r,user,'Review purchase requisition')}
        {canSupply(user) && r.status === 'Approved' && <Act op="Convert purchase requisition" params={{ id }} fields={[party(db),num('qty','Units to convert',r.qty-r.converted,1,r.qty-r.converted),num('price','Unit price',r.estimate,1,r.estimate),when('expiry','Expected delivery',dateKey(7)),['agreement','Supplier agreement (optional)', [['','None'],...records(db,'purchaseAgreement').filter(a => a.sku === r.sku && a.status === 'Approved' && a.from <= dateKey() && a.until >= dateKey()).map(a => [a.id,a.id+' · '+a.party+' · '+money(a.price)])],undefined,{optional:true}]]} />}
      </> }} />
  </>
}

export function SupplierControls() {
  const { db, user } = useApp()
  const qual = records(db,'supplierQualification'), agreements = records(db,'purchaseAgreement')
  const name = id => db.suppliers.find(s => s.id === id)?.name || id
  return <>
    <Actions>{canSupply(user) && <>
      <Entry op="Propose supplier qualification" fields={[party(db),...dateFields,['decision','Qualification decision',['Qualified','Suspended']],txt('note','Qualification evidence')]} />
      <Entry op="Propose purchase agreement" fields={[party(db),sku(db),...dateFields,num('qty','Agreement quantity ceiling',1,1),num('price','Fixed unit price',1,1),txt('note','Agreement reference')]} />
    </>}</Actions>
    <p>Unqualified, suspended or expired suppliers with an approved qualification record cannot receive new commitments. Existing liabilities remain payable. Suppliers without a qualification record retain their existing eligibility.</p>
    <Table headers="Qualification|Supplier|From|Until|Decision|Status|Evidence" rows={qual.map(r => [r.id,name(r.party),r.from,r.until,r.decision,r.status,r.evidence])} actions={([id]) => review(qual.find(r => r.id === id),user,'Review supplier qualification')} />
    <Table headers="Agreement|Supplier|Tyre|From|Until|Ceiling units|Committed units|Price|Status" rows={agreements.map(r => [r.id,name(r.party),r.sku,r.from,r.until,r.qty,db.docs.filter(d => d.agreement === r.id && !['Draft','Cancelled'].includes(d.status)).reduce((n,d) => n+d.lines.reduce((sum,l) => sum+l.qty,0),0),money(r.price),r.status])} actions={([id]) => review(agreements.find(r => r.id === id),user,'Review purchase agreement')} />
  </>
}

export function PurchaseBudgets() {
  const { db, user } = useApp()
  const rows = records(db,'purchaseBudget')
  return <>
    <Actions><Entry op="Propose purchase budget" fields={[[ 'period','Budget month','month',dateKey().slice(0,7)],centre,num('ceiling','Commitment ceiling (LKR)',0),txt('note','Budget evidence')]} /></Actions>
    <p>Approved monthly cost-centre ceilings apply at purchase order placement, including taxes. Cancelled orders release their balance. This is a local purchase commitment control, separate from production financial planning.</p>
    <Table headers="Budget|Month|Cost centre|Ceiling|Committed|Remaining|Status" rows={rows.map(r => {
      const committed = db.docs.filter(d => d.type==='Purchase' && !['Draft','Cancelled'].includes(d.status) && (d.orderedOn||d.date).startsWith(r.period) && (d.costCentre||'Operations')===r.centre).reduce((sum,d)=>sum+d.total,0)
      return [r.id,r.period,r.centre,money(r.ceiling),money(committed),money(r.ceiling-committed),r.status]
    })} actions={([id]) => review(rows.find(r=>r.id===id),user,'Review purchase budget')} />
  </>
}

export function SupplierPayments() {
  const { db, user } = useApp()
  const rows = records(db,'supplierPayment')
  const docs = db.docs.filter(d => strictPurchase(d) && purchaseLiability(d) > d.paid)
  return <>
    <Actions><Entry op="Request supplier payment" disabled={!docs.length} fields={[select('document','Matched PO',docs,d => d.id+' · '+d.name+' · '+money(purchaseLiability(d)-d.paid)),num('amount','Payment amount (LKR)',1,1),['method','Payment method',['Cash','Bank transfer','Card demo']],txt('reference','Unique payment reference'),txt('note','Payment purpose')]} /></Actions>
    <p>Only the maker of an independently approved request may record the payment, using manual evidence. This does not initiate a bank transfer.</p>
    <Table headers="Request|PO|Reference|Amount|Method|Maker|Reviewer|Status|Evidence" rows={rows.map(r=>[r.id,r.document,r.reference,money(r.amount),r.method,r.user,r.reviewer||'—',r.status,r.evidence||'—'])}
      actions={([id])=>{const r=rows.find(x=>x.id===id);return <>
        {review(r,user,'Review supplier payment')}
        {r.status==='Approved' && !r.batch && r.user===user.id && <Act op="Record approved supplier payment" params={{id}} fields={[txt('note','Payment evidence')]} />}
        {['Pending','Approved'].includes(r.status) && !r.batch && user.role==='Manager' && <Act op="Cancel supplier payment request" params={{id}} fields={[txt('note','Cancellation reason')]} />}
      </>}} />
  </>
}
