# Live try-on dependencies

The camera worker uses local files. Keep these assets together and serve the site over HTTPS or on localhost. Serve WebAssembly as `application/wasm`. The static files are sufficient and no API key is required.

- [MediaPipe Tasks Vision 1.4.0](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/1.4.0) supplies the unmodified classic JS bundle, WebAssembly loader and binary. See LICENSE and NOTICE alongside this file. NOTICE includes the upstream metrics and privacy notice.
- [Pose Landmarker Lite, float16, revision 1](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task) provides the pose landmarks and silhouette mask. Its SHA-256 is `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a`.
- [Pose Landmarker web guide](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker?tab=Web) describes the landmark indices and video mode.

The showroom requests video only after a shopper chooses Try On. Camera frames and masks stay in memory on that device. The worker and video tracks are released when the dialog closes or the document is hidden.

## Garment preparation

The hanging shirt, pants and kidswear textures come from the original transparent rail sheets. The saree textures in `assets/try-on` are illustrative AI-generated front views. The archive uses the closest drape from those sheets. The garment coordinates in `try-on-mesh.js` are specific to these 1536 × 1024 sheets. Recheck the neckline, sleeves and hem when replacing artwork.

For the most accurate preview, face the camera in fitted clothing, leave space between your arms and torso, and keep your entire outfit in view. The width and length controls adjust the preview. No physical sizes or garment measurements are inferred.
