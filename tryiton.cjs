// Local showroom adapter. The browser can only select existing catalog items.
const fs=require('node:fs');
const path=require('node:path');
const {parseEnv}=require('node:util');
const {catalog,garmentData}=require('./try-on-catalog.cjs');
const limit=30;

function settings() {
  let env={};
  try {
    env=parseEnv(fs.readFileSync(path.join(__dirname,'.env.local'),'utf8'));
  } catch { /* Local settings are optional. */ }
  return {
    key:(process.env.TRYITON_API_KEY||env.TRYITON_API_KEY)?.trim(),
    enabled:(process.env.TRYITON_ENABLED??env.TRYITON_ENABLED)!=='false'
  };
}

let bundle;
function browserModule() {
  if(!bundle) bundle=require('esbuild').build({
    entryPoints:[path.join(__dirname,'tryiton-live.mjs')],format:'esm',target:'es2022',
    bundle:true,write:false,minify:true
  }).then(result=>result.outputFiles[0].contents).catch(error=>{bundle=null;throw error;});
  return bundle;
}

const errors=new Set(['LiveTryonUnavailable','LiveTryonBusy','OutOfCredits','Forbidden','RateLimited']);
function createService(key,request=fetch) {
  const cache=new Map();
  async function post(route,body) {
    const response=await request('https://tryiton.now/api/v1/live/'+route,{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify(body)
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok || data.ok===false) {
      const name=data.errorName||data.error?.name||data.error;
      const code=errors.has(name)?name:response.status===403?'Forbidden':
        response.status===429?'RateLimited':response.status===503?'LiveTryonUnavailable':'ServiceError';
      throw Object.assign(new Error(code),{code,status:response.status});
    }
    return data;
  }
  function prepare(id,product=catalog.get(id)) {
    if(!product) throw new Error('Unknown product');
    const cacheKey=product.upload?[product.upload,product.hasHanger,product.kind,product.cut,product.mount?.mode].join(':'):id;
    const cached=cache.get(cacheKey);
    if(cached && cached.expires>Date.now()) return cached.promise;
    // Coalesce simultaneous requests and retry failed preparations on the next tap.
    const promise=garmentData(product).then(body=>post('garments',body)).then(data=>{
      if(!data.garment?.id) throw new Error('Missing garment ID');
      return data.garment.id;
    }).catch(error=>{cache.delete(cacheKey);throw error;});
    cache.set(cacheKey,{promise,expires:Date.now()+86400000});
    return promise;
  }
  async function start(id,disconnected,product) {
    const garment_id=await prepare(id,product);
    if(disconnected()) return;
    const data=await post('sessions',{
      garment_id,providers:['primary','backup'],max_seconds:limit,end_user_id:'local-showroom'
    });
    if(!data.session?.id) throw new Error('Invalid session');
    if(disconnected() || !data.clientSecret || !data.connection) {
      await post('sessions/'+encodeURIComponent(data.session.id)+'/stop',{});
      throw new Error('Session cancelled');
    }
    return data;
  }
  return {prepare,start};
}

let currentKey,service;
async function serveTryItOn(req,res,route,fittings=catalog) {
  const send=(status,data)=>res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify(data));
  const host=req.headers.host;
  if(!['localhost:4185','127.0.0.1:4185'].includes(host)) return res.writeHead(403).end();
  const {key,enabled}=settings();
  if(!enabled) return res.writeHead(404).end();
  if(route==='live.js' && req.method==='GET') {
    const js=await browserModule();
    return res.writeHead(200,{'Content-Type':'text/javascript'}).end(js);
  }
  if(req.method!=='POST' || req.headers.origin!=='http://'+host ||
     req.headers['x-showroom']!=='try-on') return res.writeHead(403).end();
  if(key!==currentKey) {
    currentKey=key;
    service=key?createService(key):null;
  }
  if(route==='status') return send(200,{configured:!!key,limit});
  const match=/^(start|prepare)\/([a-z0-9-]+)$/.exec(route);
  const product=match&&fittings.get(match[2]);
  if(!product) return send(404,{error:'UnknownItem'});
  if(!key) return send(503,{error:'MissingKey'});
  try {
    const result=match[1]==='start' ? await service.start(match[2],()=>res.destroyed,product)
      : {id:await service.prepare(match[2],product)};
    if(!res.destroyed) return send(200,result);
  } catch(error) {
    if(!res.destroyed) return send(502,{error:errors.has(error.code)?error.code:'ServiceError'});
  }
}

module.exports={serveTryItOn,createService,garmentData,catalog,browserModule,settings};
