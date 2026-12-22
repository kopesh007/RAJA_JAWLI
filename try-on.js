(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const dialog=$('fitting'), stage=$('fitStage'), video=$('fitFeed'), canvas=$('fitMirror');
  const status=$('fitStatus'), flip=$('fitFlip'), retry=$('fitRetry'), adjust=$('fitAdjust');
  const width=$('fitWidth'), length=$('fitLength');
  const compare=$('fitCompare'), info=$('fitInfo');
  const browse=$('fitBrowse');
  const modes=$('fitModes'), outfit=$('fitOutfit');
  const cloudPanel=$('fitCloudPanel'), cloudStart=$('fitCloudStart');
  const clouds=[
    {name:'Xmax',route:'xmax',flag:'xmax',button:$('fitXmax'),url:'https://platform.xmax.ai/'},
    {name:'TryItOn',route:'tryiton',flag:'tryItOn',button:$('fitCloud'),url:'https://tryiton.now/app/developer'}
  ];
  let offer;
  const canTryCloud=['http://localhost:4185','http://127.0.0.1:4185'].includes(location.origin);
  const cloudView=$('fitCloudView');
  const localInfo='MediaPipe + WebGL · On this device · No credits · Approximate fit';
  let piece, session;

  function itemLink() {
    const url=new URL('http://localhost:4185/');
    url.searchParams.set('product',piece.sourceId||piece.id);
    url.hash=piece.category?'category-rack':'collections';
    return url.href;
  }
  async function providers() {
    if(location.protocol==='file:') return {};
    try {
      const response=await fetch('api/try-on',{cache:'no-store',signal:AbortSignal.timeout(2000)});
      if(response.ok) return await response.json();
    } catch { /* Static and offline installations use the local renderer. */ }
    return {};
  }
  function showModes(s) {
    for(const provider of clouds) {
      provider.button.hidden=!canTryCloud || s.config[provider.flag]===false;
      provider.button.disabled=!!s.cloud && s.cloud.provider!==provider;
    }
    modes.hidden=clouds.every(p=>p.button.hidden);
  }

  function useLocal(s,message=localInfo) {
    if(s!==session) return;
    stopCloud(s);
    setOriginal(false);
    if(!s.mirror) {
      stage.classList.remove('streaming','tracking');
      stage.classList.add('preparing');
      compare.hidden=browse.hidden=modes.hidden=true;
      startDevice(s);
    }
    info.textContent=message;
  }

  function dismissCloud() {
    cloudPanel.hidden=true;
    cloudStart.hidden=true;
    offer?.button.setAttribute('aria-expanded','false');
    offer=null;
  }
  async function offerCloud(s,provider) {
    const {button,name,route}=provider;
    if(!canTryCloud || button.hidden || button.disabled) return;
    if(s.cloud) return useLocal(s);
    if(s.swapping) return;
    if(offer?.provider===provider) return dismissCloud();
    dismissCloud();
    const pending=offer={provider,button};
    cloudPanel.hidden=false;
    button.setAttribute('aria-expanded','true');
    const notice=$('fitCloudNotice'),key=$('fitCloudKey');
    key.href=provider.url;
    key.hidden=cloudStart.hidden=true;
    $('fitCloudTitle').textContent=route==='xmax'?'Xmax · X2.2 Flash':name;
    notice.textContent='Checking availability\u2026';
    try {
      const response=await fetch('api/try-on/'+route+'/status',{
        method:'POST',headers:{'X-Showroom':'try-on'},cache:'no-store',signal:AbortSignal.timeout(4000)
      });
      if(!response.ok) throw Error();
      const {configured,limit,pointsLimit}=await response.json();
      if(s!==session || offer!==pending) return;
      if(configured) {
        notice.textContent=name+' processes your camera video and the selected garment online. '+
          (route==='xmax'?'Up to '+limit+' seconds and '+pointsLimit+' credits, including connection time. The AI preview may change details.':
          'This session uses account credits for up to '+limit+' seconds. You can stop at any time.');
        cloudStart.hidden=false;
      } else {
        $('fitCloudTitle').textContent='Set up '+name;
        notice.textContent=route==='xmax'?'Save XMAX_API_KEY in .env.local and reopen Xmax.':
          'Run “Set up TryItOn.cmd” in the project folder to save your developer key. TryItOn receives video only after you start a session.';
        key.hidden=false;
      }
    } catch {
      if(s===session && offer===pending) notice.textContent='Restart the local showroom to load '+name+'.';
    }
  }
  function stopCloud(s) {
    dismissCloud();
    s.cloud?.controller.abort();
    s.cloud=null;
    cloudView.hidden=true;
    cloudView.replaceChildren();
    outfit.setAttribute('aria-pressed','true');
    for(const {button,name} of clouds) {
      button.disabled=false;
      button.textContent=name;
      button.removeAttribute('aria-busy');
      button.setAttribute('aria-pressed','false');
    }
  }
  async function startCloud(s) {
    if(!canTryCloud || !offer || cloudPanel.hidden || cloudStart.hidden || s.cloud || s.swapping) return;
    const {provider}=offer;
    const {button:cloudButton,name,route}=provider;
    stopFit(s);
    retry.hidden=true;
    const cloud=s.cloud={provider,controller:new AbortController()};
    const {signal}=cloud.controller;
    showModes(s);
    stage.classList.add('preparing');
    cloudButton.setAttribute('aria-busy','true');
    cloudButton.textContent='Cancel';
    outfit.setAttribute('aria-pressed','false');
    status.textContent='Preparing '+piece.name+' for '+name+'…';
    info.textContent=name+' · Starting a cloud session';
    try {
      const {connect}=await import('./api/try-on/'+route+'/live.js');
      if(signal.aborted) return;
      cloud.client=await connect({
        stream:s.stream,product:piece.id,container:cloudView,signal,
        onStatus:message=>{status.textContent=message;},
        onTime:seconds=>{
          cloud.time=name+' · '+Math.ceil(seconds)+' seconds left';
          if(!s.swapping) info.textContent=cloud.time;
        },
        onEnd:reason=>{
          if(signal.aborted) return;
          const message=reason==='out_of_credits'?name+' credits ran out.':
            reason==='time_limit'?'The '+name+' session finished.':name+' ended. Device preview resumed.';
          useLocal(s,message);
        }
      });
      if(signal.aborted) return;
      cloudButton.removeAttribute('aria-busy');
      cloudButton.setAttribute('aria-pressed','true');
      cloudButton.textContent='Stop '+name;
      cloudView.hidden=compare.hidden=false;
      browse.hidden=!piece.category||piece.category.fitting.length<2;
      stage.classList.remove('preparing');
      stage.classList.add('streaming','tracking');
      status.textContent=name+' active';
    } catch(error) {
      if(!signal.aborted) useLocal(s,error.notice||name+' could not connect. Device preview resumed.');
    }
  }

  function reset() { width.value=length.value='100'; }
  function stopTracks(stream) { stream?.getTracks().forEach(track=>track.stop()); }
  function stopFit(active) {
    stopCloud(active);
    modes.hidden=true;
    const operation=active.operation;
    active.operation=null;
    operation?.abort();
    active.partsWorker?.terminate();
    active.partsWorker=active.parts=null;
    active.canSegment=false;
    browse.hidden=compare.hidden=canvas.hidden=adjust.hidden=true;
    setOriginal(false);
    cancelAnimationFrame(active.raf);
    clearTimeout(active.timeout);
    active.worker?.terminate();
    active.mirror?.dispose();
    active.worker=active.mirror=active.visible=null;
    active.photo.width=active.sample.width=0;
    stage.classList.remove('tracking','streaming');
  }
  function release() {
    const active=session;
    if(!active) return;
    session=null;
    stopFit(active);
    stopTracks(active.stream);
    video.srcObject=null;
    flip.hidden=true;
    stage.classList.remove('selfie','preparing');
  }
  function fail(s,message,canRetry=true) {
    if(session!==s) return;
    release();
    info.textContent='Camera off';
    status.textContent=message;
    retry.hidden=!canRetry;
  }
  function cameraMessage(error) {
    switch(error.name) {
      case 'NotAllowedError': case 'SecurityError':
        return 'Camera access is blocked. Open the site controls beside the address bar, set Camera to Allow, then try again. If it stays blocked, check camera access in your device settings.';
      case 'NotFoundError': return 'No camera was found. Connect a camera and try again.';
      case 'NotReadableError': case 'AbortError':
        return 'The camera is busy. Close other apps using it and try again.';
      default: return 'The camera could not start. Check your camera and try again.';
    }
  }
  function cameraOnly(s,message) {
    if(session!==s) return;
    stopFit(s);
    stage.classList.add('preparing');
    status.textContent=message;
    if(canTryCloud && s.config) showModes(s);
    outfit.setAttribute('aria-pressed','false');
    info.textContent='Your video stays on this device.';
    retry.hidden=false;
  }

  function setOriginal(on) {
    stage.classList.toggle('original',on);
    compare.setAttribute('aria-pressed',String(on));
    compare.textContent=on?'Show outfit':'Show original';
  }

  // Keep at most one frame in flight. Pair the full-resolution colour image
  // with landmarks inferred from that exact instant, even on slower devices.
  async function sample(s) {
    const operation=s.operation;
    if(session!==s || !operation) return;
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
      if(s.canSegment && s.time-(s.lastPartsTime??-Infinity)>50) {
        const time=s.lastPartsTime=s.time;
        s.canSegment=false;
        createImageBitmap(s.sample,{resizeWidth:256,resizeHeight:256}).then(frame=>{
          if(s.operation!==operation || !s.partsWorker) {frame.close();return;}
          s.partsWorker.postMessage({frame,time},[frame]);
        }).catch(()=>{if(s.operation===operation) s.partsWorker?.terminate();});
      }
      const frame=await createImageBitmap(s.sample);
      if(s.operation!==operation) { frame.close();return; }
      s.worker.postMessage({frame,time:s.time},[frame]);
    } catch {
      if(s.operation===operation) cameraOnly(s,'Device preview could not read the video. Try Chrome or Safari.');
    }
  }

  function startParts(s) {
    const worker=s.partsWorker=new Worker('try-on-parts.js');
    const disable=()=>{
      if(s.partsWorker!==worker) return;
      worker.terminate();
      s.partsWorker=s.parts=null;
      s.canSegment=false;
    };
    worker.onerror=disable;
    worker.onmessage=({data})=>{
      if(s.partsWorker!==worker) return;
      if(data.error) {disable();return;}
      if(!data.ready) {
        if(s.anchorTime===data.time) data.pose=s.partsPose;
        s.parts=data;
      }
      s.canSegment=true;
    };
  }

  function track(s) {
    const worker=s.worker=new Worker('try-on-worker.js');
    const unavailable=()=>{
      if(s.worker===worker) cameraOnly(s,'Device preview unavailable. Check hardware acceleration in your browser.');
    };
    worker.onerror=unavailable;
    worker.onmessage=({data})=>{
      if(session!==s || s.worker!==worker) return;
      if(data.error!==undefined) { unavailable();return; }
      if(data.ready) { sample(s);return; }
      try {
        if(s.lastPartsTime===s.time) {
          s.anchorTime=s.time;
          s.partsPose=data.points;
        }
        if(s.parts && s.parts.time===s.time) s.parts.pose=data.points;
        data.parts=s.parts;
        const visible=s.mirror.render(s.photo,data,s.time,{width:width.value/100,length:length.value/100});
        if(!stage.classList.contains('streaming')) {
          clearTimeout(s.timeout);
          compare.hidden=canvas.hidden=adjust.hidden=false;
          browse.hidden=!piece.category||piece.category.fitting.length<2;
          stage.classList.remove('preparing');
          stage.classList.add('streaming');
          showModes(s);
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

  async function startDevice(s) {
    const operation=s.operation=new AbortController();
    retry.hidden=true;
    outfit.setAttribute('aria-pressed','true');
    info.textContent=localInfo;
    status.textContent='Preparing your outfit… Face the camera and step back.';
    s.timeout=setTimeout(()=>{
      if(s.operation===operation) cameraOnly(s,'Body tracking took too long to start.');
    },30000);
    try {
      const style=s.style=window.fittingMesh.pattern(piece);
      const image=new Image();
      image.src=style.file;
      await image.decode();
      if(s.operation!==operation) return;
      s.mirror=new window.fittingMesh.Mirror(canvas,style,image);
      track(s);
      try { startParts(s); } catch { /* Pose and silhouette still work. */ }
    } catch {
      if(s.operation===operation) cameraOnly(s,'Device preview needs WebGL and the local fitting files.');
    }
  }

  async function start(facing='user',deviceId) {
    release();
    const s=session={photo:document.createElement('canvas'),sample:document.createElement('canvas')};
    $('fitLocal').hidden=retry.hidden=canvas.hidden=flip.hidden=adjust.hidden=compare.hidden=true;
    info.textContent='Camera preview on this device.';
    if(!window.isSecureContext) {
      fail(s,'This connection doesn’t support camera access. Open the showroom’s HTTPS address in your browser.',false);
      return;
    }
    if(!navigator.mediaDevices?.getUserMedia) {
      fail(s,'Live try-on needs a camera and a supported browser. Open the site in Chrome or Safari.',false);
      return;
    }
    status.textContent='Allow camera access to see your outfit.';
    const config=providers();
    try {
      const camera=deviceId?{deviceId:{exact:deviceId}}:{facingMode:{ideal:facing}};
      let stream;
      try {
        stream=await navigator.mediaDevices.getUserMedia({
          audio:false,video:{...camera,width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30}}
        });
      } catch(error) {
        if(session!==s || error.name!=='OverconstrainedError') throw error;
        stream=await navigator.mediaDevices.getUserMedia({audio:false,video:true});
      }
      if(session!==s) { stopTracks(stream); return; }
      if(document.hidden) {
        stopTracks(stream);
        fail(s,'Return to the showroom and try again to start your camera.');
        return;
      }
      s.stream=stream;
      const track=stream.getVideoTracks()[0];
      track.addEventListener('ended',()=>fail(s,'Camera disconnected. Reconnect it to continue.'));
      const settings=track.getSettings();
      s.facing=settings.facingMode||facing;
      stage.classList.toggle('selfie',s.facing==='user');
      video.srcObject=stream;
      s.timeout=setTimeout(()=>fail(s,'The camera did not start. Check the camera and try again.'),20000);
      status.textContent='Starting camera…';
      await video.play();
      if(session!==s) return;
      clearTimeout(s.timeout);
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

    if(location.protocol==='file:') {
      $('fitLocalLink').href=itemLink();
      $('fitLocal').hidden=false;
      status.textContent='Camera ready. Start the showroom to load the fitting tools.';
      return;
    }
    s.config=await config;
    if(session!==s) return;
    if(canTryCloud) showModes(s);
    startDevice(s);
  }

  function label(item) {
    dismissCloud();
    $('fitName').textContent=item.name;
    $('fitIndex').textContent=item.category ? ' · '+(item.category.fitting.indexOf(item)+1)+' / '+item.category.fitting.length : '';
  }

  // Reuse the live stream, pose history and renderer when moving along a rail.
  async function tryAnother(direction) {
    const s=session;
    if(!s || s.swapping || !piece.category || browse.hidden) return;
    const choices=piece.category.fitting;
    const next=choices[(choices.indexOf(piece)+direction+choices.length)%choices.length];
    const cloud=s.cloud;
    dismissCloud();
    s.swapping=true;
    try {
      if(cloud) {
        info.textContent='Changing to '+next.name+'\u2026';
        await cloud.client.change(next.id);
        if(session!==s || s.cloud!==cloud) return;
      } else {
        const style=window.fittingMesh.pattern(next);
        const image=new Image();
        image.src=style.file;
        await image.decode();
        if(session!==s || !s.mirror) return;
        s.mirror.setGarment(style,image);
        s.style=style;
      }
      if($('rackPreview').open && $('rackTry').dataset.try===piece.id) {
        window.garmentRail.changePiece(direction,next);
      }
      piece=next;
      label(piece);
      setOriginal(false);
      showModes(s);
      info.textContent=cloud?.time||localInfo;
    } catch {
      if(session===s && s.cloud===cloud) info.textContent='Could not load that garment. Try again.';
    } finally { s.swapping=false; }
  }

  function close() {
    release();
    dialog.close();
  }
  $('fitClose').onclick=close;
  $('fitPrev').onclick=()=>tryAnother(-1);
  $('fitNext').onclick=()=>tryAnother(1);
  dialog.addEventListener('cancel',e=>{
    e.preventDefault();
    if(!cloudPanel.hidden) $('fitCloudDismiss').click();
    else close();
  });
  dialog.addEventListener('close',()=>{ if(!dialog.open) release(); });
  flip.onclick=()=>{
    if(session) start(session.facing==='user'?'environment':'user',session.nextId);
  };
  for(const provider of clouds) provider.button.onclick=()=>{if(session) offerCloud(session,provider);};
  cloudStart.onclick=()=>{if(session) startCloud(session);};
  $('fitCloudDismiss').onclick=()=>{
    const button=offer?.button;
    dismissCloud();
    button?.focus({preventScroll:true});
  };
  $('fitCloudKey').onclick=()=>close();
  outfit.onclick=()=>{
    dismissCloud();
    if(!session) return;
    if(!session.cloud && session.operation) {
      setOriginal(false);
      info.textContent=localInfo;
      return;
    }
    useLocal(session);
  };
  retry.onclick=()=>start();
  compare.onclick=()=>setOriginal(!stage.classList.contains('original'));
  $('fitReset').onclick=reset;
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden && session?.stream) fail(session,'Camera paused while you were away. Try again to restart.');
  });
  window.addEventListener('pagehide',close);
  window.tryOn={
    open(item) {
      if(!item || dialog.open) return;
      piece=item;
      reset();
      label(item);
      dialog.showModal();
      start();
    }
  };
})();
