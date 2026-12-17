(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const dialog=$('fitting'), stage=$('fitStage'), video=$('fitFeed'), canvas=$('fitMirror');
  const status=$('fitStatus'), flip=$('fitFlip'), retry=$('fitRetry'), adjust=$('fitAdjust');
  const width=$('fitWidth'), length=$('fitLength');
  let piece, session;

  function reset() { width.value=length.value='100'; }
  function stopTracks(stream) { stream?.getTracks().forEach(track=>track.stop()); }
  function release() {
    const active=session;
    if(!active) return;
    session=null;
    cancelAnimationFrame(active.raf);
    clearTimeout(active.timeout);
    stopTracks(active.stream);
    video.srcObject=null;
    active.worker?.terminate();
    active.mirror?.dispose();
    active.photo.width=active.sample.width=0;
    canvas.hidden=flip.hidden=adjust.hidden=true;
    stage.classList.remove('tracking','streaming','selfie','preparing');
  }
  function fail(s,message,canRetry=true) {
    if(session!==s) return;
    release();
    status.textContent=message;
    retry.hidden=!canRetry;
  }
  function cameraMessage(error) {
    switch(error.name) {
      case 'NotAllowedError': case 'SecurityError':
        return 'Camera access is blocked. Allow the camera in your browser’s site settings and try again.';
      case 'NotFoundError': return 'No camera was found. Connect a camera and try again.';
      case 'NotReadableError': case 'AbortError':
        return 'The camera is busy. Close other apps using it and try again.';
      default: return 'The camera could not start. Check your camera and try again.';
    }
  }
  function loading(s) {
    s.timeout=setTimeout(()=>fail(s,'Body tracking took too long to start. Check your connection and try again.'),30000);
  }

  // Keep at most one frame in flight. Pair the full-resolution colour image
  // with landmarks inferred from that exact instant, even on slower devices.
  async function sample(s) {
    if(session!==s) return;
    if(video.readyState<2 || !video.videoWidth || video.currentTime===s.lastVideoTime) {
      s.raf=requestAnimationFrame(()=>sample(s));
      return;
    }
    s.lastVideoTime=video.currentTime;
    const w=video.videoWidth,h=video.videoHeight;
    const scale=Math.min(1,1280/Math.max(w,h));
    const ratio=Math.min(1,512/Math.max(w,h));
    try {
      for(const [surface,factor] of [[s.photo,scale],[s.sample,ratio]]) {
        // Align inference rows for MediaPipe's float segmentation mask.
        const stride=surface===s.sample?16:1;
        const targetWidth=Math.max(stride,Math.round(w*factor/stride)*stride);
        const targetHeight=Math.round(h*factor);
        if(surface.width!==targetWidth || surface.height!==targetHeight) {
          surface.width=targetWidth;
          surface.height=targetHeight;
        }
        surface.getContext('2d',{alpha:false}).drawImage(surface===s.photo?video:s.photo,0,0,surface.width,surface.height);
      }
      s.time=performance.now();
      const frame=await createImageBitmap(s.sample);
      if(session!==s) { frame.close();return; }
      s.worker.postMessage({frame,time:s.time},[frame]);
    } catch {
      fail(s,'This browser could not read the live camera. Try a current version of Chrome or Safari.');
    }
  }

  function track(s) {
    const worker=s.worker=new Worker('try-on-worker.js');
    const unavailable=()=>fail(s,'Live tracking is unavailable. Check your connection and enable hardware acceleration in your browser.');
    worker.onerror=unavailable;
    worker.onmessage=({data})=>{
      if(session!==s) return;
      if(data.error!==undefined) { unavailable();return; }
      if(data.ready) { sample(s);return; }
      try {
        const visible=s.mirror.render(s.photo,data,s.time,{width:width.value/100,length:length.value/100});
        if(!stage.classList.contains('streaming')) {
          clearTimeout(s.timeout);
          canvas.hidden=adjust.hidden=false;
          stage.classList.remove('preparing');
          stage.classList.add('streaming');
        }
        if(visible!==s.visible) {
          s.visible=visible;
          stage.classList.toggle('tracking',visible);
          status.textContent=visible ? 'Tracking your movement' :
            s.style.kind==='shirts' ? 'Face the camera with shoulders and waist in view.' :
            'Step back to show your whole body and face the camera.';
        }
        s.raf=requestAnimationFrame(()=>sample(s));
      } catch { unavailable(); }
    };
  }

  async function start(facing='user',deviceId) {
    release();
    const s=session={photo:document.createElement('canvas'),sample:document.createElement('canvas')};
    retry.hidden=canvas.hidden=flip.hidden=adjust.hidden=true;
    if(location.protocol==='file:') {
      const url=new URL('http://127.0.0.1:4185/');
      url.searchParams.set('product',piece.id);
      url.hash=piece.category?'category-rack':'collections';
      $('fitLocalLink').href=url.href;
      $('fitLocal').hidden=false;
      fail(s,'Live try-on needs the local preview. Open it here, then select Try On again for this item.',false);
      return;
    }
    if(!window.isSecureContext) {
      fail(s,'This connection doesn’t support camera access. Open the showroom’s HTTPS address in your browser.',false);
      return;
    }
    if(!navigator.mediaDevices?.getUserMedia || !window.Worker || !window.createImageBitmap) {
      fail(s,'Live try-on needs a camera and a supported browser. Open the site in Chrome or Safari.',false);
      return;
    }
    status.textContent='Allow camera access to see your outfit.';
    try {
      const camera=deviceId?{deviceId:{exact:deviceId}}:{facingMode:{ideal:facing}};
      const stream=await navigator.mediaDevices.getUserMedia({
        audio:false,video:{...camera,width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}}
      });
      if(session!==s) { stopTracks(stream); return; }
      s.stream=stream;
      const track=stream.getVideoTracks()[0];
      track.addEventListener('ended',()=>fail(s,'Camera disconnected. Reconnect it to continue.'));
      const settings=track.getSettings();
      s.facing=settings.facingMode||facing;
      stage.classList.toggle('selfie',s.facing==='user');
      video.srcObject=stream;
      loading(s);
      status.textContent='Starting camera…';
      await video.play();
      if(session!==s) return;
      stage.classList.add('preparing');
      navigator.mediaDevices.enumerateDevices?.().then(devices=>{
        if(session!==s) return;
        const cameras=devices.filter(d=>d.kind==='videoinput');
        const i=cameras.findIndex(d=>d.deviceId===settings.deviceId);
        if(cameras.length>1) {
          s.nextId=settings.facingMode?undefined:cameras[(i+1)%cameras.length].deviceId;
          flip.hidden=false;
        }
      }).catch(()=>{});
    } catch(error) { fail(s,cameraMessage(error));return; }

    status.textContent='Preparing your outfit… Face the camera and step back.';
    try {
      const style=s.style=window.fittingMesh.pattern(piece);
      const image=new Image();
      image.src=style.file;
      await image.decode();
      if(session!==s) return;
      s.mirror=new window.fittingMesh.Mirror(canvas,style,image);
      track(s);
    } catch {
      fail(s,'The fitting room could not load. Check the connection and WebGL support on this device.');
    }
  }

  function close() {
    release();
    dialog.close();
  }
  $('fitClose').onclick=close;
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  dialog.addEventListener('close',()=>{ if(!dialog.open) release(); });
  flip.onclick=()=>{ if(session) start(session.facing==='user'?'environment':'user',session.nextId); };
  retry.onclick=()=>start();
  $('fitReset').onclick=reset;
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden && session) fail(session,'Camera paused while you were away. Try again to restart.');
  });
  window.addEventListener('pagehide',close);
  window.tryOn={
    open(item) {
      if(!item || dialog.open) return;
      piece=item;
      reset();
      $('fitName').textContent=item.name;
      dialog.showModal();
      start();
    }
  };
})();
