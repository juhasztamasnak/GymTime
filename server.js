import http from "node:http";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {resolve,dirname,extname,sep} from "node:path";
const root=dirname(fileURLToPath(import.meta.url));
const port=Number(process.env.PORT||8080),host=process.env.HOST||"127.0.0.1";
const types={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".webmanifest":"application/manifest+json",".png":"image/png",".jpg":"image/jpeg"};
http.createServer(async(req,res)=>{
  try{
    if(!["GET","HEAD"].includes(req.method)){res.writeHead(405).end();return;}
    const url=new URL(req.url,"http://localhost");
    const path=resolve(root,"."+decodeURIComponent(url.pathname==="/" ? "/index.html":url.pathname));
    if(!path.startsWith(root+sep)||!types[extname(path)]||path===resolve(root,"server.js")||path.startsWith(resolve(root,"tests")+sep)){res.writeHead(404).end();return;}
    const body=await readFile(path);res.writeHead(200,{"Content-Type":types[extname(path)],"Cache-Control":"no-cache","X-Content-Type-Options":"nosniff"});res.end(req.method==="HEAD"?undefined:body);
  }catch{res.writeHead(404).end("Not found");}
}).listen(port,host,()=>console.log("GymTime: http://"+host+":"+port));

