'use strict';

// One worker per camera session. Only local assets are used. Return landmarks
// and a small silhouette mask, never store or transmit the shopper's photos.
importScripts('assets/mediapipe/vision_bundle.js');

async function start() {
  const root = new URL('assets/mediapipe/', self.location.href).href;
  const pose = await Vision.PoseLandmarker.createFromOptions({
    wasmLoaderPath: root + 'vision_wasm_internal.js',
    wasmBinaryPath: root + 'vision_wasm_internal.wasm'
  }, {
    baseOptions: {modelAssetPath: root + 'pose_landmarker_lite.task', delegate:'CPU'},
    runningMode:'VIDEO', numPoses:1, outputSegmentationMasks:true
  });
  self.onmessage = ({data:{frame, time}}) => {
    try {
      pose.detectForVideo(frame,time,result => {
        const points = result.landmarks[0];
        const mask = result.segmentationMasks?.[0];
        if (!points || !mask) {
          self.postMessage({points});
          return;
        }
        const values = mask.getAsFloat32Array();
        const pixels = new Uint8ClampedArray(values.length);
        for (let i = 0; i < values.length; i++) pixels[i] = values[i] * 255;
        self.postMessage({points, mask:{pixels,width:mask.width,height:mask.height}},[pixels.buffer]);
      });
    } catch (error) {
      self.postMessage({error:error.message});
    } finally {
      frame.close();
    }
  };
  self.postMessage({ready:true});
}
start().catch(error => self.postMessage({error:error.message}));
