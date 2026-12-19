import {createHmac,timingSafeEqual} from 'node:crypto'
import {parseEvent,type SyntheticEvent} from './lab.ts'
const mac=(body:string,secret:string)=>createHmac('sha256',secret).update(body,'utf8').digest()
function checkSecret(secret:string){if(Buffer.byteLength(secret,'utf8')<32)throw new Error('Use a server-only signing secret of at least 32 bytes')}
export function sign(body:string,secret:string):string{checkSecret(secret);return mac(body,secret).toString('hex')}
export function verify(body:string,signature:string,secret:string):SyntheticEvent {
 checkSecret(secret)
 if(Buffer.byteLength(body,'utf8')>512||!/^[0-9a-f]{64}$/i.test(signature)||!timingSafeEqual(mac(body,secret),Buffer.from(signature,'hex')))throw new Error('Invalid synthetic event signature')
 return parseEvent(JSON.parse(body))
}
