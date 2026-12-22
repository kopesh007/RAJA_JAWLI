// Loopback preview only. No permanent credential or upstream error body leaves Node.
const fs=require('node:fs');
const path=require('node:path');
const {parseEnv}=require('node:util');
const {randomUUID}=require('node:crypto');
const {catalog,garmentData}=require('./try-on-catalog.cjs');
const endpoint='https://api.xmax.ai/open/api/v1/temporary-api-key';
const limit=30, pointsLimit=limit/2, expireSeconds=75;

function settings() {
  let env={};
  try {env=parseEnv(fs.readFileSync(path.join(__dirname,'.env.local'),'utf8'));} catch {}
  return {
    key:(process.env.XMAX_API_KEY||env.XMAX_API_KEY)?.trim(),
    enabled:(process.env.XMAX_ENABLED??env.XMAX_ENABLED)!=='false'
  };
}

function createService(key,request=fetch) {
  const headers={'X-Api-Key':key,'Content-Type':'application/json'};
  const issued=new Map();
  async function stop(handle) {
    const entry=issued.get(handle);
    if(!entry) return;
    issued.delete(handle);
    clearTimeout(entry.timer);
    // Best effort on exit. The provider also enforces expiry and a credit ceiling.
    await request(endpoint+'/'+encodeURIComponent(entry.token)+'/inactive',{
      method:'PUT',headers,signal:AbortSignal.timeout(8000),redirect:'error'
    }).catch(()=>{});
  }
  async function start() {
    const response=await request(endpoint,{
      method:'POST',headers,signal:AbortSignal.timeout(10000),redirect:'error',
      body:JSON.stringify({expireSeconds,pointsLimit,temporaryApiKeySessionLimit:1})
    });
    const result=await response.json().catch(()=>({}));
    const token=result.data?.temporaryApiKey;
    if(!response.ok || !result.success || typeof token!=='string' || !token.startsWith('tk-')) {
      const error=new Error('Key request failed');
      if([401,403].includes(response.status)||[401,403].includes(result.code)) error.code='Forbidden';
      if(response.status===429) error.code='RateLimited';
      throw error;
    }
    const handle=randomUUID();
    const timer=setTimeout(()=>void stop(handle),expireSeconds*1000);
    timer.unref();
    issued.set(handle,{token,timer});
    return {temporaryApiKey:token,handle,limit};
  }
  return {start,stop};
}

// Serve only the SDK's official browser distribution, including lazy RTC imports.
function browserFile(route) {
  if(route==='live.js') return path.join(__dirname,'xmax-live.mjs');
  if(route!=='sdk.js' && !/^chunks\/[\w.-]+\.js$/.test(route)) return;
  const sdk=path.dirname(require.resolve('@xmaxai/web-sdk'));
  return path.join(sdk,'browser',route==='sdk.js'?'index.js':route);
}

let currentKey,service;
async function serveXmax(req,res,route,config=settings(),fittings=catalog) {
  const {host,origin}=req.headers;
  if(!['localhost:4185','127.0.0.1:4185'].includes(host)) return res.writeHead(403).end();
  if(!config.enabled) return res.writeHead(404).end();
  if(req.method==='GET') {
    const file=browserFile(route);
    if(file && fs.existsSync(file)) {
      return res.writeHead(200,{'Content-Type':'text/javascript'}).end(await fs.promises.readFile(file));
    }
  }
  if(req.method!=='POST'||origin!=='http://'+host||req.headers['x-showroom']!=='try-on') {
    return res.writeHead(403).end();
  }
  const send=(code,data)=>res.writeHead(code,{'Content-Type':'application/json'}).end(JSON.stringify(data));
  if(route==='status') return send(200,{configured:!!config.key,limit,pointsLimit});
  const match=/^(start|prepare)\/([a-z0-9-]+)$/.exec(route);
  const product=match&&fittings.get(match[2]);
  if(route!=='stop' && !product) return send(404,{error:'UnknownItem'});
  if(!config.key) return send(503,{error:'MissingKey'});
  if(currentKey!==config.key) {
    currentKey=config.key;
    service=createService(config.key);
  }
  const session=service;
  try {
    if(route==='stop') {
      await session.stop(req.headers['x-session-id']);
      return send(200,{});
    }
    const garment=await garmentData(product);
    if(res.destroyed) return;
    if(match[1]==='prepare') return send(200,garment);
    const auth=await session.start();
    if(res.destroyed) return session.stop(auth.handle);
    res.once('close',()=>{if(!res.writableFinished) void session.stop(auth.handle);});
    return send(200,{...auth,...garment});
  } catch(error) {
    if(!res.destroyed) return send(502,{error:['Forbidden','RateLimited'].includes(error.code)?error.code:'ServiceError'});
  }
}
module.exports={serveXmax,settings,createService,browserFile};
