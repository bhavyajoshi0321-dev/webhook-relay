import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {PGlite} from '@electric-sql/pglite'
import {PostgresLab,type Transaction} from '../src/store.ts'
import type {Action} from '../src/lab.ts'
const migration=new URL('../supabase/migrations/0001_relay.sql',import.meta.url)
const ingest:Action={type:'ingest',event:{id:'demo-durable',type:'stock.updated',synthetic:true}}
const forDb=(db:PGlite):Transaction=>work=>db.transaction(tx=>work({query:(sql,params)=>tx.query(sql,params)}))
test('isolated SQL migration is rerunnable && event/attempt persists across database restart',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'relay-pg-'))
 let db=new PGlite(folder)
 try{
  await db.exec(await readFile(migration,'utf8'))
  const lab=new PostgresLab(forDb(db))
  await Promise.all([lab.send(ingest),lab.send(ingest)])
  await lab.send({type:'receiver',receiver:'unavailable'})
  await lab.send({type:'tick',seconds:0})
  await db.close()
  db=new PGlite(folder)
  await db.exec(await readFile(migration,'utf8'))
  const restarted=new PostgresLab(forDb(db)), s=await restarted.read()
  assert.equal(s.jobs.length,1);assert.equal(s.jobs[0]?.attempts[0]?.response,503)
  assert.equal(s.jobs[0]?.nextAt,5)
  await restarted.send({type:'receiver',receiver:'healthy'})
  await restarted.send({type:'tick',seconds:5})
  assert.deepEqual((await restarted.read()).jobs[0]?.attempts.map(a=>a.response),[503,200])
  await assert.rejects(()=>restarted.send({type:'replay',id:'demo-durable'}),/dead-lettered/)
  assert.equal((await restarted.read()).jobs[0]?.status,'delivered')
  await db.exec('create role relay_test_anon; set role relay_test_anon')
  await assert.rejects(()=>db.query('select state from relay_lab.state'),/permission denied/)
  await db.exec('reset role')
 }finally{await db.close();await rm(folder,{recursive:true,force:true})}
})
