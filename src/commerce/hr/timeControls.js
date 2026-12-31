import { amount, choice, date, ensure, get, required } from '../suite/core.js'
import { people, peopleFinance, onStaff, unlocked, periodOf } from './pay.js'
import { mark, times, shifts } from './people.js'

function parseClock(raw) {
  const lines=required(raw).split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
  if(/^event,employee,date,/i.test(lines[0]))lines.shift()
  ensure(lines.length&&lines.length<=200,'Provide 1–200 rows without quoted commas.')
  const events=new Set(),days=new Set()
  return lines.map(line=>{
    const [event,employee,shift,start,end,pause,roster,site,...extra]=line.split(',').map(x=>x.trim())
    ensure(!extra.length&&event&&employee&&site,'Use event,employee,date,in,out,break,shift,site.')
    ensure(/^[A-Za-z0-9_-]{1,80}$/.test(event),'Use a stable event reference.')
    const key=employee+'|'+date(shift)
    ensure(!events.has(event)&&!days.has(key),'Duplicate clock event or employee date.')
    events.add(event);days.add(key)
    times(start,end,amount(pause,0,720))
    return {event,employee,shift,start,end,pause:amount(pause,0,720),roster:choice(roster,shifts),site,status:'Present',commission:0}
  })
}
function validateClock(ctx,lines,except='') {
  const {rows,db,day}=ctx
  for(const l of lines){
    const emp=get(rows('employee'),l.employee)
    ensure(l.shift<=day&&onStaff(emp,l.shift),'Clock event is outside employment or is in the future.')
    unlocked(db,l.employee,periodOf(l.shift))
    ensure(!rows('attendance').some(x=>x.employee===l.employee&&x.shift===l.shift),'Attendance already exists for this employee/date.')
    ensure(!rows('clockImport').some(b=>b.id!==except&&['Pending','Imported'].includes(b.status)&&b.lines.some(x=>x.event===l.event||(x.employee===l.employee&&x.shift===l.shift))),'Event or employee date already reserved/imported.')
  }
}
const rosterState=r=>JSON.stringify([r.id,r.employee,r.start,r.end,r.roster,r.clockIn,r.clockOut,r.site,r.cancelled||''])
function validateSwap(ctx,original,replacement,except='') {
  const {db,rows,day}=ctx
  ensure(original.id!==replacement.id&&original.employee!==replacement.employee,'Choose two different employees and rosters.')
  ensure(!original.cancelled&&!replacement.cancelled&&original.start===original.end&&replacement.start===replacement.end&&original.start===replacement.start&&original.start>day,'Choose two future single-day rosters on the same date.')
  for(const r of [original,replacement]){
    ensure(onStaff(get(rows('employee'),r.employee),r.start),'Employment no longer active on roster date.')
    unlocked(db,r.employee,periodOf(r.start))
    ensure(!rows('attendance').some(x=>x.employee===r.employee&&x.shift===r.start),'Attendance already exists.')
    ensure(!rows('shiftSwap').some(x=>x.id!==except&&x.status==='Pending'&&[x.original,x.replacement].includes(r.id)),'This roster already has a pending swap.')
  }
}
export const timeControlActions={
  'Submit clock import':[peopleFinance,(ctx)=>{
    const {a,add,rows}=ctx,reference=required(a.reference).toUpperCase(),lines=parseClock(a.csv)
    ensure(!rows('clockImport').some(x=>x.reference===reference),'Import reference already exists.')
    validateClock(ctx,lines)
    return add('clockImport',{reference,lines,note:required(a.note),status:'Pending'},'CLOCK')
  }],
  'Review clock import':[peopleFinance,(ctx)=>{
    const {a,u,day,find}=ctx,r=find('clockImport')
    ensure(r.status==='Pending'&&r.user!==u.id,'Independent import review required.')
    const decision=choice(a.decision,['Import','Reject']),note=required(a.note)
    if(decision==='Import'){
      validateClock(ctx,r.lines,r.id)
      r.attendance=r.lines.map(l=>mark({...ctx,a:{...l,note:'Clock import '+r.reference+' · '+l.event}}).id)
    }
    return Object.assign(r,{status:decision==='Import'?'Imported':'Rejected',reviewer:u.id,reviewed:day,reviewNote:note})
  }],
  'Request shift swap':[people,(ctx)=>{
    const {a,find,add,rows}=ctx,original=find('roster',a.original),replacement=find('roster',a.replacement)
    validateSwap(ctx,original,replacement)
    ensure([original,replacement].every(r=>rows('staff').some(x=>x.employee===r.employee&&x.role==='Employee'&&x.active&&!x.readOnly)),'Both employees need active writable self-service accounts.')
    return add('shiftSwap',{original:original.id,replacement:replacement.id,employees:[original.employee,replacement.employee],shift:original.start,baseline:[rosterState(original),rosterState(replacement)],consents:[],note:required(a.note),status:'Pending'},'SWAP')
  }],
  'Consent to shift swap':[['Employee'],(ctx)=>{
    const {a,u,day,find,rows}=ctx,r=find('shiftSwap')
    ensure(u.role==='Employee','Only the affected employee can record consent.')
    const self=rows('staff').find(x=>x.login===u.id&&x.active&&x.role==='Employee')
    ensure(r.status==='Pending'&&self&&r.employees.includes(self.employee)&&day<r.shift,'Swap unavailable for your employee.')
    ensure(!r.consents.some(c=>c.employee===self.employee),'Consent already recorded.')
    const decision=choice(a.decision,['Consent','Decline'])
    r.consents.push({employee:self.employee,decision,user:u.id,day,note:required(a.note)})
    if(decision==='Decline')r.status='Declined'
    return r
  }],
  'Review shift swap':[people,(ctx)=>{
    const {a,u,day,find}=ctx,r=find('shiftSwap')
    ensure(r.status==='Pending'&&r.user!==u.id,'Independent pending review required.')
    const decision=choice(a.decision,['Approve','Reject']),note=required(a.note)
    if(decision==='Approve'){
      ensure(r.employees.every(id=>r.consents.some(c=>c.employee===id&&c.decision==='Consent')),'Both employee consents are required.')
      const original=find('roster',r.original),replacement=find('roster',r.replacement)
      validateSwap(ctx,original,replacement,r.id)
      ensure(rosterState(original)===r.baseline[0]&&rosterState(replacement)===r.baseline[1],'Roster changed after consent. Reject and resubmit.')
      const old=original.employee
      original.employee=replacement.employee
      replacement.employee=old
      original.swap=r.id;replacement.swap=r.id
    }
    return Object.assign(r,{status:decision==='Approve'?'Swapped':'Rejected',reviewed:day,reviewer:u.id,reviewNote:note})
  }],
}
