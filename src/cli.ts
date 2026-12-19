import pg from 'pg'
import {readFileSync} from 'node:fs'
import {PostgresLab,type Query,type Transaction} from './store.ts'
import {sign,verify} from './signature.ts'
import type {Action,EventType} from './lab.ts'
async function main(){
 const [cmd,arg,extra]=process.argv.slice(2)
 if(!['status','sample','receive','receiver','tick','replay'].includes(cmd)){
  console.error('Usage: status | sample <demo-id> [booking.created|stock.updated] | receive <signed-envelope-file> | receiver <healthy|unavailable> | tick <seconds> | replay <demo-id>');process.exitCode=1;return
 }
 const connectionString=process.env.DATABASE_URL
 if(!connectionString)throw new Error('Set the private Supabase PostgreSQL connection string in DATABASE_URL')
 // pg connection-string SSL options override the explicit verified TLS object.
 const u=new URL(connectionString)
 if(!['postgres:','postgresql:'].includes(u.protocol)||['sslmode','sslcert','sslkey','sslrootcert'].some(key=>u.searchParams.has(key)))throw new Error('Use a PostgreSQL URL without sslmode/sslrootcert/sslcert/sslkey parameters; TLS is set explicitly')
 const ca=process.env.SUPABASE_CA_FILE
 if(!ca)throw new Error('Set SUPABASE_CA_FILE to the Supabase project root certificate')
 const ssl={ca:readFileSync(ca,'utf8'),rejectUnauthorized:true}
 const pool=new pg.Pool({connectionString,ssl,max:2,connectionTimeoutMillis:5000})
 const run:Transaction=async work=>{
  const client=await pool.connect()
  try {
   await client.query('begin')
   const response=await work({query:(sql,params)=>client.query(sql,params)} as Query)
   await client.query('commit');return response
  } catch(e){await client.query('rollback');throw e}
  finally{client.release()}
 }
 try{
  const lab=new PostgresLab(run)
  if(cmd==='status'){console.log(JSON.stringify(await lab.read(),null,2));return}
  let action:Action
  const secret=process.env.RELAY_SIGNING_SECRET??''
  if(cmd==='sample'){
   const body=JSON.stringify({id:arg,type:(extra??'booking.created') as EventType,synthetic:true})
   action={type:'ingest',event:verify(body,sign(body,secret),secret)}
  } else if(cmd==='receive'){
   if(!arg)throw new Error('Provide a local signed-envelope file')
   const raw=readFileSync(arg,'utf8');if(Buffer.byteLength(raw,'utf8')>2048)throw new Error('Envelope too large')
   const envelope=JSON.parse(raw) as Record<string,unknown>
   if(typeof envelope.body!=='string'||typeof envelope.signature!=='string')throw new Error('Expected body and signature strings')
   action={type:'ingest',event:verify(envelope.body,envelope.signature,secret)}
  } else if(cmd==='receiver'){
   if(arg!=='healthy'&&arg!=='unavailable')throw new Error('Choose healthy or unavailable')
   action={type:'receiver',receiver:arg}
  } else if(cmd==='tick'){
   if(!arg)throw new Error('Provide seconds');action={type:'tick',seconds:Number(arg)}
  }
  else action={type:'replay',id:arg??''}
  const {note,state}=await lab.send(action);console.log(note);console.log(JSON.stringify(state,null,2))
 } finally{await pool.end()}
}
main().catch(err=>{
 console.error(err instanceof Error ? err.message.replaceAll(/postgres(?:ql)?:\/\/\S+/g,'[redacted connection]') : 'Relay command failed')
 process.exitCode=1
})
