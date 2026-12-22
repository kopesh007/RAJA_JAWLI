const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const vm=require('node:vm');

test('local models match the expected files',()=>{
  const expected={
    'pose_landmarker_lite.task':'59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a',
    'selfie_multiclass.tflite':'c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0'
  };
  for(const [file,hash] of Object.entries(expected)){
    const data=fs.readFileSync('assets/mediapipe/'+file);
    assert.equal(crypto.createHash('sha256').update(data).digest('hex'),hash);
  }
});

test('fitting workers can only fetch local model assets, without redirects',async()=>{
  const calls=[];
  const self={location:{href:'https://shop.example/catalog/try-on-worker.js'},
    fetch:async (input,options)=>calls.push([input,options.redirect])};
  vm.runInNewContext(fs.readFileSync('try-on-runtime.js','utf8'),{
    self,URL,Request,importScripts:url=>assert.equal(url,'https://shop.example/catalog/assets/mediapipe/vision_bundle.js')
  });
  await self.fetch('assets/mediapipe/pose_landmarker_lite.task');
  await assert.rejects(self.fetch('/outside'));
  await assert.rejects(self.fetch(new Request('https://external.example/catalog/assets/mediapipe/log')));
  assert.deepEqual(calls,[['assets/mediapipe/pose_landmarker_lite.task','error']]);
});

test('rail and archive map to bundled garment textures',()=>{
  const window={};
  vm.runInNewContext(fs.readFileSync('try-on-mesh.js','utf8'),{window});
  for(const id of ['shirts','pants','kidswear','sarees']){
    const selected=new Set();
    for(let index=0;index<9;index++){
      const category={id,sheets:[[0,0,[0,512,1024,1536]],[0,0,[0,256,512,768,1024,1280,1536]]]};
      const {file,cx}=window.fittingMesh.pattern({category,index});
      assert.ok(fs.existsSync(file),file);
      selected.add(file+'#'+cx);
    }
    assert.equal(selected.size,9);
  }
  for(const id of ['wedding','kanchi','banarasi','festive','zari','bridal','plum','green']){
    const {file,cx}=window.fittingMesh.pattern({id});
    assert.ok(fs.existsSync(file)&&Number.isFinite(cx),id);
  }
});
