const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const {randomUUID} = require('node:crypto');
const {createShowcase} = require('../showcase.cjs');

async function studio(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'raja-studio-'));
  let handle = createShowcase(dir);
  const server = http.createServer((req,res) => {
    handle(req,res,req.url.slice(1),(file,type) => {
      res.writeHead(200,{'Content-Type':type}).end(fs.readFileSync(file));
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.close();
    fs.rmSync(dir, {recursive:true,force:true});
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  const shop = () => fetch(base+'/api/showcase').then(r=>r.json());
  let cookie = '';
  function post(action,data, type='application/json',origin=base) {
    return fetch(base+'/api/admin/'+action,{
      method:'POST',headers:{origin,cookie,'X-Showroom':'admin','Content-Type':type},
      body:Buffer.isBuffer(data)?data:JSON.stringify(data)
    });
  }
  const credentials={password:'testing only'};
  async function signIn(action='login'){
    const response=await post(action,credentials);
    assert.equal(response.status,200);
    cookie=response.headers.get('set-cookie').split(';')[0];
    return (await response.json()).data;
  }
  const getSigned=src=>fetch(base+'/'+src,{headers:{cookie}});
  return {dir,base,shop,post,signIn,credentials,getSigned,restart(){handle=createShowcase(dir);}};
}

test('Admin isolates a photo in memory and stores the hanger independently of the garment',async t=>{
  const {post,signIn,dir,shop,restart}=await studio(t);
  const sharp=require('sharp');
  const fit=require('../hanger-mount.js');
  const shirt=await sharp('assets/rack/shirts.webp').extract({left:506,top:0,width:520,height:1024})
    .flatten({background:'#fff'}).jpeg().toBuffer();
  assert.equal((await post('cutout',shirt,'image/jpeg')).status,401);
  const data=await signIn('setup');
  const files=fs.readdirSync(dir);
  const response=await post('cutout',shirt,'image/jpeg');
  assert.equal(response.status,200);
  const png=Buffer.from(await response.arrayBuffer());
  const {data:pixels,info}=await sharp(png).raw().toBuffer({resolveWithObject:true});
  assert.equal(info.width,520);
  assert.equal(info.height,1024);
  assert.equal(pixels[3],0);
  assert.ok(pixels[4*(450*520+250)+3]>240);
  assert.deepEqual(files,fs.readdirSync(dir));
  const {mount}=fit.analyse({data:pixels,width:520,height:1024},'shirts');
  assert.ok(fit.valid(mount));
  const {src}=await (await post('upload',png,'image/png')).json();
  const row={id:randomUUID(),title:'Custom shirt',image:src,visible:true,category:'shirts',hasHanger:true,cut:'shirt',mount};
  data.rack.push(row);
  const previous=mount.x;
  mount.x=5000;
  assert.equal((await post('save',data)).status,400);
  mount.x=previous;
  assert.equal((await post('save',data)).status,200);
  restart();
  assert.deepEqual((await shop()).rack.at(-1).mount,mount);
});

test('Only the local admin can publish items or see unpublished uploads', async t => {
  const {base,shop,post,signIn,credentials,getSigned,restart}=await studio(t);
  assert.equal((await post('save',{})).status,401);
  assert.equal((await post('upload',{})).status,401);
  assert.equal((await post('setup',credentials,undefined,'https://other.example')).status,403);
  const data=await signIn('setup');
  assert.equal(data.phone,'');
  assert.ok(data.products.every(p=>p.sample));
  assert.equal((await post('setup',credentials)).status,409);
  assert.equal((await post('save',{...data,phone:'123abc'})).status,400);
  assert.equal((await post('upload',Buffer.alloc(100),'video/mp4')).status,400);
  const r=data.reels[0], p=data.products.find(item=>item.id===r.product);
  const bytes=fs.readFileSync(path.join(__dirname,'..',r.video));
  const {src}=await (await post('upload',bytes,'video/mp4')).json();
  assert.match(src,/^media\/[\da-f-]+\.mp4$/);
  assert.equal((await fetch(base+'/'+src)).status,404);
  assert.equal((await getSigned(src)).status,200);
  r.video=src;
  p.visible=false;
  data.phone='+1 (202) 555-0101';
  const result=await post('save',data);
  assert.equal(result.status,200);
  const fresh=(await result.json()).data;
  assert.equal((await post('save',data)).status,409);
  const published=await shop();
  assert.equal(published.phone,'+12025550101');
  assert.equal(published.reels[0].product,'');
  assert.equal(published.products.some(item=>item.id===p.id),false);
  assert.deepEqual(Buffer.from(await (await fetch(base+'/'+src)).arrayBuffer()),bytes);
  fresh.reels[0].visible=false;
  assert.equal((await post('save',fresh)).status,200);
  assert.equal((await fetch(base+'/'+src)).status,404);
  assert.equal((await post('logout',{})).status,200);
  assert.equal((await post('save',fresh)).status,401);
  restart();
  assert.equal((await shop()).reels.length,data.reels.length-1);
  assert.equal((await post('login',{password:'invalid password'})).status,401);
  assert.equal((await signIn()).reels[0].video,src);
});

test('Existing storefronts retain their credentials, pricing, drafts and section order', async t=>{
  const {dir,restart,shop,signIn,post}=await studio(t);
  const {products,reels}=await signIn('setup');
  products[0].price=950;
  reels[0].visible=false;
  const legacy={version:7,phone:'+12025550101',products:products.reverse(),reels};
  fs.writeFileSync(path.join(dir,'content.json'),JSON.stringify(legacy));
  restart();
  const data=await signIn();
  assert.deepEqual(data.products,legacy.products);
  assert.deepEqual(data.reels,legacy.reels);
  assert.equal(data.phone,legacy.phone);
  assert.equal(data.version,7);
  assert.equal((await shop()).reels.length,reels.length-1);
  assert.equal(data.silks.length,6);
  assert.equal(data.drapes.length,4);
  assert.equal(data.rack.length,36);
  for(const category of ['sarees','shirts','pants','kidswear']){
    assert.equal(data.rack.filter(row=>row.category===category).length,9);
  }
  data.silks=[];
  data.drapes.reverse();
  data.rack=data.rack.filter(row=>row.category!=='shirts');
  assert.equal((await post('save',data)).status,200);
  restart();
  const current=await shop();
  assert.deepEqual(current.silks,[]);
  assert.deepEqual(current.drapes,data.drapes);
  assert.deepEqual(current.rack,data.rack);
  assert.equal(current.version,8);
  assert.equal((await signIn()).reels[0].visible,false);
});

test('Archive, signature and hanger items are independently validated and published',async t=>{
  const {post,signIn,shop,base}=await studio(t);
  const data=await signIn('setup');
  const bytes=fs.readFileSync(path.join(__dirname,'..',data.silks[0].image));
  const sections=['silks','drapes','rack'];
  for(const key of sections){
    const upload=await post('upload',bytes,'image/webp');
    assert.equal(upload.status,200);
    const {src}=await upload.json();
    const row={...data[key][0],id:randomUUID(),title:'New '+key,image:src,visible:false};
    if(key==='rack')row.hasHanger=false;
    data[key].unshift(row);
  }
  const invalid=[
    ['silks',{id:data.drapes[0].id}],
    ['silks',{id:'plum'}],
    ['drapes',{label:''}],
    ['drapes',{colour:'invalid'}],
    ['drapes',{description:'a'.repeat(201)}],
    ['rack',{image:''}],
    ['rack',{image:data.silks[1].image}],
    ['rack',{category:'unknown'}],
    ['rack',{id:'rack-shirts-1',category:'sarees',image:''}]
  ];
  for(const [key,fields] of invalid){
    const bad=structuredClone(data);
    Object.assign(bad[key][0],fields);
    assert.equal((await post('save',bad)).status,400);
  }
  const save=async payload=>{
    const response=await post('save',payload);
    assert.equal(response.status,200);
    return (await response.json()).data;
  };
  const draft=await save(data);
  const hidden=await shop();
  for(const key of sections){
    assert.deepEqual(hidden[key],data[key].slice(1));
    assert.equal((await fetch(base+'/'+draft[key][0].image)).status,404);
    draft[key][0].visible=true;
  }
  const published=await save(draft);
  const live=await shop();
  for(const key of sections){
    assert.deepEqual(live[key],draft[key]);
    const {image}=published[key].shift();
    const response=await fetch(base+'/'+image);
    assert.equal(response.status,200);
    await response.arrayBuffer();
  }
  await save(published);
  const removed=await shop();
  for(const key of sections){
    assert.deepEqual(removed[key],hidden[key]);
    assert.equal((await fetch(base+'/'+draft[key][0].image)).status,404);
  }
  assert.deepEqual(removed.products,data.products);
  assert.deepEqual(removed.reels,data.reels);
});
