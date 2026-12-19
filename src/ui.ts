import {apply,initial,nextDue,type Action,type Job,type Lab} from './lab.ts'
const $=<T extends Element=HTMLElement>(id:string)=>document.getElementById(id)! as unknown as T
const text=(tag:string,value:string,className?:string)=>{
 const el=document.createElement(tag);el.textContent=value;if(className)el.className=className;return el
}
const formats=(s:number)=>`+${Math.floor(s/60).toString().padStart(2,'0')}:${(s%60).toString().padStart(2,'0')}`
const labels={queued:'Queued',retrying:'Waiting to retry',delivered:'Delivered','dead-letter':'Dead-lettered'}
let state:Lab=initial(), selected='', serial=0
function dispatch(action:Action){
 try {const result=apply(state,action);state=result.state;$('notice').textContent=result.note;render()}
 catch(e){$('notice').textContent=(e as Error).message}
}
function status(j:Job){return text('span',labels[j.status],`status ${j.status}`)}
function render(){
 const list=$('queue'),history=$('attempts'),next=nextDue(state),job=state.jobs.find(x=>x.event.id===selected)
 const active=document.activeElement?.getAttribute('data-job')
 $('clock').textContent=formats(state.clock)
 $('receiver-status').textContent=state.receiver==='healthy'?'Healthy / 200':'Unavailable / 503'
 $('receiver-status').dataset.mode=state.receiver
 $('receiver').setAttribute('aria-pressed',String(state.receiver==='unavailable'))
 $('receiver').textContent=state.receiver==='healthy'?'Put receiver offline':'Restore receiver'
 $('next-label').textContent=next===null?'No pending attempts':`Next attempt ${formats(next)}`
 button('next').disabled=next===null
 button('duplicate').disabled=!job
 button('replay').disabled=job?.status!=='dead-letter'||job.cycle>=5
 $('queue-count').textContent=String(state.jobs.length)
 list.replaceChildren()
 if(!state.jobs.length)list.append(text('li','No events yet. Run the outage drill or add an event.','empty'))
 for(const j of state.jobs){
  const item=text('li','')
  const button=text('button','') as HTMLButtonElement;button.type='button';button.dataset.job=j.event.id
  button.setAttribute('aria-pressed',String(j.event.id===selected))
  const name=text('span','');name.append(text('strong',j.event.type),text('small',j.event.id))
  button.append(name,status(j));button.addEventListener('click',()=>{selected=j.event.id;render()})
  item.append(button);list.append(item)
  if(active===j.event.id)button.focus()
 }
 history.replaceChildren()
 $('selected-title').textContent=job?.event.type??'Select an event'
 $('selected-id').textContent=job?.event.id??'Delivery history appears here.'
 if(job&&!job.attempts.length)history.append(text('li','No attempts yet. Run the next attempt.','empty'))
 if(job)for(const a of [...job.attempts].reverse()){
  const li=text('li','');const info=text('div','')
  info.append(text('strong',`Attempt ${a.number}`),text('small',`Cycle ${a.cycle} · ${formats(a.at)}`))
  li.append(info,text('span',a.response===200?'200 · Accepted':'503 · Unavailable',`status ${a.response===200?'delivered':'dead-letter'}`))
  history.append(li)
 }
}
// Explicit element typing without selector mutation.
function button(id:string){return $<HTMLButtonElement>(id)}
function event(){return {id:`demo-event-${++serial}`,type:'booking.created' as const,synthetic:true as const}}
button('drill').onclick=()=>{
 state=initial();serial=0
 const e=event();selected=e.id
 state=apply(state,{type:'receiver',receiver:'unavailable'}).state
 state=apply(state,{type:'ingest',event:e}).state
 state=apply(state,{type:'tick',seconds:0}).state
 $('notice').textContent='The first delivery failed. Run the scheduled retries, or restore the receiver before the next attempt.'
 render()
}
button('queue-event').onclick=()=>{const e=event();selected=e.id;dispatch({type:'ingest',event:e})}
button('duplicate').onclick=()=>{const job=state.jobs.find(j=>j.event.id===selected);if(job)dispatch({type:'ingest',event:job.event})}
button('receiver').onclick=()=>dispatch({type:'receiver',receiver:state.receiver==='healthy'?'unavailable':'healthy'})
button('next').onclick=()=>{const due=nextDue(state);if(due!==null)dispatch({type:'tick',seconds:due-state.clock})}
button('replay').onclick=()=>dispatch({type:'replay',id:selected})
button('reset').onclick=()=>{state=initial();selected='';serial=0;$('notice').textContent='The demo was reset.';render()}
render()
