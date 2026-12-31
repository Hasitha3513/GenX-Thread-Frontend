import { approvedBin, occupiedUnits, checkBinCapacity } from '../../domain/rules/warehouseBins.js'
import { amount, choice, ensure, get, required, records, supply } from '../suite/core.js'

export function locateManagedLot(db,lot,code,user,note,release=false) {
  const bin=approvedBin(db,code)
  const registered=records(db,'warehouseBin')
  if(registered.some(r=>r.code===code) || registered.some(r=>r.status==='Approved')){
    ensure(bin,'Choose an independently approved warehouse bin.')
  }
  ensure(lot.binPurpose!=='Quarantine' || bin?.purpose==='Quarantine' || (release && user.role==='Manager' && !!required(note)),'Quarantine bin release requires a manager and reason.')
  if(bin){
    checkBinCapacity(db,code,lot.depot,lot.id)
    ensure(bin.purpose!=='Quarantine' || !lot.shop,'Quarantine placement requires the lot to be entirely in the depot.')
  }
  lot.bin=code
  if(bin) lot.binPurpose=bin.purpose
  else delete lot.binPurpose
  return lot
}
export const warehouseActions={
  'Propose warehouse bin':[supply,({db,a,add,rows})=>{
    const code=required(a.code).toUpperCase()
    ensure(!rows('warehouseBin').some(r=>r.code===code && r.status!=='Rejected'),'Bin code already exists for this site.')
    const capacity=amount(a.capacity,1,999999), purpose=choice(a.purpose,['Storage','Quarantine'])
    ensure(occupiedUnits(db,code)<=capacity,'Existing stock exceeds the proposed capacity.')
    ensure(purpose!=='Quarantine' || !db.batches.some(l=>l.bin===code && l.shop),'Existing shop stock prevents quarantine conversion.')
    return add('warehouseBin',{code,zone:required(a.zone),capacity,purpose,status:'Pending',note:required(a.note)},'BIN')
  }],
  'Review warehouse bin':[[],({db,a,find,day,u})=>{
    const r=find('warehouseBin')
    ensure(r.status==='Pending' && r.user!==u.id,'Independent warehouse bin review required.')
    const status=choice(a.decision,['Approved','Rejected'])
    if(status==='Approved'){
      ensure(occupiedUnits(db,r.code)<=r.capacity,'Existing stock exceeds proposed capacity.')
      ensure(r.purpose!=='Quarantine' || !db.batches.some(l=>l.bin===r.code && l.shop),'Existing shop stock prevents quarantine conversion.')
      for(const lot of db.batches.filter(l=>l.bin===r.code))lot.binPurpose=r.purpose
    }
    return Object.assign(r,{status,reviewed:day,reviewer:u.id,reason:required(a.note)})
  }],
  'Release bin quarantine':[[],({db,a,day,add,u})=>{
    const lot=get(db.batches,a.id),code=required(a.bin).toUpperCase()
    ensure(lot.binPurpose==='Quarantine' && approvedBin(db,code)?.purpose==='Storage','Choose a quarantined lot and an approved storage bin.')
    const prior=lot.bin,note=required(a.note)
    locateManagedLot(db,lot,code,u,note,true)
    return add('binRelease',{lot:lot.id,from:prior,to:code,note,released:day},'BINREL')
  }],
}
