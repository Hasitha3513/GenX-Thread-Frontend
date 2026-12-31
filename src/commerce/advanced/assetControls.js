import { amount, choice, date, ensure, required, total, records, finance } from '../suite/core.js'
export const carrying=(db,asset)=>asset.value-total(records(db,'depreciation').filter(r=>r.asset===asset.id),'amount')
const version=asset=>asset.lifecycleVersion||0
const active=asset=>ensure(!asset.disposed,'Asset has already been disposed.')
const independent=(r,u)=>ensure(r.status==='Pending'&&r.user!==u.id,'Independent pending asset review required.')
const release=(r,u)=>ensure(r.status==='Approved'&&r.user===u.id&&r.reviewer!==u.id,'Original maker must record the independently approved asset action.')
const approve=(r,u,a,day)=>{independent(r,u);return Object.assign(r,{status:choice(a.decision,['Approved','Rejected']),reviewer:u.id,reviewed:day,reviewNote:required(a.note)})}
const openDisposal=(db,id)=>records(db,'assetDisposal').some(r=>r.asset===id&&['Pending','Approved'].includes(r.status))
export const assetControls={
 'Propose capitalization':[finance,({a,add,rows})=>{
  const tag=required(a.tag).toUpperCase(),price=amount(a.price,1),direct=amount(a.direct,0),discount=amount(a.discount,0,price),value=price+direct-discount
  ensure(value>0&&value<=1e10,'Capitalization basis invalid.')
  ensure(!rows('asset').some(x=>x.tag===tag)&&!rows('assetCapitalization').some(x=>x.tag===tag&&x.status!=='Rejected'),'Asset tag already assigned or reserved.')
  const ref=required(a.reference).toUpperCase()
  ensure(!rows('assetCapitalization').some(r=>r.reference===ref),'Acquisition reference already exists.')
  return add('assetCapitalization',{tag,name:required(a.name),category:choice(a.category,['Vehicle','Equipment','Furniture','Other']),price,direct,discount,value,residual:amount(a.residual,0,value-1),months:amount(a.months,1,600),method:choice(a.method,['Cash','Bank transfer']),reference:ref,note:required(a.note),status:'Pending'},'ACAP')
 }],
 'Review capitalization':[finance,({a,u,day,find,rows})=>{
  const r=find('assetCapitalization')
  if(a.decision==='Approved')ensure(!rows('asset').some(x=>x.tag===r.tag),'Asset tag already assigned.')
  return approve(r,u,a,day)
 }],
 'Record capitalization':[finance,({a,u,day,find,rows,add,cash})=>{
  const r=find('assetCapitalization');release(r,u)
  ensure(!rows('asset').some(x=>x.tag===r.tag),'Asset tag already assigned.')
  const evidence=required(a.note)
  const asset=add('asset',{tag:r.tag,name:r.name,category:r.category,value:r.value,months:r.months,residual:r.residual,source:r.id,lifecycleVersion:1,verification:'Unverified'},'FA')
  cash(-r.value,'Asset',asset.id,r.method,r.reference+' · '+evidence)
  return Object.assign(r,{status:'Posted',asset:asset.id,posted:day,evidence})
 }],
 'Request asset custody':[finance,({a,find,db,rows,add})=>{
  const asset=find('asset',a.asset);active(asset)
  ensure(asset.verification!=='Missing','Independently verify the asset is found before transferring custody.')
  ensure(!openDisposal(db,asset.id)&&!rows('assetCustody').some(x=>x.asset===asset.id&&x.status==='Pending'),'Open disposal or custody request.')
  return add('assetCustody',{asset:asset.id,version:version(asset),priorCustodian:asset.custodian||'',priorLocation:asset.location||'',custodian:required(a.custodian),location:required(a.location),note:required(a.note),status:'Pending'},'ACUST')
 }],
 'Review asset custody':[finance,({a,u,day,find,db})=>{
  const r=find('assetCustody'),asset=find('asset',r.asset);independent(r,u)
  if(a.decision==='Approved'){
    active(asset);ensure(asset.verification!=='Missing'&&!openDisposal(db,asset.id)&&version(asset)===r.version,'Asset custody changed. Resubmit.')
    Object.assign(asset,{custodian:r.custodian,location:r.location,lifecycleVersion:version(asset)+1,verification:'Unverified'})
  }
  return approve(r,u,a,day)
 }],
 'Submit asset verification':[finance,({a,day,find,rows,db,add})=>{
  const asset=find('asset',a.asset);active(asset)
  ensure(!openDisposal(db,asset.id)&&!rows('assetVerification').some(r=>r.asset===asset.id&&r.status==='Pending'),'Resolve previous verification or disposal first.')
  return add('assetVerification',{asset:asset.id,version:version(asset),observed:date(a.observed,'1900-01-01',day),condition:choice(a.condition,['Found','Damaged','Missing']),location:required(a.location),note:required(a.note),status:'Pending'},'AVER')
 }],
 'Review asset verification':[finance,({a,u,day,db,find})=>{
  const r=find('assetVerification'),asset=find('asset',r.asset);independent(r,u)
  if(a.decision==='Approved'){
    active(asset);ensure(!openDisposal(db,asset.id)&&version(asset)===r.version,'Asset changed since verification.')
    Object.assign(asset,{verification:r.condition,verifiedOn:r.observed,verifiedLocation:r.location,lifecycleVersion:version(asset)+1})
  }
  return approve(r,u,a,day)
 }],
 'Propose asset disposal':[finance,({a,find,rows,db,add})=>{
  const asset=find('asset',a.asset);active(asset)
  ensure(!openDisposal(db,asset.id)&&!rows('assetCustody').some(x=>x.asset===asset.id&&x.status==='Pending')&&!rows('assetVerification').some(x=>x.asset===asset.id&&x.status==='Pending'),'Resolve open disposal, custody or verification first.')
  const disposition=choice(a.disposition,['Sale','Retire','Missing write-off']),proceeds=amount(a.proceeds,0)
  ensure((disposition==='Sale'&&proceeds>0)||(disposition!=='Sale'&&proceeds===0),'Sale requires positive proceeds; retirement/write-off uses zero.')
  ensure(disposition!=='Missing write-off'||asset.verification==='Missing','Independently verify missing assets before write-off.')
  ensure(asset.verification!=='Missing'||disposition==='Missing write-off','Missing asset must be independently written off.')
  return add('assetDisposal',{asset:asset.id,version:version(asset),disposition,proceeds,cost:asset.value,carrying:carrying(db,asset),method:choice(a.method,['Cash','Bank transfer']),note:required(a.note),status:'Pending'},'ADISP')
 }],
 'Review asset disposal':[finance,({a,u,day,find,db})=>{
  const r=find('assetDisposal'),asset=find('asset',r.asset);independent(r,u)
  if(a.decision==='Approved'){active(asset);ensure(version(asset)===r.version&&carrying(db,asset)===r.carrying,'Asset value or state changed. Resubmit.')}
  return approve(r,u,a,day)
 }],
 'Record asset disposal':[finance,({a,u,day,find,db,cash})=>{
  const r=find('assetDisposal'),asset=find('asset',r.asset);release(r,u);active(asset)
  ensure(version(asset)===r.version&&carrying(db,asset)===r.carrying,'Asset value or state changed. Resubmit.')
  const evidence=required(a.note)
  if(r.proceeds)cash(r.proceeds,'Asset disposal',r.id,r.method,evidence)
  Object.assign(asset,{disposed:day,disposal:r.id,lifecycleVersion:version(asset)+1})
  return Object.assign(r,{status:'Posted',posted:day,evidence,accumulated:r.cost-r.carrying,gain:r.proceeds-r.carrying})
 }],
 'Cancel asset disposal':[finance,({a,u,day,find})=>{
  const r=find('assetDisposal')
  ensure(['Pending','Approved'].includes(r.status)&&r.user!==u.id,'Independent reviewer must cancel the open disposal.')
  return Object.assign(r,{status:'Cancelled',cancelled:day,cancelledBy:u.id,cancellation:required(a.note)})
 }],
}
