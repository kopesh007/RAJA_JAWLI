(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const root = document.documentElement;
  const main = $('home'), stage = $('stage'), photo = $('photography');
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
  const inside = .37, welcomeStop=inside;
  const stops = [inside,.515,.69,1];
  const frames = [116,150,194,300];
  const walkPosition = p => clamp((p-inside)/(1-inside));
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
  let current = -1, progress = 0, target = 0, scrollRange, w, h, ribbonHeight;
  const surface = $('walkFrames');
  let player, framePosition=52, paintedFrame=52;
  let desiredFrame = 52, failed = false, animation, ticking = false, lastTime;
  let poster = 'exterior', cue = '';
  function measure() {
    paintedMs = -1;
    w = stage.clientWidth;
    h = stage.clientHeight;
    ribbonHeight = ticker.offsetHeight;
    scrollRange = Math.max(1, main.offsetHeight - main.firstElementChild.offsetHeight);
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
    $('nextScene').setAttribute('aria-label',i===3?'Return to the entrance':'Next scene');
    $('nextScene').querySelector('use').setAttribute('href',i===3?'#return':'#arrow');
    $('scrollHint').hidden = i!==0 && !animation?.tour;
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
    const hint = 1-smooth(fabricMs/220);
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
    if (main.inert!==opening) {
      root.classList.toggle('opening',opening);
      main.inert = opening;
    }
    if (!opening) return;
    paintFabric();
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
    // As the silk drops, move through the wide view toward the scroll position.
    // Even a single wheel tick reveals a moving facade instead of a still poster.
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

  function stop() {
    const guided = animation?.tour;
    animation = null;
    if (!guided) return;
    stage.classList.remove('guided');
    $('scrollHint').hidden = current!==0;
    $('scrollHint').setAttribute('aria-label','Scroll to explore the showroom');
    tourBtn.querySelector('span').textContent = 'Store Tour';
    tourBtn.querySelector('use').setAttribute('href','#arrow');
  }
  function tick(now) {
    ticking = false;
    const dt = Math.max(1,Math.min(60, now - (lastTime || now-16)));
    lastTime = now;
    if (animation) {
      const t = clamp((now-animation.start)/animation.duration);
      const eased = animation.tour ? t : smooth(t);
      target = mix(animation.from,animation.to,eased);
      window.scrollTo(0,Math.round(scrollRange*target));
      if (t===1) stop();
    }
    // One gesture releases the whole cloth. Further scroll input is retained
    // while it falls, so fast swipes still show the building on the way in.
    const endMs = target>0 ? fullMs : 0;
    if (motion.matches) fabricMs = endMs;
    else fabricMs = Math.min(fullMs,Math.max(0,fabricMs+(target>0 ? dt : -dt)));
    const falling = fabricMs<fullMs && target>0;
    const destination = falling ? Math.min(target,exteriorStop) : target;
    const distance = destination-progress;
    const direct = motion.matches || animation || Math.abs(distance)<.00004;
    let next = direct ? destination : mix(progress,destination,1-Math.exp(-dt/76));
    if (!motion.matches && !animation && progress<doorway && distance>0) {
      next = Math.min(next,progress+dt*.00038);
    }
    if (!direct && progress>=doorway && target>0) {
      // A wheel detent should move several consecutive pictures, not skip
      // straight to the last one. Catch up more quickly on a large swipe.
      const speed = .17 + Math.abs(distance)*1.65;
      const stride = Math.min(Math.abs(distance)*(1-Math.exp(-dt/82)),speed*dt/1000);
      next = progress + Math.sign(distance)*stride;
    }
    render(next);
    if (animation || fabricMs!==endMs || Math.abs(target-progress)>.00003) queue();
    else lastTime = 0;
  }
  function queue() {
    if (!ticking) { ticking = true; requestAnimationFrame(tick); }
  }
  function jump(p, tour=false) {
    stop();
    target = clamp(p);
    if (motion.matches) {
      window.scrollTo(0,Math.round(scrollRange*target));
      fabricMs = target>0 ? fullMs : 0;
      render(target);
      return;
    }
    animation = {
      start:performance.now(), from:progress, to:target, tour,
      duration:tour ? 9600*(1-walkPosition(progress)) : 480+Math.abs(progress-target)*850
    };
    if (tour) {
      stage.classList.add('guided');
      $('scrollHint').hidden = false;
      $('scrollHint').setAttribute('aria-label','Pause tour');
      tourBtn.querySelector('span').textContent = 'Pause Tour';
      tourBtn.querySelector('use').setAttribute('href','#pause');
    }
    queue();
  }
  function tour(restart=false) {
    if (animation?.tour && !restart) { stop(); return; }
    if (restart || progress>.985) {
      render(welcomeStop);
      window.scrollTo(0,Math.round(scrollRange*welcomeStop));
    }
    jump(1,true);
  }
  function step(delta) {
    const position = animation && !animation.tour ? animation.to : Math.max(progress,target);
    if (position < inside) {
      const stopAt = delta>0 ? (position===0 ? exteriorStop : welcomeStop) :
        (position>exteriorStop+.002 ? exteriorStop : 0);
      jump(stopAt);
      return;
    }
    const from = animation && !animation.tour ? Math.round(segment(position)) : current;
    const next = from+delta;
    jump(next<0 ? exteriorStop : next>3 ? 0 : stops[next]);
  }
  advance.onclick = () => step(1);
  $('backScene').onclick = () => step(-1);
  $('nextScene').onclick = () => step(1);
  $('scrollHint').onclick = () => animation?.tour ? stop() : step(1);
  window.addEventListener('scroll', () => {
    if (animation) return;
    target = clamp(scrollY / scrollRange);
    queue();
  },{passive:true});
  ['wheel','touchstart','pointerdown'].forEach(event => {
    window.addEventListener(event,e => {
      if (event==='wheel' || !e.target.closest('[data-action="tour"],#scrollHint')) stop();
    },{passive:true});
  });
  document.addEventListener('keydown', e => {
    if ($('panel').open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
      e.preventDefault();
      step(e.key==='ArrowLeft'?-1:1);
    } else if (['Tab','Escape','PageDown','PageUp','Home','End',' ','ArrowUp','ArrowDown'].includes(e.key)) stop();
  });
  window.addEventListener('resize', () => {
    measure();
    if (!animation) target = clamp(scrollY/scrollRange);
    render(progress);
    queue();
  });
  motion.addEventListener('change', () => {
    stop(); measure();
    if (motion.matches) video.classList.remove('ready');
    else {
      if (!silk.src && !limited) silk.src = 'assets/silk.webp';
      startPlayer();
    }
    target = progress;
    fabricMs = target>0 ? fullMs : 0;
    window.scrollTo(0,Math.round(progress*scrollRange));
    render(progress);
  });
  window.showroom = {src, stop, tour, home:()=>jump(0), stillMode:()=>motion.matches||limited};

  function resetEntrance() {
    stop();
    measure();
    window.scrollTo(0,0);
    target = 0;
    fabricMs = 0;
    render(0);
  }
  window.addEventListener('pageshow', e => {
    if (e.persisted) resetEntrance();
  });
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
