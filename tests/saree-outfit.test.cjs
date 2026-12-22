const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const sharp=require('sharp');
const {createShowcase}=require('../showcase.cjs');
const {publishedCatalog,catalog}=require('../try-on-catalog.cjs');
const {serveProvider}=require('../try-on-provider.cjs');
const {serveXmax}=require('../xmax.cjs');

test('Stock rail sarees use a dressed reference with both sleeves',()=>{
  for(let i=0;i<9;i++){
    const entry=catalog.get('rack-sarees-'+i);
    assert.equal(entry.file,'try-on/drape-'+Math.floor(i/3)+'.webp');
    assert.equal(entry.crop.left,[52,530,1012][i%3]);
    assert.match(entry.description,/matching short-sleeved blouse/);
  }
});

test('Only published sarees supply uploaded fabric to local and Xmax previews',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'saree-preview-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const id='a4d19480-51c5-470c-a90a-2a04744d0a4c';
  const file=id+'.webp';
  const fabric=await sharp({create:{width:240,height:512,channels:3,background:'#0ea368'}}).webp().toBuffer();
  fs.writeFileSync(path.join(dir,file),fabric);
  const row={id,category:'sarees',visible:true,hasHanger:true,image:'media/'+file};
  const rack=[row,{...row,id:'rack-sarees-1'},{...row,id:'rack-sarees-2',visible:false},
    {...row,id:'other',category:'shirts'},{...row,id:'bad',image:'../admin.json'}];
  fs.writeFileSync(path.join(dir,'content.json'),JSON.stringify({rack}));
  const fittings=publishedCatalog(createShowcase(dir).railItem);
  assert.equal(fittings.get('rack-sarees-1').upload,path.join(dir,file));
  for(const key of ['other','bad','rack-sarees-0','rack-sarees-2','absent'])assert.equal(fittings.get(key),undefined);
  const headers={host:'localhost:4185',origin:'http://localhost:4185','x-showroom':'try-on'};
  const response=()=>({setHeader(){},writeHead(n){this.code=n;return this;},end(data){this.body=data;}});
  const res=response();
  await serveXmax({method:'POST',headers},res,'prepare/'+id,{key:'mock',enabled:true},fittings);
  assert.equal(res.code,200);
  const item=JSON.parse(res.body);
  assert.match(item.description,/blouse/);
  const jpg=Buffer.from(item.garment_image.split(',')[1],'base64');
  const local=response();
  await serveProvider({method:'GET',headers},local,'api/try-on/saree/'+id,fittings);
  assert.equal(local.code,200);
  for(const [image,shift,w] of [[jpg,52,456],[local.body,0,1536]]){
    const {data,info}=await sharp(image).removeAlpha().raw().toBuffer({resolveWithObject:true});
    assert.equal(info.width,w);
    assert.equal(info.height,1024);
    for(const [x,y] of [[155,90],[406,100],[280,200],[270,760]]){
      const pos=(y*w+x-shift)*3;
      assert.ok(data[pos+1]>data[pos]+20,'Uploaded fabric missing at '+x+','+y);
    }
  }
});
