const fs=require('node:fs');
const crypto=require('node:crypto');
const http=require('node:http');
const paths=new Set(['/coach','/billing','/lessons','/ear-training','/api/me']);
const original=http.Server.prototype.emit;
http.Server.prototype.emit=function(event,...args){
  if(event==='request'){
    const [req,res]=args;
    let pathname='';
    try{pathname=new URL(req.url,'http://coach-audit-app:3000').pathname}catch{}
    if(paths.has(pathname)){
      const cookie=String(req.headers.cookie??'').split(';').map(x=>x.trim()).find(x=>x.startsWith('next-auth.session-token='));
      const hash=cookie?crypto.createHash('sha256').update(cookie).digest('hex'):null;
      res.once('finish',()=>{try{fs.appendFileSync('/audit-witness/traffic.jsonl',JSON.stringify({pathname,method:req.method,status:res.statusCode,sessionHash:hash})+'\n')}catch{}});
    }
  }
  return original.call(this,event,...args)
};
