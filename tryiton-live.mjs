// Loaded only after the shopper explicitly opts in to the cloud session.
import {attachStream,connectLiveTryOn} from 'tryiton-live';

const errors={
  MissingKey:'Add the TryItOn API key in .env.local and retry.',
  Forbidden:'TryItOn declined the API key. Check it in the developer dashboard.',
  OutOfCredits:'This account needs more TryItOn credits.',
  LiveTryonBusy:'All live sessions are busy. Try again shortly.',
  LiveTryonUnavailable:'TryItOn is currently unavailable for this account.',
  RateLimited:'TryItOn reached its request limit. Try again later.',
  UnknownItem:'This garment is unavailable for live try-on.'
};

async function request(path,signal) {
  const response=await fetch('api/try-on/tryiton/'+path,{
    method:'POST',headers:{'X-Showroom':'try-on'},cache:'no-store',signal
  });
  const data=await response.json();
  if(!response.ok) {
    const error=new Error('TryItOn request failed');
    error.notice=errors[data.error]||'TryItOn could not prepare this session. Try again later.';
    throw error;
  }
  return data;
}

export async function connect({stream,product,signal,container,onTime,onEnd,onStatus}) {
  const output=document.createElement('video');
  output.setAttribute('aria-label','TryItOn AI preview');
  let detach,live;
  signal.addEventListener('abort',()=>{
    detach?.();
    output.srcObject=null;
    if(live) void live.end();
  },{once:true});

  signal.throwIfAborted();
  if(stream.getVideoTracks()[0]?.readyState!=='live') throw Error('Camera stopped');
  const start=await request('start/'+encodeURIComponent(product),signal);
  signal.throwIfAborted();
  onStatus('Connecting to TryItOn…');
  container.replaceChildren(output);
  live=await connectLiveTryOn(start,{
    camera:stream,
    disclosure:{container,position:'top-left'},
    // In SDK 0.8 the restart controller supplies cancellation during connection.
    // Zero retries prevents a second billable session without another opt-in.
    autoRestart:{signal,maxAttempts:0,getStart:async()=>{throw Error('New consent required');}},
    onStream:media=>{
      if(signal.aborted) return;
      detach?.();
      detach=attachStream(output,media);
    },
    onFailover:()=>{if(!signal.aborted) onStatus('Connecting to the backup stream…');},
    onSecondsLeft:seconds=>{if(!signal.aborted) onTime(seconds);},
    onEnd:({reason})=>{if(!signal.aborted) onEnd(reason);}
  });
  if(signal.aborted) {await live.end();signal.throwIfAborted();}
  onTime(live.secondsLeft);
  return {
    async change(id) {
      const garment=await request('prepare/'+encodeURIComponent(id),signal);
      signal.throwIfAborted();
      await live.switchGarment(garment.id);
    }
  };
}
