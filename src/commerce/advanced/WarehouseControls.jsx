import React from 'react'
import { Actions, Entry, Act, Table, select, num, txt, useApp, records } from './Board'
import { occupiedUnits } from '../../domain/rules/warehouseBins.js'
export function WarehouseBins() {
  const {db,user}=useApp()
  const rows=records(db,'warehouseBin'), active=rows.filter(r=>r.status==='Approved'), normal=rows.filter(r=>r.status==='Approved'&&r.purpose==='Storage')
  const quarantined=db.batches.filter(b=>b.binPurpose==='Quarantine' && b.depot>0)
  return <>
    <Actions><Entry op="Propose warehouse bin" fields={[txt('code','Unique bin code'),txt('zone','Zone'),num('capacity','Maximum depot units',1,1,999999),['purpose','Purpose',['Storage','Quarantine']],txt('note','Layout and capacity evidence')]} />{active.length>0 && <Entry op="Locate lot" disabled={!db.batches.some(b=>b.depot>0)} fields={[select('id','Depot lot',db.batches.filter(b=>b.depot>0),b=>b.code+' · '+b.sku),['bin','Approved warehouse bin',active.map(r=>[r.code,r.code+' · '+r.zone+' · '+r.purpose])]]} />}</Actions>
    <p>New assignments use approved bins once the branch has an approved layout. Existing unassigned stock remains visible and can be located. Capacity is measured in tyre units; quarantine bins cannot supply normal sales or picks.</p>
    <Table headers="Bin reference|Code|Zone|Purpose|Unit capacity|Occupied|Status" rows={rows.map(r=>[r.id,r.code,r.zone,r.purpose,r.capacity,occupiedUnits(db,r.code),r.status])} actions={([id])=>{
      const r=rows.find(x=>x.id===id && x.status==='Pending')
      return r && user.role==='Manager' && r.user!==user.id && <Act op="Review warehouse bin" params={{id:r.id}} fields={[[ 'decision','Decision',['Approved','Rejected']],txt('note','Independent capacity review')]} />
    }}/>
    <Table headers="Lot|Tyre|Bin|Depot units|Quality or recall hold" rows={quarantined.map(b=>[b.id,b.sku,b.bin,b.depot,b.qualityHold||b.recall?'Yes':'No'])} actions={([id])=>user.role==='Manager' && <Act op="Release bin quarantine" params={{id}} disabled={!normal.length} fields={[select('bin','Approved storage bin',normal.map(r=>({...r,id:r.code})),r=>r.code+' · '+r.zone),txt('note','Independent release evidence')]} />}/>
  </>
}
