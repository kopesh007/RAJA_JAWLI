// Local development only. Serve the showroom without exposing the project
// directory, Git data, archives or any other files on the network.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const types = {
  '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript',
  '.woff2':'font/woff2', '.svg':'image/svg+xml', '.webp':'image/webp',
  '.mp4':'video/mp4', '.wasm':'application/wasm', '.task':'application/octet-stream'
};

const server = http.createServer((request,response) => {
  const name = request.url.split('?')[0].slice(1) || 'index.html';
  const type = types[path.extname(name)];
  const allowed = /^(index\.html|[a-z-]+\.(css|js)|assets\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\.[a-z0-9]+)$/i;
  if (!['GET','HEAD'].includes(request.method) || !allowed.test(name) || !type) {
    response.writeHead(404).end();
    return;
  }
  const file = path.join(__dirname,name);
  fs.stat(file,(error,stat) => {
    if (error || !stat.isFile()) {
      response.writeHead(404).end();
      return;
    }
    const range = request.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Math.min(stat.size-1,Number(range[2])) : stat.size-1;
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
});

server.on('error',error=>{
  if (error.code!=='EADDRINUSE') throw error;
});
server.listen(4185,'127.0.0.1');
