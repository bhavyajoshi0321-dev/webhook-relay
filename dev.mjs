import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
const port=Number(process.argv[process.argv.indexOf('--port')+1])||Number(process.env.PORT)||4173
const html = ['index.html','text/html; charset=utf-8']
const paths=new Map([['/',html],['/index.html',html],['/ui.js',['ui.js','text/javascript']],['/lab.js',['lab.js','text/javascript']],['/style.css',['style.css','text/css']]])
createServer(async (req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname
 if(path==='/mobile-qa'){
  res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><meta charset=utf-8><title>390px layout</title><body style="background:#353535"><iframe title="Webhook demo" src="/" width="390" height="850" style="border:0"></iframe>');return
 }
 const spec=paths.get(path)
 if(!spec){res.writeHead(404).end('Not found');return}
 try{const data=await readFile('dist/'+spec[0]);res.writeHead(200,{'Content-Type':spec[1]}).end(data)}
 catch {res.writeHead(404).end('Run npm run build first')}
}).listen(port,'0.0.0.0')
