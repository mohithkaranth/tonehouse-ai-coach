const http=require('node:http');
const assert=require('node:assert/strict');
http.createServer(async(req,res)=>{
 try{
  if(req.method!=='POST'||req.url!=='/v1/responses')throw Error('unexpected provider operation');
  let raw='';for await(const c of req){raw+=c;if(raw.length>100000)throw Error('too large')}
  const payload=JSON.parse(raw), input=JSON.parse(payload.input);
  assert.equal(payload.store,false);assert.equal(payload.text.format.strict,true);
  assert.equal(payload.text.format.name,'practice_plan');
  assert.equal(input.daysPerWeek,1);assert.equal(input.timePerDay,10);
  const result={focusMetric:'Synthetic audit tempo',dayByDay:[{day:1,title:'Synthetic timing',blocks:[{name:'Drill',minutes:10,bullets:['Count aloud']}]}],notes:[]};
  res.writeHead(200,{'content-type':'application/json'});
  res.end(JSON.stringify({id:'resp_audit',object:'response',status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(result)}]}]}))
 }catch{res.writeHead(400,{'content-type':'application/json'});res.end(JSON.stringify({error:{message:'Synthetic provider rejected request'}}))}
}).listen(8080,'0.0.0.0');
