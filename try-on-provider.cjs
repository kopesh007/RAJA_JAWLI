async function serveProvider(request,response,name,fittings) {
  response.setHeader('Cache-Control','no-store');
  response.setHeader('Cross-Origin-Resource-Policy','same-origin');
  response.setHeader('X-Content-Type-Options','nosniff');
  const asset=/^api\/try-on\/(saree|texture|hanger)\/([a-z0-9-]+)$/.exec(name);
  if(asset&&request.method==='GET'){
    const item=fittings?.get(asset[2]);
    if(!item?.upload)return response.writeHead(404).end();
    if(asset[1]==='hanger'&&(item.kind==='sarees'||asset[2].startsWith('photo-')))return response.writeHead(404).end();
    try{
      const image=await require('./try-on-catalog.cjs').uploadImage(item,asset[1]==='hanger'?'hanger':'texture');
      const bytes=await image.webp({quality:94}).toBuffer();
      return response.writeHead(200,{'Content-Type':'image/webp'}).end(bytes);
    }catch{return response.writeHead(422).end();}
  }
  const json = data=>response.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(data));
  if (name.startsWith('api/try-on/xmax/')) {
    return require('./xmax.cjs').serveXmax(request,response,name.slice('api/try-on/xmax/'.length),undefined,fittings);
  }
  if (name.startsWith('api/try-on/tryiton/')) {
    return require('./tryiton.cjs').serveTryItOn(request,response,name.slice('api/try-on/tryiton/'.length),fittings);
  }
  if (name==='api/try-on' && request.method==='GET') {
    const flags=require('./tryiton.cjs').settings().enabled?{}:{tryItOn:false};
    if(!require('./xmax.cjs').settings().enabled) flags.xmax=false;
    return json({provider:'local',...flags});
  }
  response.writeHead(404).end();
}

module.exports = {serveProvider};
