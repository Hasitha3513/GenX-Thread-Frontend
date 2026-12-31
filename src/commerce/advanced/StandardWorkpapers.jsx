import { followUps } from '../../domain/operations/followUp.ts'
import { operationName } from '../../domain/operations/registry.ts'
import React, { useState } from 'react'
import { useApp, records, Act, Desk, Table, Metrics, Field } from '../suite/kit'
import { canScenario, definitions, sourceRows } from '../../domain/standards/scenarios.ts'
import './board.css'
const fields=(definition,db,values={})=>definition.fields.map(f=>{
  const value=values[f.key]??''
  if(f.kind==='source')return [f.key,f.label,[['','Select source'],...sourceRows(db,f.source).map(x=>[x.id,[x.name||x.brand||x.code,x.id].filter(Boolean).join(' · ')])],value]
  if(f.kind==='choice')return [f.key,f.label,[['','Select option'],...f.options],value]
  if(f.kind==='number')return [f.key,f.label,'number',value,{min:f.min,max:f.max,step:'any'}]
  return [f.key,f.label,f.kind==='date'?'date':'text',value,{maxLength:150}]
})
const note=(key='note',label='Fictional evidence / review reason')=>[key,label,'text','',{maxLength:150}]
function Details({row,definition}){
  return <div className="stack">
    <p>{definition.note}</p>
    <Table headers="Input|Value" rows={definition.fields.map(x=>[x.label,String(row.values[x.key])])}/>
    <Table headers="Calculated result|Value" rows={row.results.map(x=>[x.label,String(x.value)])}/>
    <Table headers="Version|Transition|User|Date|Evidence" rows={row.history.map(x=>[x.version,x.event,x.user,x.date,x.note||'—'])}/>
    <details><summary>Submitted and revised snapshots</summary>{row.history.map(x=><section key={x.version}><h4>{x.version} · {x.event}</h4><Table headers="Input|Value" rows={definition.fields.map(f=>[f.label,String(x.values[f.key])])}/><Table headers="Result|Value" rows={x.results.map(r=>[r.label,String(r.value)])}/></section>)}</details>
  </div>
}
export default function StandardWorkpapers({embedded=false}){
  const {db,user,show}=useApp()
  const visible=definitions.filter(x=>canScenario(user.role,x))
  const groups=[...new Set(visible.map(x=>x.group))]
  const [group,setGroup]=useState('')
  const [id,setId]=useState('')
  const [filter,setFilter]=useState('All')
  const options=visible.filter(x=>!group||x.group===group)
  const definition=options.find(x=>x.id===id)||options[0]
  if(!definition)return <p>No workpapers for this role.</p>
  const all=records(db,'standardScenario').filter(r=>visible.some(d=>d.id===r.requirement))
  const rows=all.filter(r=>r.requirement===definition.id&&(filter==='All'||r.status===filter))
  const actions=([id])=>{
    const follow=followUps.find(x=>x.id===definition.id)
    const r=rows.find(x=>x.id===id), own=r.user===user.id, params={id,version:r.version}
    const action=follow&&records(db,'control').find(t=>t.values.paper===id&&['Pending','Approved','Closed'].includes(t.status))
    return <div className="row wrap">
      {follow&&['Approved','Archived'].includes(r.status)&&(action?<span>{action.id} · {action.status} · {action.values.due}</span>:
      <Act op={operationName(follow,'Submit')} info={<p>{follow.explain} You own this action after independent approval. Track it in Operations controls.</p>} params={{paper:r.id}} fields={[
        ['reference','Unique action reference','text','',{maxLength:48}],
        ['due','Completion due','date'],
        ['task','Next action','text','',{maxLength:140}],
        ...follow.fields.filter(f=>f.options).map(f=>[f.key,f.label,[['','Choose'],...f.options]]),note()
      ]}>Request follow-up</Act>)}
      <button type="button" className="btn" onClick={()=>show(r.id+' · '+definition.name,<Details row={r} definition={definition}/>,true)}>Details</button>
      {own&&['Draft','Returned'].includes(r.status)&&<><Act op="Revise workpaper" params={params} fields={[...fields(definition,db,r.values),note('revisionNote','Revision reason')]} wide/><Act op="Cancel workpaper" params={params} fields={[note()]}/></>}
      {own&&r.status==='Draft'&&<Act op="Submit workpaper" params={params} fields={[note()]}/>}
      {!own&&r.status==='Pending'&&<Act op="Review workpaper" params={params} fields={[[ 'decision','Decision',['Approved','Returned','Rejected']],note()]}/>}
      {own&&r.status==='Approved'&&<Act op="Archive workpaper" params={params} fields={[note('note','Completion evidence')]}/>}
    </div>
  }
  const content=<div className="stack workboard">
    <p>Planning, reconciliation and review workpapers against the ERP Standard. Use fictional evidence only. Approval here does not grant access, post a transaction, alter stock or payroll, or contact a third party.</p>
    <Metrics items={[[ 'Available workpapers',visible.length],[ 'Awaiting independent review',all.filter(x=>x.status==='Pending').length],[ 'Approved or archived',all.filter(x=>['Approved','Archived'].includes(x.status)).length]]}/>
    <div className="row wrap">
      <Field title="Module" aria-label="Module" value={group} onChange={e=>{setGroup(e.target.value);setId('')}} options={[[ '', 'All permitted modules'],...groups]}/>
      <Field title="Workflow" aria-label="Workflow" value={definition.id} onChange={e=>setId(e.target.value)} options={options.map(x=>[x.id,x.id+' · '+x.name])}/>
      <Field title="Status" aria-label="Status" value={filter} onChange={e=>setFilter(e.target.value)} options={['All','Draft','Pending','Approved','Returned','Rejected','Archived','Cancelled']}/>
    </div>
    <div className="intro"><h2>{definition.name}</h2><p>{definition.note}</p></div>
    <div className="row wrap"><Act op="Create workpaper" primary params={{requirement:definition.id}} fields={fields(definition,db)} wide/></div>
    <Table headers="Workpaper|Reference|Date|Status|Version|Calculated result" rows={rows.map(r=>[r.id,r.values.reference,r.date,r.status,r.version,r.results.map(x=>x.label+': '+x.value).join(' · ')])} actions={actions}/>
  </div>
  return embedded?content:<Desk title="ERP standards workpapers" note="Typed scenario calculations, independent review and immutable revision history">{content}</Desk>
}
