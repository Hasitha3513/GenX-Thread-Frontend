import { amount, choice, date, ensure, get, required, records, supply } from '../suite/core.js'
const measurement=(x,min=-1e9,max=1e9)=>{
 const value=Number(x);ensure(x!==''&&x!=null&&Number.isFinite(value)&&value>=min&&value<=max,'Invalid measurement.');return value
}
export function currentCalibration(db, instrument,day){
 if(records(db,'calibrationReview').some(x=>x.instrument===instrument&&x.status==='Pending'))return null
 const latest=records(db,'calibrationReview').filter(x=>x.instrument===instrument&&['Approved','Failed'].includes(x.status)).sort((a,b)=>b.reviewed.localeCompare(a.reviewed)||b.id.localeCompare(a.id,undefined,{numeric:true}))[0]
 return latest?.status==='Approved'&&latest.on<=day&&latest.due>=day?latest:null
}
const sample=(a,b)=>{
 const units=amount(a.units,1, Math.max(1,b.shop+b.depot))
 const defects=amount(a.defects,0,units),limit=amount(a.limit,0,units)
 return {units,defects,limit}
}
export const qualityControlActions={
 'Register inspection instrument':[supply,({a,rows,add})=>{
   const code=required(a.code).toUpperCase()
   ensure(!rows('qualityInstrument').some(x=>x.code===code),'Instrument tag already exists.')
   return add('qualityInstrument',{code,name:required(a.name),unit:required(a.unit),tolerance:measurement(a.tolerance,0),note:required(a.note)},'INST')
 }],
 'Submit calibration evidence':[supply,({a,day,find,rows,add})=>{
   const instrument=find('qualityInstrument',a.instrument),on=date(a.on,'1900-01-01',day),due=date(a.due,day)
   ensure(!rows('calibrationReview').some(x=>x.instrument===instrument.id&&x.status==='Pending'),'Review current calibration evidence first.')
   const expected=measurement(a.expected),observed=measurement(a.observed),error=Math.abs(expected-observed)
   return add('calibrationReview',{instrument:instrument.id,on,due,expected,observed,error,tolerance:instrument.tolerance,note:required(a.note),status:'Pending'},'CAL')
 }],
 'Review calibration evidence':[[],({a,u,day,find})=>{
   const r=find('calibrationReview')
   ensure(r.status==='Pending'&&r.user!==u.id,'Independent calibration review required.')
   const decision=choice(a.decision,['Accept','Reject'])
   if(decision==='Accept')ensure(r.due>=day,'Calibration evidence expired.')
   return Object.assign(r,{status:decision==='Reject'||r.error>r.tolerance+1e-9?'Failed':'Approved',reviewer:u.id,reviewed:day,reason:required(a.note)})
 }],
 'Inspect quality sample':[supply,({db,a,day,add,find,rows})=>{
   const b=get(db.batches,a.batch)
   ensure(b.shop+b.depot>0&&!b.recall,'Select a stocked non-recalled batch.')
   ensure(!rows('qualityCase').some(x=>x.batch===b.id&&!['Closed','Passed'].includes(x.status)),'Resolve open quality case first.')
   const result=sample(a,b)
   const method=choice(a.method,['Visual','Instrument'])
   const calibration=method==='Instrument'?currentCalibration(db,find('qualityInstrument',a.instrument).id,day):null
   ensure(method==='Visual'||calibration,'Use currently approved calibration evidence.')
   const failed=result.defects>result.limit
   const r=add('qualityCase',{batch:b.id,...result,method,calibration:calibration?.id||'',status:failed?'Hold':'Pending pass',note:required(a.note),tests:[]},'QUALC')
   if(!b.qualityHold){b.qualityHold=r.id;r.ownedHold=true}
   return r
 }],
 'Review passed quality sample':[[],({a,u,day,find,db})=>{
   const r=find('qualityCase')
   ensure(r.status==='Pending pass'&&r.user!==u.id,'Independent sample review required.')
   const status=choice(a.decision,['Passed','Hold'])
   if(status==='Hold'){
      const b=get(db.batches,r.batch)
      r.status='Hold'
      if(!b.qualityHold){b.qualityHold=r.id;r.ownedHold=true}
   } else {
      const b=get(db.batches,r.batch)
      if(r.method==='Instrument'){const instrument=find('calibrationReview',r.calibration).instrument;ensure(currentCalibration(db,instrument,day)?.id===r.calibration,'Calibration evidence changed; hold and retest.')}
      r.status='Passed'
      if(r.ownedHold&&b.qualityHold===r.id){delete b.qualityHold;r.released=day}
   }
   r.reviewer=u.id;r.reviewed=day;r.reviewNote=required(a.note)
   return r
 }],
 'Record corrective action':[supply,({a,day,find,u})=>{
   const r=find('qualityCase')
   ensure(['Hold','Retest failed'].includes(r.status),'Resolve an open failed inspection.')
   r.actions??=[]
   r.actions.push({cause:required(a.cause),action:required(a.action),note:required(a.note),user:u.id,day})
   r.status='Awaiting retest'
   return r
 }],
 'Submit quality retest':[supply,({a,db,day,find,u})=>{
   const r=find('qualityCase'),b=get(db.batches,r.batch)
   ensure(r.status==='Awaiting retest'&&b.qualityHold,'Submit corrective action and preserve stock hold.')
   const units=amount(a.units,1,Math.max(1,b.shop+b.depot)),defects=amount(a.defects,0,units)
   let calibration=''
   if(r.method==='Instrument'){
      const instrument=find('calibrationReview',r.calibration).instrument,valid=currentCalibration(db,instrument,day)
      ensure(valid,'Instrument calibration expired or failed.');calibration=valid.id
   }
   r.tests.push({units,defects,limit:r.limit,calibration,user:u.id,day,note:required(a.note)})
   ensure(units>=r.units,'Retest sample may not be smaller than original sample.')
   r.status='Retest pending';return r
 }],
 'Review quality retest':[[],({a,db,day,u,find})=>{
   const r=find('qualityCase'),b=get(db.batches,r.batch),test=r.tests.at(-1)
   ensure(r.status==='Retest pending'&&r.user!==u.id&&test.user!==u.id&&r.actions.at(-1).user!==u.id,'Independent corrective action retest review required.')
   const decision=choice(a.decision,['Accept','Reject'])
   const passed=decision==='Accept'&&test.defects<=test.limit
   if(passed&&r.method==='Instrument'){const instrument=find('calibrationReview',test.calibration).instrument;ensure(currentCalibration(db,instrument,day)?.id===test.calibration,'Retest calibration changed. Reject and retest.')}
   Object.assign(test,{reviewer:u.id,reviewed:day,decision:passed?'Passed':'Failed',reason:required(a.note)})
   r.status=passed?'Closed':'Retest failed'
   if(passed&&r.ownedHold&&b.qualityHold===r.id){delete b.qualityHold;r.released=day}
   return r
 }],
}
