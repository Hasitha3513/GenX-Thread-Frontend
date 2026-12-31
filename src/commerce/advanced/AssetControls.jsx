import React from 'react'
import { Act, Table, useApp, records, num, select, when, money } from '../suite/kit'
const txt=(key,title)=>[key,title,'text','',{maxLength:150}]
const note=txt('note','Fictional evidence / reason')
const method=['method','Manual payment method',['Cash','Bank transfer']]
const review=[['decision','Independent decision',['Approved','Rejected']],note]
export default function AssetControls(){
 const {db,user}=useApp(),assets=records(db,'asset').filter(x=>!x.disposed)
 const acq=records(db,'assetCapitalization'),custody=records(db,'assetCustody'),verify=records(db,'assetVerification'),disposals=records(db,'assetDisposal')
 const asset=select('asset','Active asset',assets,x=>(x.tag||x.id)+' · '+x.name)
 const decision=(r,op)=>r.status==='Pending'&&r.user!==user.id&&<Act op={op} params={{id:r.id}} fields={review}/>
 const post=(r,op)=>r.status==='Approved'&&r.user===user.id&&<Act op={op} params={{id:r.id}} fields={[note]}/>
 return <details className="panel" open>
 <summary>Managed fixed-asset lifecycle</summary>
 <p>Independent manual acquisition and disposal posting into local books, custody transfer, physical verification and missing-asset review. No external bank transfer. Existing quick asset registration remains available.</p>
 <div className="row wrap">
 <Act op="Propose capitalization" primary wide fields={[txt('tag','Asset tag'),txt('name','Asset name'),['category','Class',['Vehicle','Equipment','Furniture','Other']],num('price','Purchase cost',1,1),num('direct','Direct capitalizable costs',0),num('discount','Discount',0),num('residual','Residual floor',0),num('months','Useful life months',60,1,600),method,txt('reference','Acquisition reference'),note]}/>
 <Act op="Request asset custody" disabled={!assets.length} fields={[asset,txt('custodian','Custodian demo code'),txt('location','New location'),note]}/>
 <Act op="Submit asset verification" disabled={!assets.length} fields={[asset,when('observed','Count date'),['condition','Observed condition',['Found','Damaged','Missing']],txt('location','Observed location'),note]}/>
 <Act op="Propose asset disposal" disabled={!assets.length} fields={[asset,['disposition','Disposition',['Sale','Retire','Missing write-off']],num('proceeds','Confirmed proceeds (LKR)',0),method,note]}/>
 </div>
 <Table headers="Acquisition|Tag|Name|Basis|Residual|Status|Asset" rows={acq.map(x=>[x.id,x.tag,x.name,money(x.value),money(x.residual),x.status,x.asset||'—'])} actions={([id])=>{const r=acq.find(x=>x.id===id);return <>{decision(r,'Review capitalization')}{post(r,'Record capitalization')}</>}}/>
 <Table headers="Custody|Asset|From|To|Location|Status" rows={custody.map(x=>[x.id,x.asset,x.priorCustodian||'Unassigned',x.custodian,x.location,x.status])} actions={([id])=>decision(custody.find(x=>x.id===id),'Review asset custody')}/>
 <Table headers="Verification|Asset|Date|Observed condition|Location|Status" rows={verify.map(x=>[x.id,x.asset,x.observed,x.condition,x.location,x.status])} actions={([id])=>decision(verify.find(x=>x.id===id),'Review asset verification')}/>
 <Table headers="Disposal|Asset|Method|Carrying value|Proceeds|Gain / loss|Status" rows={disposals.map(x=>[x.id,x.asset,x.disposition,money(x.carrying),money(x.proceeds),money(x.proceeds-x.carrying),x.status])} actions={([id])=>{const r=disposals.find(x=>x.id===id);return <>{decision(r,'Review asset disposal')}{post(r,'Record asset disposal')}{['Pending','Approved'].includes(r.status)&&r.user!==user.id&&<Act op="Cancel asset disposal" params={{id}} fields={[note]}/>}</>}}/>
 </details>
}
