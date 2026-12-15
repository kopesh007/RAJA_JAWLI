(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const root = document.documentElement;
  const main = $('home'), stage = $('stage'), photo = $('photography');
  const viewport = main.querySelector('.viewport'), screens = $('screens');
  const experience = main.querySelector('.experience'), archive = $('collections');
  const topbar = viewport.querySelector('.topbar');
  const homeLink = main.querySelector('.home-link'), archiveLink = main.querySelector('nav [data-action="archive"]');
  const video = $('walk'), still = $('still');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const limited = navigator.connection?.saveData;
  const small = matchMedia('(max-width: 800px)').matches;
  const src = 'assets/showroom' + (small ? '-small' : '') + '.mp4';
  const chapters = Array.from(document.querySelectorAll('.chapter'));
  const pins = document.querySelector('.pins');
  const tourBtn = document.querySelector('.tour-btn');
  const intro = $('intro'), drape = $('drape'), advance = $('advance');
  const ticker = document.querySelector('.ticker');
  const clamp = x => Math.max(0, Math.min(x, 1));
  const smooth = x => (x = clamp(x), x*x*(3-2*x));
  const mix = (a,b,p) => a+(b-a)*p;
  const stills = ['welcome', 'aisle', 'drape', 'closeup'];
  // Anchor each scene to its visual landmark. Distance follows the walk,
  // including the seated turn, with no stationary span behind the headline.
  const exteriorStop = .055, doorway = .225;
  const inside = .37;
  const stops = [inside,.515,.69,1];
  const frames = [116,150,194,300];
  function segment(p) {
    const i=p<stops[1] ? 0 : p<stops[2] ? 1 : 2;
    return i+clamp((p-stops[i])/(stops[i+1]-stops[i]));
  }
  // Shared endpoint velocities keep the camera continuous across chapter changes.
  const knots=[doorway,...stops], landmarks=[77,...frames];
  const rates=[(77-58)/doorway,250,240,305,338];
  const at = position => {
    if (position<doorway) return mix(58,77,position/doorway);
    const i=position<inside ? 0 : Math.min(3,1+Math.floor(segment(position)));
    const length=knots[i+1]-knots[i], t=clamp((position-knots[i])/length);
    return mix(landmarks[i],landmarks[i+1],smooth(t))+
      length*t*(1-t)*((1-t)*rates[i]-t*rates[i+1]);
  };
  let current = -1, progress = 0, stepSize, overflow, w, h, ribbonHeight;
  const surface = $('walkFrames');
  let player, framePosition=52, paintedFrame=52;
  let desiredFrame = 52, failed = false, guided = false, ticking = false, lastTime;
  let poster = 'exterior', cue = '';
  function measure() {
    paintedMs = -1;
    w = stage.clientWidth;
    h = stage.clientHeight;
    ribbonHeight = ticker.offsetHeight;
    stepSize = $('travel').offsetHeight / last;
    overflow = Math.max(0, archive.offsetHeight - viewport.offsetHeight);
    main.style.setProperty('--extra-height',overflow+'px');
  }

  // Keep the entire sign and doorway in the phone crop before following the model.
  function framePhoto(f) {
    const aspect = 16/9;
    const portrait = w/h < 1.17;
    const pair = portrait ? smooth((f-157)/55) : 0;
    const extra = ribbonHeight*(1-smooth((f-94)/22));
    const full = h+extra;
    const facade = 1-smooth((f-58)/25);
    // Keep the optical push continuous between the early, closely spaced frames.
    const push = smooth((f-52)/10) * (1-smooth((f-62)/16));
    photo.style.transform = push && !motion.matches ? 'scale('+(1+.032*push)+')' : '';
    const height = mix(mix(full,Math.min(full,w*.99),facade),Math.min(h,w*.81),pair);
    const top = (full-height)*(facade>0 ? .48 : .31);
    photo.style.setProperty('--extra',extra+'px');
    photo.classList.toggle('facade',facade>0 && top>.5);
    const visible = Math.min(1, w/(height*aspect));
    const follow = f < 116 ? mix(.5,.85,smooth((f-78)/32)) :
      f < 150 ? mix(.85,.71,(f-116)/34) : mix(.71,.60,clamp((f-150)/44));
    const sign = Math.max(.61,Math.min(.79,.218/visible));
    const anchor = f < 116 ? mix(.5,sign,smooth((f-78)/32)) : mix(sign,.6,smooth((f-116)/35));
    const focus = portrait ? mix(clamp((follow - visible*anchor)/(1-visible || 1)),.5,pair) : .5;
    const y = (.5-.14*facade)*(1-smooth((f-148)/55));
    photo.style.setProperty('--focus-x', focus*100+'%');
    photo.style.setProperty('--focus-y', y*100+'%');
    photo.style.setProperty('--media-h', height+'px');
    photo.style.setProperty('--inset', top+'px');
    photo.classList.toggle('matte', pair>0 && top>.5);
    if (f >= 250) {
      const width = Math.max(w,height*aspect);
      const fullHeight = width/aspect;
      const x = mix(.335,.301,(f-250)/50);
      [x,1-x+.05].forEach((px,i) => {
        const btn = pins.children[i];
        const markerY = fullHeight*(i ? .495 : .46);
        btn.style.left = (w/2 + width*(px-.5))+'px';
        btn.style.top = (top + markerY)+'px';
        btn.style.setProperty('--label-offset',height-markerY+26+'px');
      });
    }
  }
  function changeScene(i) {
    if (i===current) return;
    current = i;
    stage.dataset.side = i;
    chapters.forEach((chapter,n) => {
      chapter.classList.toggle('current', n===i);
      chapter.inert = i!==n;
      chapter.setAttribute('aria-hidden', i!==n);
    });
    pins.classList.toggle('on', i===3);
    pins.inert = i!==3;
    pins.setAttribute('aria-hidden', i!==3);
    $('number').textContent = '0'+(1+i);
    $('backScene').disabled = false;
    $('backScene').setAttribute('aria-label',i===0?'Return to the building':'Previous scene');
    $('nextScene').setAttribute('aria-label',i===3?'Explore collections':'Next scene');
    $('nextScene').querySelector('use').setAttribute('href',i===3?'#down':'#arrow');
    $('scrollHint').hidden = i!==0 && !guided;
    $('sceneStatus').textContent = 'Scene '+(i+1)+' of 4. '+chapters[i].querySelector('h1,h2').textContent;
  }

  // Keep the logo still. The falling textile hides the cut to the exterior
  // exactly when its embroidered edge and the lower hem are both offscreen.
  const curtain = $('curtain'), ctx = curtain.getContext('2d');
  const silk = new Image();
  const coverMs = 625, fallMs = 715, fullMs = coverMs+fallMs;
  let fabricMs = 0, paintedMs = -1;
  function paintFabric() {
    if (paintedMs===fabricMs) return;
    paintedMs = fabricMs;
    const active = fabricMs>0 && fabricMs<fullMs;
    const textured = ctx && silk.complete && silk.naturalWidth>0;
    curtain.hidden = !active || !textured;
    drape.hidden = fabricMs>=coverMs;
    drape.style.opacity = textured ? 1 : 1-smooth(fabricMs/coverMs);
    const hint = 1-smooth(fabricMs/220) + smooth((fabricMs-fullMs+200)/200);
    advance.style.setProperty('--hint',hint);
    advance.style.pointerEvents = hint>.15 ? 'auto' : 'none';
    if (!active || !textured) return;

    const ratio = Math.min(1.5,devicePixelRatio,1900/w);
    const cw = Math.round(w*ratio), ch = Math.round((h+ribbonHeight)*ratio);
    if (curtain.width!==cw || curtain.height!==ch) {
      curtain.width = cw;
      curtain.height = ch;
    }
    const width = Math.max(cw,ch*1.18*silk.naturalWidth/silk.naturalHeight);
    const height = width*silk.naturalHeight/silk.naturalWidth;
    const down = clamp(fabricMs/coverMs);
    const away = clamp((fabricMs-coverMs)/fallMs);
    const offset = mix(-height-ch*.12,-ch*.10,smooth(down)) + ch*1.23*Math.pow(away,1.7);
    const phase = fabricMs+290;
    ctx.clearRect(0,0,cw,ch);
    const strip = Math.ceil(cw/215);
    for (let x=0;x<cw;x+=strip) {
      const u = x/cw;
      const hem = ch*(.071*Math.sin(Math.PI*u) + .018*Math.sin(13*u-phase/170)
        + .008*Math.cos(27*u+phase/225));
      const y = offset+hem;
      const sx = (x+(width-cw)/2)/width*silk.naturalWidth;
      ctx.drawImage(silk,sx,0,(strip+1)*silk.naturalWidth/width,silk.naturalHeight,x,y,strip+1,height);
    }
  }
  silk.onload = () => { paintedMs=-1; paintFabric(); };
  if (!motion.matches && !limited) silk.src = 'assets/silk.webp';

  function entrance(p) {
    const opening = p<inside;
    if (main.inert!==opening || root.classList.contains('opening')!==opening) {
      root.classList.toggle('opening',opening);
      main.inert = opening;
    }
    if (!opening) return;
    paintFabric();
    if (fabricMs===fullMs) {
      const visible = 1-smooth((p-exteriorStop)/.05);
      advance.style.setProperty('--hint',visible);
      advance.style.pointerEvents=visible>.15 ? 'auto':'none';
    }
    const outside = fabricMs>=coverMs;
    const next = outside ? 'Enter the showroom' : 'Scroll to enter';
    if (cue!==next) {
      cue = next;
      $('cueLabel').textContent = next;
      $('arrivalStatus').textContent = outside ? 'Outside the Raja showroom' : 'Raja Jawli and Readymades';
    }
  }

  // Coalesce seeks. A slow decoder can finish its current frame before receiving the newest request.
  function seek() {
    if (failed || motion.matches || limited || !video.readyState || video.seeking) return;
    // Seek just inside the chosen frame to avoid decoder rounding at its edge.
    const t = (desiredFrame-1+.2)/30;
    if (Math.abs(video.currentTime-t) > .01) video.currentTime = t;
    else if (video.readyState>=2) video.classList.toggle('ready',desiredFrame!==52);
  }
  function render(p) {
    progress = clamp(p);
    entrance(progress);
    const walk = segment(progress)/3;
    changeScene(walk < .155 ? 0 : walk < .49 ? 1 : walk < .85 ? 2 : 3);
    stage.style.setProperty('--progress', .25+.75*walk);
    // A single wheel tick reveals the facade while the silk is still falling.
    const release = clamp((fabricMs-coverMs)/fallMs);
    framePosition = mix(52,at(progress),smooth(release));
    desiredFrame = Math.round(framePosition);
    paintScene();
  }
  function paintScene() {
    if (player && !motion.matches) {
      if (player.draw(framePosition)) {
        surface.classList.add('ready');
        paintedFrame=framePosition;
        framePhoto(framePosition);
        return;
      }
      if (surface.classList.contains('ready') && Math.abs(paintedFrame-framePosition)<10) return;
    }
    surface.classList.remove('ready');
    const [image,frame] = desiredFrame<66 ? ['exterior',52] :
      desiredFrame<90 ? ['doors',77] : desiredFrame<113 ? ['store',102] : [stills[current],frames[current]];
    if (image!==poster) {
      poster = image;
      still.src = 'assets/'+poster+'.webp';
    }
    if (desiredFrame===52) video.classList.remove('ready');
    framePhoto(motion.matches ? frame : framePosition);
    if (!player) seek();
  }
  video.addEventListener('error', () => {
    failed = true;
    video.classList.remove('ready');
    render(progress);
  });
  video.addEventListener('seeked',() => {
    // Show a decoded intermediate frame even if the next seek is already queued.
    if (!failed && !motion.matches && desiredFrame>52 && video.currentTime>=51/30) {
      video.classList.add('ready');
    }
    seek();
  });
  video.addEventListener('loadedmetadata',seek);
  video.addEventListener('loadeddata',seek);
  function loadVideo() {
    if (!video.hasAttribute('src') && !limited && !motion.matches) {
      video.preload = 'auto';
      video.src = src;
      video.load();
    }
  }
  function startPlayer() {
    if (motion.matches || limited) return;
    if (!player && window.createWalkPlayer && !video.hasAttribute('src')) {
      try {
        player=window.createWalkPlayer(surface,small,paintScene,()=>{
          player=null;
          surface.classList.remove('ready');
          loadVideo();
          paintScene();
        });
      } catch { player=null; }
    }
    if (player) player.prepare(desiredFrame);
    else loadVideo();
  }

  // Each native scroll interval requests one more scene. Distances never
  // enter the playback clock, including when a fling spans several scenes.
  const walkMs = 5680, handoffMs = 1200;
  const walkEnd = fullMs + walkMs;
  const beats = [0,fullMs,...stops.map(p=>fullMs+walkMs*(p-exteriorStop)/(1-exteriorStop)),walkEnd+handoffMs];
  const last = beats.length-1;
  let time = 0, goal = 0, nativeY = 0, extra = 0, shortcut = false, focusTitle = false;
  let shownOffset = -1;

  function sceneAt(t,dir) {
    const i = beats.findIndex(ms=>ms>=t);
    return dir>0 ? i : beats[i]===t ? i : i-1;
  }
  function syncScroll(index) {
    // Commit only at a stop. This leaves touch inertia and pinch zoom native.
    const y = Math.round(index*stepSize + (index===last ? extra : 0));
    if (Math.abs(scrollY-y)>.5) window.scrollTo(0,y);
    nativeY = window.scrollY;
  }
  function handoff(u) {
    const browsing = u===1, moving = u>0 && !browsing;
    const offset = smooth(u)*(h+ribbonHeight+extra);
    if (shownOffset!==offset) {
      screens.style.transform = offset ? 'translate3d(0,'+(-offset)+'px,0)' : '';
      shownOffset=offset;
    }
    viewport.classList.toggle('changing',moving);
    viewport.classList.toggle('browsing',browsing);
    viewport.classList.toggle('past-heading',browsing && extra>18);
    topbar.inert=moving || (browsing && extra>18);
    archive.classList.toggle('revealed',u>.31);
    experience.inert = u>0;
    archive.inert = !browsing;
    if (browsing!==archiveLink.hasAttribute('aria-current')) {
      (browsing ? homeLink : archiveLink).removeAttribute('aria-current');
      (browsing ? archiveLink : homeLink).setAttribute('aria-current','page');
    }
    if (browsing && focusTitle) {
      focusTitle=false;
      $('archiveTitle').focus({preventScroll:true});
    }
  }
  function present() {
    const u = clamp((time-walkEnd)/handoffMs);
    if (u===1 || time<walkEnd) shortcut=false;
    if (!shortcut) {
      fabricMs = Math.min(time,fullMs);
      const p = time<fullMs ? exteriorStop*smooth(time/fullMs) :
        mix(exteriorStop,1,clamp((time-fullMs)/walkMs));
      if (p!==progress || time<=fullMs || paintedMs===-1) render(p);
    }
    handoff(u);
  }
  function stop() {
    if (!guided) return;
    guided=false;
    goal=time;
    stage.classList.remove('guided');
    $('scrollHint').hidden = current!==0;
    $('scrollHint').setAttribute('aria-label','Scroll to explore the showroom');
    tourBtn.querySelector('span').textContent = 'Store Tour';
    tourBtn.querySelector('use').setAttribute('href','#arrow');
    syncScroll(sceneAt(time,1));
  }
  function tick(now) {
    ticking=false;
    const dt=Math.max(0,Math.min(80,now-(lastTime ?? now)));
    lastTime=now;
    const stride=guided ? dt*(walkEnd-beats[2])/9600 : dt;
    if (motion.matches || Math.abs(goal-time)<=stride) time=goal;
    else time+=Math.sign(goal-time)*stride;
    present();
    if (time!==goal) queue();
    else {
      lastTime=undefined;
      if (guided) stop();
      if (beats.includes(time)) syncScroll(beats.indexOf(time));
    }
  }
  function queue() {
    if (!ticking) { ticking=true; requestAnimationFrame(tick); }
  }
  function requestScene(index) {
    goal=beats[Math.max(0,Math.min(index,last))];
    if (goal<beats[last]) focusTitle=false;
    archive.classList.remove('instant');
    queue();
  }
  function browse() {
    stop();
    extra=0;
    focusTitle=true;
    if (time<walkEnd) {
      // Keep the current photograph in place while the gallery comes up.
      shortcut=true;
      time=walkEnd;
    }
    requestScene(last);
    syncScroll(last);
  }
  function tour(restart=false) {
    if (guided && !restart) { stop(); return; }
    if (restart || time>=walkEnd-90) {
      time=beats[2];
      extra=0;
      present();
      syncScroll(2);
    }
    guided=true;
    stage.classList.add('guided');
    $('scrollHint').hidden=false;
    $('scrollHint').setAttribute('aria-label','Pause tour');
    tourBtn.querySelector('span').textContent='Pause Tour';
    tourBtn.querySelector('use').setAttribute('href','#pause');
    requestScene(last-1);
  }
  function step(dir) {
    stop();
    const from = beats.includes(goal) ? goal : time;
    const index=sceneAt(from,dir)+(beats.includes(from) ? dir : 0);
    if (index===last) focusTitle=true;
    requestScene(index);
  }
  advance.onclick = () => step(1);
  $('backScene').onclick = () => step(-1);
  $('nextScene').onclick = () => step(1);
  $('scrollHint').onclick = () => guided ? stop() : step(1);

  window.addEventListener('scroll', () => {
    const y=Math.max(0,scrollY), delta=y-nativeY;
    if (Math.abs(delta)<.5) return;
    nativeY=y;
    const dir=Math.sign(delta);
    const end=Math.round(last*stepSize);
    extra=Math.min(overflow,Math.max(0,y-end));
    if (guided) stop();
    // Reverse from the visible frame, even when the old input was far ahead.
    if ((goal-time)*dir<0 && y>0 && y<end) {
      const i=sceneAt(time,dir);
      requestScene(i);
      syncScroll(i);
      return;
    }
    const pos=y/stepSize;
    const nearest=Math.round(pos);
    requestScene(Math.abs(y-Math.round(nearest*stepSize))<.5 ? nearest :
      dir>0 ? Math.ceil(pos) : Math.floor(pos));
  },{passive:true});
  ['wheel','touchstart','pointerdown'].forEach(event => {
    window.addEventListener(event,e => {
      if (event==='wheel' || !e.target.closest('[data-action="tour"],#scrollHint')) stop();
    },{passive:true});
  });
  document.addEventListener('keydown', e => {
    if ($('panel').open || $('focusView').open || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
      if (time===beats[last]) return;
      e.preventDefault();
      step(e.key==='ArrowLeft'?-1:1);
    } else if (['Tab','Escape','PageDown','PageUp','Home','End',' ','ArrowUp','ArrowDown'].includes(e.key)) stop();
  });

  function resize() {
    measure();
    extra=Math.min(extra,overflow);
    render(progress);
    handoff(clamp((time-walkEnd)/handoffMs));
    if (!guided && beats.includes(goal)) syncScroll(beats.indexOf(goal));
  }
  window.addEventListener('resize',resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(archive);
  motion.addEventListener('change', () => {
    stop();
    if (motion.matches) video.classList.remove('ready');
    else {
      if (!silk.src && !limited) silk.src = 'assets/silk.webp';
      startPlayer();
    }
    resize();
    queue();
  });

  function resetEntrance() {
    stop();
    measure();
    shortcut=focusTitle=false;
    extra=0;
    const direct=location.hash==='#collections';
    archive.classList.toggle('instant',direct);
    time=goal=direct ? beats[last] : 0;
    syncScroll(direct ? last : 0);
    present();
  }
  function home() {
    if (location.hash==='#collections') history.replaceState(null,'',location.pathname+location.search);
    resetEntrance();
    advance.focus({preventScroll:true});
  }
  window.showroom = {src,stop,tour,home,browse,stillMode:()=>motion.matches||limited};
  window.addEventListener('pageshow', e => {
    if (e.persisted) resetEntrance();
  });
  window.addEventListener('hashchange',resetEntrance);
  const repeat = $('repeat');
  const labels = repeat.innerHTML;
  if (repeat.offsetWidth < Math.max(1920,innerWidth)) repeat.innerHTML += labels;
  const second = repeat.cloneNode(true);
  second.removeAttribute('id');
  repeat.after(second);
  $('tickerToggle').onclick = e => {
    const paused = document.querySelector('.ticker').classList.toggle('paused');
    e.currentTarget.setAttribute('aria-label',(paused?'Play':'Pause')+' scrolling ribbon');
    e.currentTarget.querySelector('use').setAttribute('href',paused?'#play':'#pause');
  };
  resetEntrance();
  startPlayer();
})();
