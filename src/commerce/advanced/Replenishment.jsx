import React from 'react'
import { Actions, Entry, Act, Table, sku, num, txt, when, useApp, records, dateKey } from './Board'
import { replenishment } from './replenishment.js'
import { costCentres } from '../suite/finance.js'
export default function Replenishment() {
 const {db,user}=useApp(),day=dateKey(),policies=records(db,'reorderPolicy')
 const projections=db.products.filter(p=>p.active&&!p.verify).map(p=>({p,...replenishment(db,p,day)})).filter(x=>x.policy)
 return <>
 <p>Replenishment uses live usable stock after holds, and confirmed unreceived PO quantities exactly once. Existing draft orders and open requisitions suppress duplicate suggestions. Submit a normal requisition for independent approval, not a purchase order.</p>
 {user.role!=='Accounts'&&<Actions><Entry op="Propose reorder policy" fields={[sku(db),num('minimum','Reorder below',5,0,999),num('target','Target units',20,1,999),num('pack','Pack multiple',1,1,999),when('from','Effective from'),txt('note','Policy reason')]}/></Actions>}
 <Table headers="Policy|Tyre|Effective|Minimum|Target|Pack|Status" rows={policies.map(r=>[r.id,r.sku,r.from,r.minimum,r.target,r.pack,r.status])} actions={([id])=>{const r=policies.find(x=>x.id===id);return user.role!=='Inventory'&&r.status==='Pending'&&r.user!==user.id&&<Act op="Review reorder policy" params={{id}} fields={[[ 'decision','Decision',['Approved','Rejected']],txt('note','Independent review evidence')]}/>}}/>
 <Table headers="Tyre|Available|Confirmed inbound|Projected|Suggested|Open request" rows={projections.map(x=>[x.p.id,x.available,x.inbound,x.projected,x.suggested,x.open?'Yes':'No'])} actions={([id])=>{const x=projections.find(y=>y.p.id===id);return user.role!=='Accounts'&&x.suggested>0&&<Act op="Submit replenishment requisition" params={{sku:id,policy:x.policy.id,quantity:x.suggested}} fields={[num('estimate','Maximum unit price',x.p.cost||1,1),['centre','Cost centre',costCentres],when('due','Required by',dateKey(7)),txt('note','Purpose')]}/>}}/>
 </>
}
