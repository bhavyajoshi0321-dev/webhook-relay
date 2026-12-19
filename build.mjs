import {mkdir,readFile,readdir,writeFile,cp} from 'node:fs/promises'
import {stripTypeScriptTypes} from 'node:module'
await mkdir('dist',{recursive:true})
await cp('public','dist',{recursive:true})
for(const f of ['lab.ts','ui.ts']){
 const source=await readFile('src/'+f,'utf8')
 await writeFile('dist/'+f.replace('.ts','.js'),stripTypeScriptTypes(source).replaceAll('./lab.ts','./lab.js'))
}
