import React from 'react'
import { Actions, Entry, Act, Table, select, num, txt, when, useApp, records, dateKey } from './Board'
import { currentCalibration } from './qualityControls.js'
const n=txt('note','Fictional evidence / reason')
const measure=(key,title)=>[key,title,'number','',{min:-1e9,max:1e9,step:'any'}]
export default function QualityControls(){
 const {db,user,show}=useApp(),cases=records(db,'qualityCase'),instruments=records(db,'qualityInstrument'),calibrations=records(db,'calibrationReview')
 const manager=user.role==='Manager'
 return <>
 <p>Sampling and corrective-action controls use real local batch holds; rejected retests cannot release stock. Instrument checks use independently reviewed manual calibration evidence only, not a certified measurement service.</p>
 <Actions>
 <Entry op="Register inspection instrument" fields={[txt('code','Instrument tag'),txt('name','Instrument label'),txt('unit','Measurement unit'),['tolerance','Maximum absolute error','number','',{min:0,step:'any'}],n]}/>
 <Entry op="Submit calibration evidence" disabled={!instruments.length} fields={[select('instrument','Instrument',instruments,x=>x.code+' · '+x.name),when('on','Calibrated on'),when('due','Valid through',dateKey(30)),measure('expected','Reference value'),measure('observed','Observed value'),n]}/>
 </Actions>
 <Table headers="Instrument|Name|Unit|Tolerance|Status" rows={instruments.map(x=>[x.code,x.name,x.unit,x.tolerance,currentCalibration(db,x.id,dateKey())?'Current':'Unverified / expired'])}/>
 <Table headers="Calibration|Instrument|On|Due|Absolute error|Tolerance|Status" rows={calibrations.map(x=>[x.id,x.instrument,x.on,x.due,Number(x.error.toFixed(6)),x.tolerance,x.status])} actions={([id])=>{const r=calibrations.find(x=>x.id===id);return manager&&r.status==='Pending'&&r.user!==user.id&&<Act op="Review calibration evidence" params={{id}} fields={[[ 'decision','Decision',['Accept','Reject']],n]}/>}}/>
 <Actions><Entry op="Inspect quality sample" disabled={!db.batches.some(b=>b.shop+b.depot>0&&!b.recall)} fields={[select('batch','Batch',db.batches.filter(b=>b.shop+b.depot>0&&!b.recall),b=>b.id+' · '+b.sku),num('units','Sample units',1,1),num('defects','Defective units',0),num('limit','Accepted defect count',0),['method','Method',['Visual','Instrument']],['instrument','Instrument (if used)',[['','None'],...instruments.map(x=>[x.id,x.code])],'',{optional:true}],n]}/></Actions>
 <Table headers="Case|Batch|Sample|Defects|Limit|Status|Retests" rows={cases.map(x=>[x.id,x.batch,x.units,x.defects,x.limit,x.status,x.tests.length])} actions={([id])=>{const r=cases.find(x=>x.id===id);return <>
 <button className="btn" onClick={()=>show('Quality evidence '+id,<><Table headers="Cause|Action|Evidence" rows={(r.actions||[]).map(x=>[x.cause,x.action,x.note])}/><Table headers="Retest units|Defects|Limit|Result|Evidence" rows={r.tests.map(x=>[x.units,x.defects,x.limit,x.decision||'Pending',x.note])}/></>,true)}>Evidence</button>
 {manager&&r.status==='Pending pass'&&r.user!==user.id&&<Act op="Review passed quality sample" params={{id}} fields={[[ 'decision','Decision',['Passed','Hold']],n]}/>}
 {['Hold','Retest failed'].includes(r.status)&&<Act op="Record corrective action" params={{id}} fields={[txt('cause','Root cause'),txt('action','Corrective action'),n]}/>}
 {r.status==='Awaiting retest'&&<Act op="Submit quality retest" params={{id}} fields={[num('units','Retest units',r.units,r.units),num('defects','Defective units',0),n]}/>}
 {manager&&r.status==='Retest pending'&&r.user!==user.id&&r.tests.at(-1).user!==user.id&&<Act op="Review quality retest" params={{id}} fields={[[ 'decision','Decision',['Accept','Reject']],n]}/>}
 </>}}/>
 </>
}
