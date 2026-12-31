import { canScenario, definitionFor, normalize } from '../../domain/standards/scenarios.ts'
import { ensure, required, choice, amount } from '../suite/core.js'
const roles = ['Accounts','Inventory','Sales','HR']
const allow = (user,definition) => ensure(canScenario(user.role,definition),'Workpaper is outside your role.')
const maker = (r,u) => ensure(r.user===u.id,'Only the original maker can change this workpaper.')
const version = (r,a) => ensure(amount(a.version,1,9999999)===r.version,'Workpaper changed. Refresh before acting.')
const snapshot = (r,u,day,event,note) => {
  r.history.push({version:r.version,event,user:u.id,date:day,note,values:structuredClone(r.values),results:structuredClone(r.results)})
}
const revision = (r,u,day,event,note) => {r.version++;snapshot(r,u,day,event,note);return r}
function prepare(db,definition,raw,except=''){
  const values=normalize(definition,raw,db)
  ensure(!db.ops.some(x=>x.kind==='standardScenario'&&x.requirement===definition.id&&x.id!==except&&x.values.reference===values.reference),'Workpaper reference already exists for this requirement.')
  const results=definition.calculate(values)
  ensure(results.every(x=>typeof x.value!=='number'||Number.isFinite(x.value)),'Calculation exceeds supported range.')
  return {values,results}
}
function validated(ctx){
  const r=ctx.find('standardScenario'),definition=definitionFor(r.requirement)
  allow(ctx.u,definition);version(r,ctx.a)
  return {r,definition}
}
export const scenarioActions={
  'Create workpaper':[roles,({db,u,a,day,add})=>{
    const definition=definitionFor(a.requirement);allow(u,definition)
    const r=add('standardScenario',{requirement:definition.id,...prepare(db,definition,a),version:1,status:'Draft',history:[]},'WORK')
    snapshot(r,u,day,'Created','');return r
  }],
  'Revise workpaper':[roles,(ctx)=>{
    const {r,definition}=validated(ctx),{u,day,a,db}=ctx;maker(r,u)
    ensure(['Draft','Returned'].includes(r.status),'Only draft or returned workpapers can be revised.')
    Object.assign(r,prepare(db,definition,a,r.id),{status:'Draft'})
    return revision(r,u,day,'Revised',required(a.revisionNote))
  }],
  'Submit workpaper':[roles,(ctx)=>{
    const {r,definition}=validated(ctx),{u,day,a,db}=ctx;maker(r,u)
    ensure(r.status==='Draft','Revise returned workpapers before resubmitting.')
    Object.assign(r,prepare(db,definition,r.values,r.id),{status:'Pending'})
    return revision(r,u,day,'Submitted',required(a.note))
  }],
  'Review workpaper':[roles,(ctx)=>{
    const {r,definition}=validated(ctx),{u,day,a,db}=ctx
    ensure(r.status==='Pending'&&r.user!==u.id,'Independent pending review required.')
    const decision=choice(a.decision,['Approved','Returned','Rejected'])
    if(decision==='Approved')Object.assign(r,prepare(db,definition,r.values,r.id))
    r.status=decision;r.reviewer=u.id
    return revision(r,u,day,decision,required(a.note))
  }],
  'Archive workpaper':[roles,(ctx)=>{
    const {r,definition}=validated(ctx),{u,day,a,db}=ctx
    maker(r,u);ensure(r.status==='Approved'&&r.reviewer!==u.id,'Only independently approved workpapers can be archived.')
    Object.assign(r,prepare(db,definition,r.values,r.id),{status:'Archived'})
    return revision(r,u,day,'Archived',required(a.note))
  }],
  'Cancel workpaper':[roles,(ctx)=>{
    const {r}=validated(ctx),{u,day,a}=ctx;maker(r,u)
    ensure(['Draft','Returned'].includes(r.status),'Only draft or returned workpapers can be cancelled.')
    r.status='Cancelled';return revision(r,u,day,'Cancelled',required(a.note))
  }],
}
