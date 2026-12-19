export type Receiver = 'healthy'|'unavailable'
export type Status = 'queued'|'retrying'|'delivered'|'dead-letter'
export type EventType = 'booking.created'|'stock.updated'
export type SyntheticEvent = {id:string; type:EventType; synthetic:true}
export type Attempt = {cycle:number; number:number; at:number; response:200|503}
export type Job = {event:SyntheticEvent; status:Status; cycle:number; nextAt:number|null; attempts:Attempt[]}
export type Lab = {clock:number; receiver:Receiver; jobs:Job[]}
export type Action = {type:'ingest';event:SyntheticEvent}|{type:'receiver';receiver:Receiver}|{type:'tick';seconds:number}|{type:'replay';id:string}
export const waits=[5,20,60] as const
export const maxAttempts=waits.length+1
export const initial=():Lab=>({clock:0,receiver:'healthy',jobs:[]})
export function parseEvent(input:unknown):SyntheticEvent {
 if(typeof input!=='object'||!input||Array.isArray(input))throw new Error('Invalid synthetic event')
 const e=input as Record<string,unknown>
 if(Object.keys(e).length!==3||e.synthetic!==true||typeof e.id!=='string'||!/^demo-[a-z0-9-]{1,34}$/.test(e.id)||!(e.type==='booking.created'||e.type==='stock.updated'))throw new Error('Invalid synthetic event')
 return {id:e.id,type:e.type,synthetic:true}
}
function progress(state:Lab,target:number){
 for(let count=0;count<400;count++){
  const due=state.jobs.filter(x=>x.nextAt!==null&&x.nextAt<=target)
    .sort((a,b)=>Number(a.nextAt)-Number(b.nextAt)|| (a.event.id < b.event.id ? -1 : a.event.id === b.event.id ? 0 : 1))[0]
  if(!due||due.nextAt===null)break
  const at=due.nextAt, number=due.attempts.filter(x=>x.cycle===due.cycle).length+1
  const response=state.receiver==='healthy'?200:503
  due.attempts.push({cycle:due.cycle,number,at,response})
  if(response===200){due.status='delivered';due.nextAt=null}
  else if(number>=maxAttempts){due.status='dead-letter';due.nextAt=null}
  else {due.status='retrying';due.nextAt=at+waits[number-1]!}
 }
 state.clock=target
}
export function apply(input:Lab,action:Action):{state:Lab;note:string}{
 const state=structuredClone(input)
 switch(action.type){
 case 'ingest':{
  const event=parseEvent(action.event)
  const existing=state.jobs.find(j=>j.event.id===event.id)
  if(existing){
    if(existing.event.type!==event.type)throw new Error('Event ID already belongs to a different event type')
    return {state,note:'Duplicate ignored. No new delivery was scheduled.'}
  }
  if(state.jobs.length>=30)throw new Error('Demo queue is full (30 events)')
  state.jobs.unshift({event,cycle:1,status:'queued',nextAt:state.clock,attempts:[]})
  return {state,note:'Event queued. Run the next attempt to try delivery.'}
 }
 case 'receiver':
  if(action.receiver!=='healthy'&&action.receiver!=='unavailable')throw new Error('Unknown simulator mode')
  state.receiver=action.receiver
  return {state,note:action.receiver==='healthy'?'Simulator is now healthy.':'Simulator now returns HTTP 503.'}
 case 'tick':{
  if(!Number.isInteger(action.seconds)||action.seconds<0||action.seconds>3600)throw new Error('Advance must be between 0 and 3600 seconds')
  const before=state.jobs.reduce((s,j)=>s+j.attempts.length,0)
  progress(state,state.clock+action.seconds)
  const delta=state.jobs.reduce((s,j)=>s+j.attempts.length,0)-before
  return {state,note:delta===1?'Ran one delivery attempt.':delta?`Ran ${delta} delivery attempts.`:'No delivery is due.'}
 }
 case 'replay':{
  const job=state.jobs.find(j=>j.event.id===action.id)
  if(!job||job.status!=='dead-letter')throw new Error('Only dead-lettered events can be replayed')
  if(job.cycle>=5)throw new Error('Replay limit reached (five cycles per event)')
  job.cycle++;job.status='queued';job.nextAt=state.clock
  return {state,note:'Replay queued with the same event ID. Original attempts were preserved.'}
 }
 }
}
export const nextDue=(s:Lab)=>s.jobs.reduce<number|null>((a,j)=>j.nextAt===null?a:a===null?j.nextAt:Math.min(a,j.nextAt),null)
