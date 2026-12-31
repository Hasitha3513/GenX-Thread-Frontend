import { records, choice, ensure, get, required, date, selling } from '../suite/core.js'
const topics=['Orders','Service','Marketing'],langs=['English','සිංහල','தமிழ்'],channels=['SMS','WhatsApp','Email']
const codeOf=x=>required(x).toUpperCase()
const bodyOf=raw=>{
 const text=required(raw)
 ensure(text.length<=1000,'Template limit is 1000 characters.')
 const removed=text.replace(/\{\{(customer|reference)\}\}/g,'')
 ensure(!/[{}]/.test(removed),'Use only {{customer}} and {{reference}} placeholders.')
 return text
}
export function activeTemplates(db,day){
 const candidates=records(db,'messageTemplate').filter(r=>['Approved','Retired'].includes(r.status)&&r.from<=day)
 return candidates.filter(r=>r.status==='Approved'&&!candidates.some(x=>x.code===r.code&&x.language===r.language&&x.channel===r.channel&&x.topic===r.topic&&x.version>r.version))
}
export function renderedTemplate(db,template,party,topic,reference,day,preference){
 const r=get(activeTemplates(db,day),template),customer=get(db.customers,party)
 ensure(r.topic===topic&&r.language===preference.language&&r.channel===preference.channel,'Approved template does not match current consent language/channel/topic.')
 return {template:r.id,templateVersion:r.version,note:bodyOf(r.body).replace(/\{\{(customer|reference)\}\}/g,(_,key)=>key==='customer'?customer.name:reference)}
}
export const communicationControls={
 'Propose message template':[selling,({a,day,rows,add})=>{
  const code=codeOf(a.code),topic=choice(a.topic,topics),language=choice(a.language,langs),channel=choice(a.channel,channels)
  const siblings=rows('messageTemplate').filter(r=>r.code===code&&r.topic===topic&&r.channel===channel&&r.language===language)
  ensure(!siblings.some(r=>r.status==='Pending'),'Review existing template revision first.')
  const from=date(a.from,day)
  ensure(!siblings.some(r=>r.status==='Approved'&&r.from>=from),'New effective date must follow approved version.')
  const version=Math.max(0,...siblings.map(r=>r.version))+1
  return add('messageTemplate',{code,topic,language,channel,from,version,body:bodyOf(a.body),note:required(a.note),status:'Pending'},'TMPL')
 }],
 'Review message template':[[],({a,u,day,find,rows})=>{
  const r=find('messageTemplate')
  ensure(r.status==='Pending'&&r.user!==u.id,'Independent template review required.')
  const status=choice(a.decision,['Approved','Rejected'])
  if(status==='Approved')ensure(r.from>=day&&!rows('messageTemplate').some(x=>x!==r&&[x.code,x.topic,x.language,x.channel].join('|')===[r.code,r.topic,r.language,r.channel].join('|')&&x.status==='Approved'&&x.from>=r.from),'Template effective date changed.')
  return Object.assign(r,{status,reviewer:u.id,reviewed:day,reason:required(a.note)})
 }],
 'Retire message template':[[],({a,u,day,find})=>{
  const r=find('messageTemplate')
  ensure(r.status==='Approved'&&r.user!==u.id,'Independent retirement of approved template required.')
  return Object.assign(r,{status:'Retired',retired:day,retiredBy:u.id,retirement:required(a.note)})
 }],
 'Propose knowledge article':[selling,({a,find,rows,add})=>{
  const ticket=find('ticket',a.ticket)
  ensure(ticket.status==='Resolved','Select a resolved support ticket.')
  const code=codeOf(a.code),title=required(a.title),body=required(a.body)
  ensure(title.length<=100&&body.length<=1500,'Article text too long.')
  ensure(!/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b|\b\d{7,}\b/i.test(title+' '+body),'Remove email addresses or long numeric identifiers from article.')
  const prior=rows('knowledgeArticle').filter(r=>r.code===code)
  ensure(!prior.some(r=>r.status==='Pending'),'Review current article revision.')
  return add('knowledgeArticle',{code,ticket:ticket.id,title,body,version:Math.max(0,...prior.map(r=>r.version))+1,note:required(a.note),status:'Pending'},'KB')
 }],
 'Review knowledge article':[[],({a,u,day,find,rows})=>{
  const r=find('knowledgeArticle')
  ensure(r.status==='Pending'&&r.user!==u.id&&find('ticket',r.ticket).status==='Resolved','Independent resolved-ticket review required.')
  const status=choice(a.decision,['Published','Rejected']),reason=required(a.note)
  if(status==='Published'){
   for(const old of rows('knowledgeArticle').filter(x=>x.code===r.code&&x.status==='Published'))old.status='Superseded'
  }
  return Object.assign(r,{status,reviewer:u.id,reviewed:day,reason})
 }],
}
