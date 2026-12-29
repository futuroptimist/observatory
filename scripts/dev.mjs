// Standalone local preview serves only the generated inert Worker.
import {createServer} from 'node:http';
import worker from '../dist/server/index.js';
const args=process.argv.slice(2),at=args.indexOf('--port'),hostAt=args.indexOf('--host');
const port=Number(at>=0?args[at+1]:(process.env.PORT||3000));
const host=hostAt>=0?args[hostAt+1]:'127.0.0.1';
createServer(async(req,res)=>{
 try{
  const path=req.url||'/';
  const headers=new Headers();
  for(const k of ['sec-fetch-site','accept'])if(req.headers[k])headers.set(k,req.headers[k]);
  const r=await worker.fetch(new Request(new URL(path,'http://localhost:'+port),{method:req.method,headers}));
  res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
 }catch{res.writeHead(500);res.end('Preview error');}
}).listen(port,host,()=>console.log('Managed Observatory fixture preview ready'));
