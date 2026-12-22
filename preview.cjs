// Local development only. Serve the showroom without exposing the project
// directory, Git data, archives or any other files on the network.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {serveProvider} = require('./try-on-provider.cjs');
const showcase = require('./showcase.cjs').createShowcase();
const fittings = require('./try-on-catalog.cjs').publishedCatalog(showcase.railItem);

const types = {
  '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript',
  '.woff2':'font/woff2', '.svg':'image/svg+xml', '.webp':'image/webp',
  '.mp4':'video/mp4', '.wasm':'application/wasm', '.task':'application/octet-stream',
  '.tflite':'application/octet-stream'
};

const server = http.createServer((request,response) => {
  if(!['127.0.0.1:4185','localhost:4185'].includes(request.headers.host)) {
    response.writeHead(403).end();
    return;
  }
  let name = request.url.split('?')[0].slice(1) || 'index.html';
  if(name==='admin/') return response.writeHead(302,{Location:'/admin'}).end();
  if(name==='admin') name='admin.html';
  if(name==='admin.html') {
    response.setHeader('Cache-Control','no-store');
    response.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' blob:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  }
  if(name==='api/showcase'||name.startsWith('api/admin/')||name.startsWith('media/')) {
    showcase(request,response,name,serveFile).catch(()=>response.destroy());
    return;
  }
  if(name==='api/try-on' || name.startsWith('api/try-on/')) {
    serveProvider(request,response,name,fittings).catch(()=>response.destroy());
    return;
  }
  if(name==='showroom-ready.svg') {
    response.writeHead(200,{'Content-Type':'image/svg+xml','Cache-Control':'no-store'});
    response.end('<svg xmlns="http://www.w3.org/2000/svg" width="41" height="85"/>');
    return;
  }
  const type = types[path.extname(name)];
  const allowed = /^((?:index|admin)\.html|[a-z-]+\.(css|js)|assets\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\.[a-z0-9]+)$/i;
  if (!['GET','HEAD'].includes(request.method) || !allowed.test(name) || !type) {
    response.writeHead(404).end();
    return;
  }
  serveFile(path.join(__dirname,name),type);
  function serveFile(file,type) {
  fs.stat(file,(error,stat) => {
    if (error || !stat.isFile()) {
      response.writeHead(404).end();
      return;
    }
    const range = request.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
    const start = range ? (range[1]?Number(range[1]):Math.max(0,stat.size-Number(range[2]))) : 0;
    const end = range?.[1] && range[2] ? Math.min(stat.size-1,Number(range[2])) : stat.size-1;
    if (start>end) {
      response.writeHead(416,{'Content-Range':'bytes */'+stat.size}).end();
      return;
    }
    if (range) response.setHeader('Content-Range','bytes '+start+'-'+end+'/'+stat.size);
    response.writeHead(range ? 206 : 200,{
      'Content-Type':type, 'Accept-Ranges':'bytes', 'Content-Length':end-start+1,
      'Cache-Control':'no-cache'
    });
    if (request.method==='HEAD') return response.end();
    const stream=fs.createReadStream(file,{start,end});
    response.on('close',()=>stream.destroy());
    stream.on('error',()=>response.destroy());
    stream.pipe(response);
  });
  }
});

server.on('error',error=>{
  if (error.code!=='EADDRINUSE') throw error;
});
server.listen(4185,'127.0.0.1');
