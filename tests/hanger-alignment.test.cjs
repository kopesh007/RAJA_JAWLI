const {test}=require('node:test');
const assert=require('node:assert/strict');
const sharp=require('sharp');
const {straighten,analyse,layout}=require('../hanger-mount.js');

async function garment(kind,angle){
  const path={
    shirts:'M130 50H190L270 90L300 370L260 375L234 180V430H86V180L60 375L20 370L50 90Z',
    kidswear:'M130 50H190L259 87L278 140L234 170L220 154V194L296 404Q160 454 24 404L100 194V154L86 170L42 140L61 87Z',
    pants:'M72 45H248L269 430H173L160 215L147 430H51Z'
  }[kind];
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="320" height="480"><path d="'+path+'"/></svg>';
  const {data,info}=await sharp(Buffer.from(svg)).rotate(angle,{background:'#00000000'}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {data,width:info.width,height:info.height};
}

for(const kind of ['shirts','pants','kidswear']){
  test('Straightens tilted '+kind+' and keeps the hook centred',async()=>{
    for(const rotation of [-14,0,8]){
      const photo=await garment(kind,rotation);
      const correction=straighten(photo,kind);
      assert.ok(Math.abs(rotation+correction)<=1,kind+' at '+rotation+' corrected by '+correction);
      if(!rotation)assert.equal(correction,0);
      const {data,info}=await sharp(photo.data,{raw:{width:photo.width,height:photo.height,channels:4}})
        .rotate(correction,{background:'#00000000'}).raw().toBuffer({resolveWithObject:true});
      const {mount}=analyse({data,width:info.width,height:info.height},kind);
      assert.ok(Math.abs(mount.x-500)<16);
      assert.equal(mount.mode,kind==='pants'?'clips':'wood');
      const art=layout(mount);
      if(kind==='pants'){
        assert.equal((art.front.match(/<rect /g)||[]).length,2);
        assert.ok(mount.y<35);
      }else{
        assert.match(art.back,/clip-path/);
        assert.equal(art.front,'');
      }
    }
  });
}
test('A wooden arch without a metal hook gets only a hook behind the fabric',async()=>{
  for(const metal of [false,true]){
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="320" height="480">'+
      (metal?'<path d="M148 20C148 4 179 5 172 22L160 30V64" fill="none" stroke="#555" stroke-width="5"/>':'')+
      '<path d="M114 101L154 62H166L206 101L193 108L160 85L127 108Z" fill="#c68b46"/>'+
      '<path d="M82 96H125L132 112H188L195 96H238L215 212L295 434H25L105 212Z" fill="#cc2366"/></svg>';
    const data=await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
    const {mount}=analyse({data,width:320,height:480},'kidswear');
    assert.equal(mount.mode,metal?'existing':'hook');
    assert.ok(Math.abs(mount.x-500)<6);
    const art=layout(mount);
    assert.equal(art.front,'');
    assert.doesNotMatch(art.back,/<image/);
    if(!metal)assert.match(art.back,/<path/);
  }
});

test('Existing hanger is never doubled',()=>{
  const art=layout({mode:'existing',span:780,aspect:1290,x:495,y:100});
  assert.equal(art.front+art.back,'');
  assert.equal(art.y,0);
});
