import React from 'react'
import { Actions, Entry, Act, Table, txt, when, select, party, useApp, records, dateKey } from './Board'
import { activeTemplates } from './communicationControls.js'
const note=txt('note','Fictional evidence / reason')
export function MessageTemplates(){
 const {db,user,show}=useApp(),rows=records(db,'messageTemplate'),active=activeTemplates(db,dateKey())
 return <>
 <p>Approved versioned templates use the customer's current topic consent, language and selected channel. Preview and queue locally only. Allowed placeholders: {'{{customer}}'} and {'{{reference}}'}.</p>
 <Actions><Entry op="Propose message template" wide fields={[txt('code','Template code'),['topic','Topic',['Orders','Service','Marketing']],['language','Language',['English','සිංහල','தமிழ்']],['channel','Channel',['SMS','WhatsApp','Email']],when('from','Effective date'),['body','Template text','textarea'],note]}/>
 <Act op="Queue message" title="Queue approved template" disabled={!active.length} fields={[party(db),['topic','Topic',['Orders','Service','Marketing']],select('template','Template',active,x=>x.code+' · v'+x.version+' · '+x.topic+' · '+x.language+' · '+x.channel),txt('reference','Event reference')]}>Queue approved template</Act></Actions>
 <Table headers="Template|Code|Version|Language|Channel|Topic|Effective|Status" rows={rows.map(r=>[r.id,r.code,r.version,r.language,r.channel,r.topic,r.from,r.status])} actions={([id])=>{const r=rows.find(x=>x.id===id);return <><button className="btn" onClick={()=>show('Template preview',<p>{r.body.replace(/\{\{customer\}\}/g,'Demo customer').replace(/\{\{reference\}\}/g,'DEMO-001')}</p>)}>Preview</button>{user.role==='Manager'&&r.user!==user.id&&r.status==='Pending'&&<Act op="Review message template" params={{id}} fields={[[ 'decision','Decision',['Approved','Rejected']],note]}/>}
 {user.role==='Manager'&&r.user!==user.id&&r.status==='Approved'&&<Act op="Retire message template" params={{id}} fields={[note]}/>}</>}}/>
 </>
}
export function KnowledgeArticles(){
 const {db,user,show}=useApp(),rows=records(db,'knowledgeArticle'),resolved=records(db,'ticket').filter(r=>r.status==='Resolved')
 return <>
 <p>Write reusable, redacted troubleshooting guidance from a resolved ticket. Never copy customer identity, contacts or confidential case details. Only independently approved articles are published internally.</p>
 <Entry op="Propose knowledge article" disabled={!resolved.length} wide fields={[select('ticket','Resolved support ticket',resolved),txt('code','Article code'),txt('title','Title'),['body','Redacted guidance','textarea'],note]}/>
 <Table headers="Article|Code|Version|Title|Status" rows={rows.map(r=>[r.id,r.code,r.version,r.title,r.status])} actions={([id])=>{const r=rows.find(x=>x.id===id);return <>{(r.status==='Published'||r.user===user.id||user.role==='Manager')&&<button className="btn" onClick={()=>show(r.title,<p>{r.body}</p>)}>Read guidance</button>}{user.role==='Manager'&&r.user!==user.id&&r.status==='Pending'&&<Act op="Review knowledge article" params={{id}} fields={[[ 'decision','Decision',['Published','Rejected']],note]}/>}</>}}/>
 </>
}
