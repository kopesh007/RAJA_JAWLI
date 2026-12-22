// Imported from the loopback server only after the shopper chooses Start.
import {
  XmaxClient,XmaxConfiguration,XmaxEnvironment,RealtimeConfiguration,RealtimeModel,
  RealtimeContext,RealtimeVideoFormat,XmaxRealtimeVideoView,VideoContentMode
} from './sdk.js';

const root='api/try-on/xmax/';
const headers={'X-Showroom':'try-on'};
const notices={
  Forbidden:'Xmax declined the developer key. Check the account settings.',
  RateLimited:'Xmax is busy. Please try again shortly.',
  MissingKey:'Set up Xmax in the local showroom first.',
  UnknownItem:'This garment is unavailable for Xmax.',
  UPLOAD_ERROR:'Xmax could not upload the garment. Please retry.',
  UNSAFE_IMAGE:'Xmax declined this garment image. Try another piece.',
  NETWORK_ERROR:'Check your connection and retry Xmax.',
  RTC_ERROR:'Xmax could not establish a live video connection.',
  NO_FRAME:'Xmax returned no visible video. Device preview resumed.',
  TIMEOUT:'Xmax took too long to connect. Please retry.'
};

// An RTC track can exist before the browser has presented any video.
// Keep the camera visible until the SDK confirms the first displayed frame.
async function showTrack(view,track,signal) {
  let timeout;
  const {promise,resolve,reject}=Promise.withResolvers();
  const cancel=()=>reject(signal.reason);
  signal.addEventListener('abort',cancel,{once:true});
  try {
    signal.throwIfAborted();
    const failed=()=>reject(Object.assign(Error('No visible video'),{code:'NO_FRAME'}));
    timeout=setTimeout(failed,5000);
    view.frameDisplayHandler=()=>{
      if(view.element.clientHeight && view.element.clientWidth) resolve();
      else failed();
    };
    view.track=track;
    await promise;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort',cancel);
    view.frameDisplayHandler=undefined;
  }
}

async function request(action,id,signal) {
  const response=await fetch(root+action+'/'+encodeURIComponent(id),{
    method:'POST',headers,signal,cache:'no-store'
  });
  const body=await response.json();
  if(!response.ok) throw Object.assign(Error('Xmax request failed'),{code:body.error});
  return body;
}

function prompt(garment) {
  if(garment.description.startsWith('Indian saree set.')){
    return 'Dress the person in both pieces of the Indian saree set in the reference. '+
      'Replace their current top with the matching fitted short-sleeved blouse, including the neckline and both sleeves with border trim. '+
      'Wrap the saree around the waist with front pleats and drape the pallu diagonally across the blouse over one shoulder. '+
      'Keep the blouse visible under the pallu, including in close-ups. Match the fabric, colours and motifs as the person moves. '+
      'Preserve the face, hair, hands, pose, body shape and background.';
  }
  const target=garment.subcategory==='tops'?'shirt':
    garment.subcategory==='bottoms'?'trousers':'outfit';
  return 'Replace only the person’s '+target+' with the clothing in the reference image. '+
    garment.description+' Match the fabric, pattern, colours and trim. Drape it naturally as the person moves. '+
    'Keep the face, body shape, hands, other clothing and background unchanged. Omit the hanger.';
}

export async function connect({stream,product,signal,container,onTime,onEnd,onStatus}) {
  let handle,manager,view,clock,deadline,ready=false,closed=false;
  const mount=document.createElement('div');
  mount.className='xmax-view';
  mount.setAttribute('aria-label','Xmax AI preview');
  function cleanup() {
    if(closed) return;
    closed=true;
    clearInterval(clock);
    clearTimeout(deadline);
    if(handle) void fetch(root+'stop',{
      method:'POST',headers:{...headers,'X-Session-Id':handle},keepalive:true
    }).catch(()=>{});
    if(manager) void manager.close().catch(()=>{});
    if(view) {
      view.track=undefined;
      view.detach();
    }
    mount.remove();
  }
  signal.throwIfAborted();
  signal.addEventListener('abort',cleanup,{once:true});
  const track=stream.getVideoTracks()[0];
  if(track?.readyState!=='live') throw Error('Camera stopped');
  try {
    const start=await request('start',product,signal);
    handle=start.handle;
    signal.throwIfAborted();
    const client=new XmaxClient(new XmaxConfiguration({
      apiKey:start.temporaryApiKey,environment:XmaxEnvironment.global
    }));
    const storage=client.createStorageService();
    const images=new Map();
    async function context(id,garment) {
      if(images.has(id)) return images.get(id);
      garment??=await request('prepare',id,signal);
      signal.throwIfAborted();
      const data=await (await fetch(garment.garment_image,{signal})).blob();
      signal.throwIfAborted();
      const image=await storage.uploadImage({data,fileName:id+'.jpg',contentType:'image/jpeg'});
      signal.throwIfAborted();
      const result=new RealtimeContext({prompt:prompt(garment),referencePath:image.url});
      images.set(id,result);
      return result;
    }

    onStatus('Preparing your garment for Xmax…');
    deadline=setTimeout(()=>onEnd('timeout'),30000);
    const first=await context(product,start);
    signal.throwIfAborted();
    onStatus('Connecting to Xmax Flash…');
    manager=client.createRealtimeManager(new RealtimeConfiguration({model:RealtimeModel.x2_2_flash}));
    await manager.setStateListener(state=>{
      if(ready && !closed && (state.reason?.kind==='failure'||state.connectionState==='Idle')) {
        onEnd('disconnected');
      }
    });
    signal.throwIfAborted();
    // The SDK clones this video track. Local preview keeps the original without
    // opening a second camera or requesting microphone access.
    const {width,height,frameRate}=track.getSettings();
    const localStream=await manager.createExternalVideoStream({
      videoTrack:track,videoFormat:new RealtimeVideoFormat({width,height,fps:Math.round(frameRate||30)})
    });
    signal.throwIfAborted();
    clearTimeout(deadline);
    const end=performance.now()+start.limit*1000;
    deadline=setTimeout(()=>onEnd('time_limit'),start.limit*1000);
    const generate=context=>manager.startGeneration({localStream,context});
    const remote=await generate(first);
    signal.throwIfAborted();
    if(!remote.videoTrack) throw Error('No result track');
    mount.style.opacity='0';
    container.replaceChildren(mount);
    container.hidden=false;
    view=new XmaxRealtimeVideoView({videoContentMode:VideoContentMode.fit,isInteractionEnabled:false,fadeInDurationMs:0});
    // The SDK absolutely positions its video layers. Its root has no intrinsic height.
    view.element.style.height='100%';
    view.element.style.width='100%';
    view.attach(mount);
    await showTrack(view,remote.videoTrack,signal);
    signal.throwIfAborted();
    mount.style.opacity='1';
    ready=true;
    // Connection time still counts towards the original 30-second cap.
    const tick=()=>onTime(Math.max(0,(end-performance.now())/1000));
    tick();
    clock=setInterval(tick,1000);
    return {
      async change(id) {
        const next=await context(id);
        signal.throwIfAborted();
        // Reuse the current RTC session and its original deadline.
        const updated=await generate(next);
        signal.throwIfAborted();
        if(updated.videoTrack && updated.videoTrack!==view.track) view.track=updated.videoTrack;
      }
    };
  } catch(error) {
    cleanup();
    throw Object.assign(Error('Xmax unavailable'),{notice:notices[error.code]});
  }
}
