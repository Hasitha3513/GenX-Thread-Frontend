import { free } from '../suite/crm.js'
import { records, ensure, get, amount, required, date, choice, supply, finance } from '../suite/core.js'
import { costCentres } from '../suite/finance.js'
export function replenishmentPolicy(db,sku,day){
 return records(db,'reorderPolicy').filter(x=>x.sku===sku&&x.status==='Approved'&&x.from<=day).sort((a,b)=>b.from.localeCompare(a.from))[0]
}
export function replenishment(db,p,day) {
 const policy=replenishmentPolicy(db,p.id,day)
 const available=Math.max(0,free(db,p,day))
 const inbound=db.docs.filter(d=>d.type==='Purchase'&&['Ordered','Partial'].includes(d.status)).reduce((sum,d)=>sum+d.lines.filter(l=>l.id===p.id).reduce((q,l)=>q+Math.max(0,l.qty-(l.received||0)),0),0)
 const open=records(db,'requisition').some(r=>r.sku===p.id&&['Pending','Approved'].includes(r.status)&&r.converted<r.qty)
   ||db.docs.some(d=>d.type==='Purchase'&&d.status==='Draft'&&d.lines.some(l=>l.id===p.id))
 const projected=available+inbound
 const suggested=policy&&!open&&p.active&&!p.verify&&projected<policy.minimum?Math.ceil((policy.target-projected)/policy.pack)*policy.pack:0
 return {policy,available,inbound,projected,open,suggested}
}
export const replenishmentActions={
 'Propose reorder policy':[supply,({a,db,day,rows,add})=>{
   const p=get(db.products,a.sku),from=date(a.from,day),minimum=amount(a.minimum,0,999),target=amount(a.target,minimum,999),pack=amount(a.pack,1,999)
   ensure(!p.verify&&p.active,'Use an active confirmed tyre.')
   ensure(!rows('reorderPolicy').some(x=>x.sku===p.id&&(x.status==='Pending'||x.status==='Approved'&&x.from===from)),'Review pending policy or choose another effective date.')
   ensure(target>0&&pack<=target&&target+pack-1<=999,'Target and pack must fit the 999-unit requisition limit.')
   return add('reorderPolicy',{sku:p.id,from,minimum,target,pack,note:required(a.note),status:'Pending'},'ROP')
 }],
 'Review reorder policy':[finance,({a,day,u,find,rows})=>{
   const r=find('reorderPolicy')
   ensure(r.user!==u.id&&r.status==='Pending','Independent pending review required.')
   const status=choice(a.decision,['Approved','Rejected'])
   if(status==='Approved')ensure(r.from>=day&&!rows('reorderPolicy').some(x=>x!==r&&x.sku===r.sku&&x.from===r.from&&x.status==='Approved'),'Policy effective date changed.')
   return Object.assign(r,{status,reviewer:u.id,reviewed:day,reason:required(a.note)})
 }],
 'Submit replenishment requisition':[supply,({a,db,day,add})=>{
   const p=get(db.products,a.sku),calc=replenishment(db,p,day)
   ensure(calc.suggested>0&&!calc.open,'No replenishment needed or a request already exists.')
   ensure(a.policy===calc.policy.id&&amount(a.quantity,1,999)===calc.suggested,'Stock, inbound or policy changed. Refresh before requesting.')
   return add('requisition',{sku:p.id,qty:calc.suggested,converted:0,estimate:amount(a.estimate,1),
     centre:choice(a.centre,costCentres),due:date(a.due,day),purpose:required(a.note),status:'Pending',
     replenishment:{policy:calc.policy.id,available:calc.available,inbound:calc.inbound,projected:calc.projected}},'REQ')
 }],
}
