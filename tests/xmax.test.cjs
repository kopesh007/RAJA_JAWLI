const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createService,serveXmax,browserFile}=require('../xmax.cjs');

test('Xmax issues only a limited temporary key and revokes it once',async()=>{
  const calls=[];
  const service=createService('uk-test',async(url,options)=>{
    calls.push(options.method);
    assert.equal(options.headers['X-Api-Key'],'uk-test');
    assert.equal(options.redirect,'error');
    if(options.method==='POST') {
      assert.equal(url,'https://api.xmax.ai/open/api/v1/temporary-api-key');
      assert.deepEqual(JSON.parse(options.body),{expireSeconds:75,pointsLimit:15,temporaryApiKeySessionLimit:1});
      return Response.json({success:true,data:{temporaryApiKey:'tk-test',other:'private'}});
    }
    assert.ok(url.endsWith('/tk-test/inactive'));
    return Response.json({success:true});
  });
  const auth=await service.start();
  assert.deepEqual(auth,{handle:auth.handle,temporaryApiKey:'tk-test',limit:30});
  await service.stop('random');
  await service.stop(auth.handle);
  await service.stop(auth.handle);
  assert.deepEqual(calls,['POST','PUT']);
});

test('Xmax rejects upstream errors and malformed credentials without forwarding secrets',async()=>{
  for(const data of [{success:false,message:'sensitive'},{success:true,data:{temporaryApiKey:'uk-test'}}]) {
    await assert.rejects(createService('uk-test',async()=>Response.json(data)).start(),{message:'Key request failed'});
  }
});

test('Xmax preview requires local consent headers and uses the shared garment cropper',async()=>{
  async function call(route,overrides={},key='uk-test') {
    const headers={host:'localhost:4185',origin:'http://localhost:4185','x-showroom':'try-on',...overrides};
    const res={writeHead(code){this.code=code;return this;},end(data){if(data)this.data=JSON.parse(data);}};
    await serveXmax({headers,method:'POST'},res,route,{key,enabled:true});
    return res;
  }
  assert.deepEqual((await call('status')).data,{configured:true,limit:30,pointsLimit:15});
  assert.equal((await call('start/green',{origin:'https://example.org'})).code,403);
  assert.equal((await call('start/green',{'x-showroom':''})).code,403);
  assert.equal((await call('start/green',{host:'example.org'})).code,403);
  assert.equal((await call('start/not-real')).code,404);
  assert.equal((await call('start/green',{},'')).data.error,'MissingKey');
  const item=(await call('prepare/rack-shirts-6')).data;
  assert.equal(item.subcategory,'tops');
  assert.match(item.garment_image,/^data:image\/jpeg;base64,/);
  assert.ok(!JSON.stringify(item).includes('uk-test'));
});

test('Xmax loads its own SDK and lazy browser modules without exposing the project tree',()=>{
  assert.equal(browserFile('chunks/../../preview.js'),undefined);
  assert.equal(browserFile('.env.local'),undefined);
  const sdk=fs.readFileSync(browserFile('sdk.js'),'utf8');
  assert.ok(sdk.includes('x2.2-flash'));
  const files=[...sdk.matchAll(/["']\.\/(chunks\/[^"']+\.js)["']/g)];
  assert.ok(files.length>1);
  for(const [,file] of files) assert.ok(fs.existsSync(browserFile(file)));
  assert.ok(!fs.readFileSync(browserFile('live.js'),'utf8').includes('XMAX_API_KEY'));
});
