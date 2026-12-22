const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {randomUUID}=require('node:crypto');
const sharp=require('sharp');
const {createShowcase}=require('../showcase.cjs');
const {publishedCatalog,uploadImage,garmentData}=require('../try-on-catalog.cjs');
const fit=require('../garment-fit.js');
const {serveXmax}=require('../xmax.cjs');

test('Published rail uploads keep the hanger out of local and cloud garments',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rail-outfit-'));
  t.after(()=>fs.rmSync(dir,{force:true,recursive:true,maxRetries:3}));
  const raw=Buffer.alloc(240*400*4,255);
  for(let y=20;y<370;y++)for(let x=40;x<200;x++)raw.set([24,101,199,255],(y*240+x)*4);
  const photo={data:raw,width:240,height:400};
  const filename=randomUUID()+'.webp';
  fs.writeFileSync(path.join(dir,filename),await sharp(raw,{raw:{width:240,height:400,channels:4}}).webp().toBuffer());
  const entries=[];
  for(const [name,cut] of Object.entries(fit.cuts)){
    const points=fit.detect(photo,cut.kind);
    assert.ok(points[0][0]>.14&&points[1][0]<.87);
    const pixels=await sharp('assets/rack/'+cut.kind+'.webp')
      .extract({left:cut.x,top:cut.y,width:cut.width,height:cut.height}).ensureAlpha().raw().toBuffer();
    const model=fit.shape(name,{data:pixels});
    const fitted=fit.render(model,photo,points);
    const file=randomUUID()+'.webp';
    const format={width:cut.width,height:cut.height,channels:4};
    fs.writeFileSync(path.join(dir,file),await sharp(fitted,{raw:format}).webp().toBuffer());
    entries.push({id:randomUUID(),category:cut.kind,image:'media/'+file,visible:true,cut:name,hasHanger:true});
  }
  const old={id:randomUUID(),image:'media/'+filename,category:'shirts',visible:true,hasHanger:false};
  const hidden={...old,id:randomUUID(),visible:false};
  const row={id:randomUUID(),image:old.image,fitKind:'pants',visible:true};
  const data={rack:[...entries,old,hidden],silks:[row],drapes:[row],products:[row]};
  fs.writeFileSync(path.join(dir,'content.json'),JSON.stringify(data));
  const catalog=publishedCatalog(createShowcase(dir).railItem);
  assert.equal(catalog.get(hidden.id),undefined);
  assert.equal(catalog.get('photo-products-'+hidden.id),undefined);
  for(const section of ['silks','drapes','products']){
    assert.equal(catalog.get('photo-'+section+'-'+row.id).subcategory,'bottoms');
  }
  for(const item of [...entries,old]){
    const product=catalog.get(item.id);
    const cut=fit.cuts[item.cut||'shirt'];
    const atlas=await uploadImage(product,'texture');
    const {data,info}=await atlas.raw().toBuffer({resolveWithObject:true});
    assert.equal(info.width,1536);
    assert.equal(info.height,1024);
    const i=4*(350*1536+cut.cx);
    assert.ok(data[i+2]>data[i]+60,'The uploaded fabric should stay blue for '+item.cut);
    for(let i=3;i<4*cut.start*1536;i+=4)if(data[i])assert.fail('Hanger in camera texture');
    const reference=await garmentData(product);
    assert.equal(reference.subcategory,cut.kind==='shirts'?'tops':cut.kind==='pants'?'bottoms':'dresses');
    const jpeg=await sharp(Buffer.from(reference.garment_image.split(',')[1],'base64')).metadata();
    if(item.cut)assert.equal(jpeg.height,cut.end-cut.start+1);
    else{
      // The AI cutout keeps the source aspect ratio instead of filling a template.
      assert.ok(Math.abs(jpeg.width/jpeg.height-160/350)<.025);
      assert.ok(Math.abs(jpeg.height-350)<8);
    }
  }
  const response={writeHead(code){this.code=code;return this;},end(body){this.value=JSON.parse(body);}};
  const headers={host:'localhost:4185',origin:'http://localhost:4185','x-showroom':'try-on'};
  await serveXmax({headers,method:'POST'},response,'prepare/'+old.id,{enabled:true,key:'test'},catalog);
  assert.equal(response.code,200);
  assert.equal(response.value.subcategory,'tops');
});
