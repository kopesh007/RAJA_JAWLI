const test=require('node:test');
const assert=require('node:assert/strict');
const sharp=require('sharp');
const {detect,valid,frame,makeMap,render}=require('../saree-drape.js');

function fabric(){
  const width=200,height=300,data=Buffer.alloc(width*height*4,255);
  for(let y=30;y<270;y++)for(let x=30;x<170;x++){
    const border=x>=145||y>=230;
    data.set(border?[210,140,0]:[0,110,160],4*(y*width+x));
  }
  return {width,height,data};
}

test('Finds the inside of a contrasting fabric and rejects empty or crossed crops',()=>{
  const photo=fabric();
  const corners=detect(photo);
  assert.ok(valid(corners));
  for(const [x,y] of corners){
    assert.ok(Math.abs(Math.min(x,1-x)-.15)<.015);
    assert.ok(Math.abs(Math.min(y,1-y)-.1)<.015);
  }
  assert.equal(valid([[0,0],[0,1],[1,0],[1,1]]),false);
  photo.data.fill(255);
  assert.equal(detect(photo),null);
});

test('A phone photo becomes one transparent hanging saree with its own body, hem and border',async()=>{
  const data=await sharp('assets/rack/sarees.webp').extract({left:0,top:0,width:504,height:1024}).ensureAlpha().raw().toBuffer();
  const map=makeMap({width:504,height:1024,data});
  const photo=fabric(),corners=detect(photo);
  const image=render(map,photo,corners);
  const sample=(x,y)=>Array.from(image.slice(4*(504*y+x),4*(504*y+x+1)));
  assert.equal(sample(4,450)[3],0);
  assert.deepEqual(sample(250,90),Array.from(data.subarray(4*(504*90+250),4*(504*90+250)+4)));
  // The highlight adds a small amount of white to all three channels.
  const [red,green,blue]=sample(145,500);
  assert.ok(red<=9&&green>red&&blue>green);
  assert.ok(sample(145,500)[2]>sample(190,500)[2]);
  for(const [x,y] of [[390,500],[140,940]]){
    const [r,g,b,a]=sample(x,y);
    assert.ok(r>g&&g>b&&a>240);
  }
  const preview=render(map,photo,corners,2);
  assert.equal(preview.length,image.length/4);
  const p=4*(252*250+195);
  assert.deepEqual(Array.from(preview.slice(p,p+4)),sample(390,500));
  const grey=render(map,{width:2,height:2,data:Buffer.alloc(16,135)},frame());
  for(let i=4*504*222;i<grey.length;i+=4){
    if(grey[i]!==grey[i+1]||grey[i+1]!==grey[i+2])assert.fail('stock fabric colour in new upload');
  }
});
