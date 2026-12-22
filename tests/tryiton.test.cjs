const {test}=require('node:test');
const assert=require('node:assert/strict');
const {catalog,garmentData,createService,serveTryItOn,browserModule}=require('../tryiton.cjs');

test('all 44 catalog references use JPEGs with the correct placement and matching drapes',async()=>{
  const images=new Map();
  for(const [id,item] of catalog) {
    const data=await garmentData(item);
    assert.match(data.garment_image,/^data:image\/jpeg;base64,\/9j/);
    assert.equal(data.subcategory,id.startsWith('rack-shirts-')?'tops':
      id.startsWith('rack-pants-')?'bottoms':'dresses');
    assert.ok(data.description.length<=200);
    images.set(id,data.garment_image);
  }
  assert.equal(images.size,44);
  assert.ok(images.get('green')===images.get('rack-sarees-1'));
  assert.ok(images.get('plum')===images.get('rack-sarees-2'));
  assert.equal(new Set(images.values()).size,42);
});

test('only local, same-origin POST can reach the provider and only catalog IDs are allowed',async()=>{
  const headers={host:'localhost:4185',origin:'http://localhost:4185','x-showroom':'try-on'};
  async function check(route,overrides={},method='POST') {
    const response={
      writeHead(code){this.code=code;return this;},
      end(text){if(text)this.body=JSON.parse(text);}
    };
    await serveTryItOn({headers:{...headers,...overrides},method},response,route);
    return response;
  }
  const status=await check('status');
  assert.deepEqual(Object.keys(status.body).sort(),['configured','limit']);
  assert.equal(status.body.limit,30);
  assert.equal((await check('status',{},'GET')).code,403);
  assert.equal((await check('start/rack-shirts-1',{origin:'https://example.com'})).code,403);
  assert.equal((await check('start/rack-shirts-1',{'x-showroom':''})).code,403);
  assert.equal((await check('prepare/../../file')).code,404);
  assert.equal((await check('start/unknown')).code,404);
  if(!status.body.configured) assert.equal((await check('start/rack-shirts-1')).body.error,'MissingKey');
  const bundle=Buffer.from(await browserModule()).toString();
  assert.ok(bundle.includes('switchGarment'));
  assert.ok(!bundle.includes('TRYITON_API_KEY'));
});

test('garment preparation coalesces, start caps the session and garment switches reuse it',async()=>{
  const calls=[];
  const start={session:{id:'sample'},clientSecret:'short-lived',connection:{provider:'primary'}};
  const service=createService('test-server-key',async(url,options)=>{
    assert.equal(options.headers.Authorization,'Bearer test-server-key');
    assert.equal(options.redirect,'error');
    const route=url.split('/live/')[1];
    const body=JSON.parse(options.body);
    calls.push(route);
    if(route==='garments') return Response.json({garment:{id:body.subcategory}});
    assert.deepEqual(body,{garment_id:'tops',providers:['primary','backup'],max_seconds:30,end_user_id:'local-showroom'});
    return Response.json(start);
  });
  const [response,id]=await Promise.all([
    service.start('rack-shirts-1',()=>false),service.prepare('rack-shirts-1')
  ]);
  assert.deepEqual(response,start);
  assert.equal(id,'tops');
  assert.equal(await service.prepare('rack-pants-1'),'bottoms');
  assert.equal(await service.prepare('rack-shirts-1'),'tops');
  assert.deepEqual(calls,['garments','sessions','garments']);
});

test('leaving while starting never strands a newly allocated session',async()=>{
  const calls=[];
  let closed=false;
  const service=createService('test',async url=>{
    const route=url.split('/live/')[1];
    calls.push(route);
    if(route==='garments') return Response.json({garment:{id:'a'}});
    closed=true;
    return Response.json({session:{id:'example'},clientSecret:'tmp',connection:{}});
  });
  await service.start('rack-shirts-0',()=>true);
  assert.deepEqual(calls,['garments']);
  await assert.rejects(service.start('rack-shirts-0',()=>closed),/cancelled/);
  assert.deepEqual(calls,['garments','sessions','sessions/example/stop']);
});

test('failed preparations allow a retry and upstream error details stay private',async()=>{
  let attempts=0;
  const service=createService('private',async()=>{
    if(!attempts++) return Response.json({error:'OutOfCredits',details:'private'},{status:429});
    return Response.json({garment:{id:'retry'}});
  });
  await assert.rejects(service.prepare('plum'),{message:'OutOfCredits'});
  assert.equal(await service.prepare('plum'),'retry');
});
