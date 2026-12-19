import assert from 'node:assert/strict'
import test from 'node:test'
import {apply,initial,nextDue,parseEvent,type Action,type Lab,type SyntheticEvent} from '../src/lab.ts'
import {sign,verify} from '../src/signature.ts'
const sample:SyntheticEvent={id:'demo-a',type:'booking.created',synthetic:true}
const ingest:Action={type:'ingest',event:sample}
const tick=(seconds:number):Action=>({type:'tick',seconds})
const healthy:Action={type:'receiver',receiver:'healthy'}
const offline:Action={type:'receiver',receiver:'unavailable'}
const pipe=(...actions:Action[])=>actions.reduce((state,a)=>apply(state,a).state,initial())
test('a healthy receiver delivers once',()=>{
 const s=pipe(ingest,tick(0),tick(20),ingest)
 assert.equal(s.jobs.length,1);assert.equal(s.jobs[0]?.status,'delivered')
 assert.deepEqual(s.jobs[0]?.attempts,[{cycle:1,number:1,at:0,response:200}])
 assert.equal(nextDue(s),null)
})
test('exact retries with backoff and dead letter at fourth failure',()=>{
 const early=pipe(offline,ingest,tick(4))
 assert.equal(early.jobs[0]?.attempts.length,1);assert.equal(nextDue(early),5)
 const s=pipe(offline,ingest,tick(85))
 assert.deepEqual(s.jobs[0]?.attempts.map(a=>a.at),[0,5,25,85])
 assert.equal(s.jobs[0]?.status,'dead-letter');assert.equal(nextDue(s),null)
})
test('recovery succeeds on the next attempt and old jobs stop retrying',()=>{
 const s=pipe(offline,ingest,tick(0),healthy,tick(85))
 assert.deepEqual(s.jobs[0]?.attempts.map(a=>a.response),[503,200]);assert.equal(nextDue(s),null)
})
test('replay retains the same id and appends another cycle',()=>{
 const s=pipe(offline,ingest,tick(85),healthy,{type:'replay',id:sample.id},tick(0),ingest)
 assert.equal(s.jobs[0]?.status,'delivered');assert.equal(s.jobs.length,1)
 assert.deepEqual(s.jobs[0]?.attempts.map(a=>a.cycle),[1,1,1,1,2])
 assert.throws(()=>apply(s,{type:'replay',id:sample.id}),/dead-lettered/)
})
test('duplicates cannot replace the original event type',()=>{
 const s=pipe(ingest)
 assert.match(apply(s,ingest).note,/Duplicate ignored/)
 assert.throws(()=>apply(s,{type:'ingest',event:{...sample,type:'stock.updated'}}),/different event/)
 assert.equal(s.jobs.length,1)
})
test('input is strict synthetic only and state is immutable',()=>{
 assert.throws(()=>parseEvent({...sample,destination:'example'}),/Invalid/)
 assert.throws(()=>parseEvent({...sample,synthetic:false}),/Invalid/)
 assert.throws(()=>apply(initial(),tick(-1)),/Advance/)
 const s:Lab=initial();apply(s,ingest);assert.deepEqual(s,initial())
})
test('established signing detects mistyped signature and changed body',()=>{
 const secret='unit-test-'+'a'.repeat(32),body=JSON.stringify(sample),mac=sign(body,secret)
 assert.deepEqual(verify(body,mac,secret),sample)
 assert.throws(()=>verify(body+' ',mac,secret),/signature/)
 assert.throws(()=>verify(body,'no',secret),/signature/)
 assert.throws(()=>verify(body,mac,secret+'changed'),/signature/)
 assert.throws(()=>sign(body,'short'),/32 bytes/)
})
