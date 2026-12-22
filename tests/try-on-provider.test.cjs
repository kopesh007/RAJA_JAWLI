const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {serveProvider}=require('../try-on-provider.cjs');

async function request(name,method='GET',host='localhost:4185') {
  const response={
    headers:{},
    setHeader(key,value){this.headers[key]=value;},
    writeHead(status){this.status=status;return this;},
    end(value){if(value)this.body=JSON.parse(value);}
  };
  await serveProvider({method,headers:{host}},response,name);
  assert.equal(response.headers['Cache-Control'],'no-store');
  return response;
}

test('Try-on starts locally and only exposes cloud availability flags',async()=>{
  for(const host of ['localhost:4185','127.0.0.1:4185']){
    const {status,body}=await request('api/try-on','GET',host);
    assert.equal(status,200);
    assert.equal(body.provider,'local');
    for(const [name,value] of Object.entries(body)){
      if(name==='provider')continue;
      assert.ok(['tryItOn','xmax'].includes(name));
      assert.equal(typeof value,'boolean');
    }
  }
});

test('Unregistered providers and assets are unavailable',async()=>{
  for(const path of ['unknown','unknown.js','missing.bin']){
    for(const method of ['GET','POST']){
      assert.equal((await request('api/try-on/'+path,method)).status,404);
    }
  }
});

test('Try-on mode choices match the supported renderers',()=>{
  const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
  const modes=html.match(/id="fitModes"[\s\S]+?<\/div>/)[0];
  const buttons=[...modes.matchAll(/<button\b[^>]*>([^<]+)<\/button>/g)];
  assert.deepEqual(buttons.map(b=>b[1]),['MediaPipe','Xmax','TryItOn']);
  assert.match(buttons[0][0],/aria-pressed="true"/);
});
