import {apply,type Action,type Lab} from './lab.ts'
export type Query = {query:(sql:string,params?:unknown[])=>Promise<{rows:Record<string,unknown>[]}>}
export type Transaction = <T>(work:(db:Query)=>Promise<T>)=>Promise<T>
export class PostgresLab {
 private transaction:Transaction
 constructor(transaction:Transaction) {this.transaction=transaction}
 async read():Promise<Lab>{
  return this.transaction(async db=>{
   const r=await db.query('select state from relay_lab.state where singleton = true')
   if(!r.rows[0])throw new Error('Relay schema not initialized')
   return r.rows[0].state as Lab
  })
 }
 async send(action:Action):Promise<{state:Lab;note:string}>{
  return this.transaction(async db=>{
   const r=await db.query('select state from relay_lab.state where singleton = true for update')
   if(!r.rows[0])throw new Error('Relay schema not initialized')
   const result=apply(r.rows[0].state as Lab,action)
   await db.query('update relay_lab.state set state=$1::jsonb where singleton=true',[JSON.stringify(result.state)])
   return result
  })
 }
}
