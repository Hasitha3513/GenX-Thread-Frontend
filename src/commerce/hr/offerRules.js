import { records, ensure } from '../suite/core.js'
import { periodOf } from './pay.js'
export function acceptedOffer(db,candidate,day){
 return records(db,'employmentOffer').find(o=>o.candidate===candidate.id&&o.status==='Accepted'&&o.validThrough>=day)
}
export function assertAcceptedOffer(db,candidate,profile,terms,day){
 if(!candidate.controlled)return
 const offer=acceptedOffer(db,candidate,day)
 ensure(offer,'Accepted, unexpired controlled offer required.')
 ensure(profile.joined===offer.joined&&terms.from===periodOf(offer.joined)&&['department','title','site','contract','basis','salary','rate','allowance','standard','roster','until'].every(k=>terms[k]===offer[k]),'Employment terms differ from accepted offer. Revise and reapprove the offer first.')
 return offer
}
