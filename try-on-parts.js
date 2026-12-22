'use strict';

// Keep the detail pass independent so a slow segmenter never stalls pose tracking.
importScripts('try-on-runtime.js');

async function start() {
  const root=new URL('assets/mediapipe/',self.location.href).href;
  const create=delegate=>Vision.ImageSegmenter.createFromOptions({
    wasmLoaderPath:root+'vision_wasm_internal.js',
    wasmBinaryPath:root+'vision_wasm_internal.wasm'
  },{
    baseOptions:{modelAssetPath:root+'selfie_multiclass.tflite',delegate},
    runningMode:'VIDEO',outputCategoryMask:false,outputConfidenceMasks:true
  });
  let accelerated=false;
  try {
    const probe=new OffscreenCanvas(1,1).getContext('webgl2',{failIfMajorPerformanceCaveat:true});
    const debug=probe?.getExtension('WEBGL_debug_renderer_info');
    const renderer=debug ? probe.getParameter(debug.UNMASKED_RENDERER_WEBGL) : '';
    accelerated=!!probe && !/swiftshader|llvmpipe|software/i.test(renderer);
    probe?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* Use the CPU on browsers without hardware WebGL workers. */ }
  let parts=accelerated ? await create('GPU').catch(()=>{
    accelerated=false;
    return create('CPU');
  }) : await create('CPU');
  let slow=0;
  self.onmessage=({data:{frame,time}})=>{
    const tick=performance.now();
    try {
      parts.segmentForVideo(frame,time,({confidenceMasks})=>{
        const {width,height}=confidenceMasks[0];
        const [,hair,skin,face,clothes,accessory]=confidenceMasks.map(m=>m.getAsFloat32Array());
        // Preserve confidence at soft boundaries instead of cutting a hard outline.
        const pixels=new Uint8ClampedArray(width*height*4);
        for(let i=0,j=0;i<width*height;i++,j+=4) {
          pixels[j]=(hair[i]+face[i])*255;
          pixels[j+1]=skin[i]*255;
          pixels[j+2]=clothes[i]*255;
          pixels[j+3]=accessory[i]*255;
        }
        if(accelerated && performance.now()-tick>400 && ++slow>=2) {
          // Some browsers report a GPU but rasterize the entire model in
          // software. Switch once and wait for it before accepting a frame.
          accelerated=false;
          setTimeout(async()=>{
            try {
              parts.close();
              parts=await create('CPU');
              self.postMessage({ready:true});
            } catch { self.postMessage({error:true}); }
          },0);
        } else self.postMessage({pixels,width,height,time},[pixels.buffer]);
      });
    } catch { self.postMessage({error:true}); }
    finally { frame.close(); }
  };
  self.postMessage({ready:true});
}
start().catch(()=>self.postMessage({error:true}));
