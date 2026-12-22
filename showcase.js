(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const selection=window.showroomSelection,rail=$('occasionCards'),stage=$('reelStage');
  const viewer=$('filmViewer'),detail=$('pieceViewer'),big=$('bigFilm');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const rupees=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0});
  const price=p=>rupees.format(p.price);
  const wrap=(i,n)=>(i%n+n)%n;
  const pad=n=>String(n).padStart(2,'0');
  const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
  const handset='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M7 3H4a2 2 0 0 0-2 2c.5 9 8 16.4 17 17a2 2 0 0 0 2-2v-3l-5-2-2 2c-3-1.4-5.6-4-7-7l2-2z"/></svg>';
  let data=window.showcaseDefaults,active=0,paused=reduced.matches||!!navigator.connection?.saveData,inView=false;
  const product=id=>data.products.find(p=>p.id===id);
  function el(tag,cls,text){
    const node=document.createElement(tag);if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    return node;
  }
  function photo(p){
    const img=el('img');img.src=p.image;img.alt='';img.draggable=false;img.loading='lazy';return img;
  }
  function updateButtons(){
    document.querySelectorAll('[data-picked]').forEach(b=>{
      const p=product(b.dataset.picked);
      if(!p)return;
      const saved=selection.saved(p.id);
      b.setAttribute('aria-label',(saved?'Unsave ':'Save ')+p.title);b.setAttribute('aria-pressed',String(saved));
    });
  }
  function heart(p){
    const b=el('button','rj-heart');b.innerHTML=icon('heart');b.dataset.picked=p.id;
    b.onclick=()=>{selection.save(p.id);updateButtons();};return b;
  }
  function call(p){
    const link=el(data.phone?'a':'button','rj-call');
    link.innerHTML=handset+(data.phone?'Call':'Call info');
    link.setAttribute('aria-label','Call about '+p.title);
    if(data.phone)link.href='tel:'+data.phone;
    else link.onclick=()=>openProduct(p);
    return link;
  }
  function openProduct(p){
    $('pieceImage').src=p.image;$('pieceImage').alt=p.title;
    $('pieceTitle').textContent=p.title;$('pieceFabric').textContent=p.label;
    $('piecePrice').textContent=price(p)+(p.sample?' · Sample price':'');
    $('pieceCallNote').hidden=!!data.phone;
    const buttons=$('pieceActions'),add=el('button','rj-bag',selection.inBag(p.id)?'View bag':'Add to bag');
    add.onclick=()=>{
      if(selection.inBag(p.id)){detail.close();selection.bag();return;}
      selection.add(p.id);add.textContent='View bag';
    };
    const tryOn=el('button','rj-bag','Try On');
    tryOn.dataset.try='show-'+p.id;
    tryOn.setAttribute('aria-haspopup','dialog');
    buttons.replaceChildren(add,tryOn,heart(p));
    if(data.phone)buttons.append(call(p));
    updateButtons();
    detail.showModal();
  }
  $('pieceClose').onclick=()=>detail.close();
  detail.onclick=e=>{if(e.target===detail)detail.close();};
  window.shopCards={
    open(id){const p=product(id);if(p)openProduct(p);},
    panelCard(p,isBag){
      const row=el('article','look');row.dataset.id=p.id;
      const item=el('button'),box=el('span','piece');box.append(photo(p));
      item.dataset.showItem=p.id.slice(5);
      item.append(box,el('span','look-title',p.title+' · '+price(p)+(p.sample?' (sample)':'')));
      const save=el('button','fav');save.dataset.action='favorite';save.dataset.id=p.id;
      save.setAttribute('aria-label','Save '+p.title);save.setAttribute('aria-pressed',String(selection.saved(item.dataset.showItem)));
      save.innerHTML=icon('heart');row.append(item,save);
      if(isBag){const remove=el('button','text-link','Remove');remove.dataset.action='remove';remove.dataset.id=p.id;row.append(remove);}
      return row.outerHTML;
    }
  };
  $('panelContent').addEventListener('click',e=>{
    const b=e.target.closest('[data-show-item]');
    if(b)openProduct(product(b.dataset.showItem));
  });
  $('panel').addEventListener('close',updateButtons);

  // Position is continuous, including across the seam between the first and last looks.
  // Only the settled look exposes its call and save actions.
  let position=0, destination=0, frame=0, drag=null;
  const deck=[];
  const controls=$('occasionControls');
  const offset=i=>wrap(i-position+deck.length/2,deck.length)-deck.length/2;

  function placeCard(card,i){
    const x=offset(i), distance=Math.abs(x);
    const limit=Math.min(3,deck.length/2);
    const edge=Math.min(1,(limit-distance)*2);
    if(edge<=0 && deck.length!==2){
      if(!card.hidden)card.hidden=true;
      return;
    }
    if(card.hidden)card.hidden=false;
    const side=Math.sign(x);
    const turn=Math.min(1,distance);
    const depth=turn*turn*(3-2*turn);
    // The two wings recede toward the center, with their feet just above the hero's.
    const shift=deck.length===2 ? (i-position)*.76 : side*(turn*.755+Math.max(0,distance-1)*.515);
    const scale=1-depth*.362;
    const yaw=deck.length===2 ? -Math.sign(shift) : -side;
    const balance=deck.length===2?' + var(--balance,0%)':'';
    card.style.transform=`translate3d(calc(${shift*100}%${balance}),${depth*9.5}%,0) perspective(var(--lens)) rotateY(${yaw*depth*28}deg) scale(${scale})`;
    card.style.zIndex=String(50-Math.round(distance*10));
    card.style.opacity=deck.length===2?'1':String(edge);
    card.style.setProperty('--glass',Math.max(0,1-distance*2.2));
  }
  function layout(){
    if(deck.length===2)rail.style.setProperty('--pair-shift',((position-.5)*54)+'%');
    deck.forEach(placeCard);
  }
  function lockActions(){
    const card=rail.querySelector('[aria-current=true]');
    if(!card)return;
    if(card.contains(document.activeElement))card.querySelector('.rj-pic').focus({preventScroll:true});
    card.querySelector('.rj-heart').inert=card.querySelector('.rj-value').inert=true;
  }
  function confirmCard(){
    const index=wrap(destination,deck.length);
    const p=data.products[index];
    deck.forEach((card,i)=>{
      const centered=i===index;
      card.setAttribute('aria-current',String(centered));
      const show=card.querySelector('.rj-pic');
      show.tabIndex=centered?0:-1;
      show.setAttribute('aria-label',(centered?'View ':'Select ')+data.products[i].title);
      card.querySelector('.rj-heart').inert=card.querySelector('.rj-value').inert=!centered;
    });
    $('cardIndex').textContent=pad(index+1);
    controls.style.setProperty('--progress',(index+1)/deck.length);
    $('cardStatus').textContent=(index+1)+' of '+deck.length+', '+p.title+', '+price(p)+(p.sample?' sample price':'');
    if(rail.contains(document.activeElement))deck[index].querySelector('.rj-pic').focus({preventScroll:true});
  }
  function moveTo(next){
    if(deck.length<2)return;
    cancelAnimationFrame(frame);
    lockActions();
    destination=deck.length===2 ? wrap(next,2) : next;
    const from=position,start=performance.now();
    const duration=reduced.matches?0:Math.min(640,300+Math.abs(destination-from)*245);
    function advance(now){
      const t=duration?Math.min(1,Math.max(0,(now-start)/duration)):1;
      position=from+(destination-from)*(1-(1-t)**3);
      if(t<1){
        frame=requestAnimationFrame(advance);
        layout();
      }else{
        frame=0;
        position=destination=wrap(destination,deck.length);
        layout();
        confirmCard();
      }
    }
    advance(start);
  }
  function cards(){
    rail.replaceChildren();
    const n=data.products.length;
    $('occasion').hidden=!n;
    controls.hidden=n<2;
    $('cardCount').textContent=pad(n);
    if(!n)return;
    data.products.forEach((p,i)=>{
      const card=el('article','rj-card');
      const show=el('button','rj-pic');
      const image=photo(p);
      image.onerror=()=>{image.hidden=true;card.classList.add('unavailable');};
      show.append(image,el('span','rj-fallback',p.title));

      const tag=el('span','rj-tag');
      const swatch=photo(p);
      const name=el('span');
      name.append(el('small','',p.label),el('strong','',p.title));
      tag.append(swatch,name);
      show.append(tag);
      const value=el('span');
      value.append(el('small','',p.sample?'Sample price':'Price'),el('strong','',price(p)));
      const row=el('div','rj-value');
      row.append(value,call(p));
      card.append(show,heart(p),row);
      show.onclick=()=>{
        const distance=offset(i);
        if(Math.abs(distance)<.5)openProduct(p);
        else moveTo(deck.length===2?i:Math.round(position+distance));
      };
      deck.push(card);
      rail.append(card);
    });
    updateButtons();
    layout();
    confirmCard();
  }
  $('cardPrev').onclick=()=>moveTo(destination-1);
  $('cardNext').onclick=()=>moveTo(destination+1);
  $('occasion').addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||deck.length<2)return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();
      moveTo(destination+(e.key==='ArrowLeft'?-1:1));
    }
  });

  // Let the browser handle vertical scrolling and pinch zoom. Capture a pointer
  // only after it has travelled horizontally, so taps still activate the visible item.
  rail.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||deck.length<2||e.target.closest('.rj-heart,.rj-call'))return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,step:rail.offsetHeight*.8*.68};
  });
  rail.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    const dx=drag.x-e.clientX;
    if(!drag.active){
      if(Math.abs(dx)<7||Math.abs(dx)<Math.abs(e.clientY-drag.y))return;
      rail.setPointerCapture(e.pointerId);
      rail.classList.add('dragging');
      cancelAnimationFrame(frame);
      lockActions();
      drag.active=true;
      drag.from=position;
    }
    drag.delta=dx/drag.step;
    if(!reduced.matches){
      position=drag.from+drag.delta;
      if(deck.length===2)position=Math.min(1,Math.max(0,position));
      layout();
    }
  });
  function release(e){
    // Touch first captures the image. Its loss of capture bubbles when the rail takes over.
    if(drag?.id!==e.pointerId||(e.type==='lostpointercapture'&&e.target!==rail))return;
    const gesture=drag;
    drag=null;
    if(!gesture.active)return;
    rail.classList.remove('dragging');
    const delta=e.type==='pointerup'?gesture.delta:0;
    const snap=Math.abs(delta)>.17&&Math.abs(delta)<.5?Math.sign(delta):delta;
    const target=Math.round(gesture.from+snap);
    moveTo(deck.length===2?Math.max(0,Math.min(1,target)):target);
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])rail.addEventListener(type,release);
  rail.addEventListener('pointerleave',e=>{if(!drag?.active)release(e);});

  // One silent player follows the selected reel. All neighbors are static posters.
  const preview=el('video');
  const current=()=>data.reels[active];
  const duration=seconds=>{
    const t=Math.max(1,Math.round(seconds));
    return Math.floor(t/60)+':'+pad(t%60);
  };
  preview.muted=true;preview.playsInline=true;preview.preload='none';
  preview.setAttribute('aria-hidden','true');
  function playback(){
    const play=$('reelPlay');
    play.innerHTML=icon(paused?'play':'pause');
    play.setAttribute('aria-label',paused?'Play reels':'Pause reels');
    if(!current()||!inView||document.hidden||document.querySelector('dialog[open]')||paused){
      preview.pause();return;
    }
    const src=current().video;
    if(preview.getAttribute('src')!==src)preview.src=src;
    preview.play().catch(error=>{
      if(error.name!=='AbortError'&&current()?.video===src){paused=true;playback();}
    });
  }
  function layoutFilms(){
    const n=data.reels.length,half=Math.floor(n/2);
    for(const [i,node] of [...stage.children].entries()){
      const pos=wrap(i-active+half,n)-half;
      const depth=Math.abs(pos);
      // The wrapping poster should never travel across the center of the gallery.
      const previous=Number(node.dataset.pos);
      if(previous*pos<0 && Math.abs(previous-pos)>half)node.style.transitionProperty='opacity';
      else node.style.removeProperty('transition-property');
      node.dataset.pos=pos;
      node.dataset.depth=depth;
      node.style.setProperty('--side',Math.sign(pos));
      node.style.zIndex=String(5-depth);
      node.inert=depth>2;
      node.setAttribute('aria-current',String(!depth));
      node.setAttribute('aria-label',(depth?'Select ':'Watch ')+data.reels[i].title);
      node.tabIndex=depth?-1:0;
    }
  }
  function choose(index,announce=true){
    const n=data.reels.length;
    if(!n)return;
    active=wrap(index,n);
    const target=stage.children[active];
    layoutFilms();
    if(preview.parentNode!==target){
      preview.pause();preview.removeAttribute('src');preview.load();
      preview.poster=current().image;target.prepend(preview);
    }
    target.querySelector('progress').value=0;
    $('reelIndex').textContent=pad(active+1)+' / '+pad(n)+'   \u00b7   '+current().title;
    if(announce&&!viewer.open)$('reelStatus').textContent=$('reelIndex').textContent;
    if(viewer.open)loadFull();else playback();
  }
  function films(){
    const n=data.reels.length;
    stage.replaceChildren();
    $('films').hidden=!n;
    for(const id of ['reelPrev','reelNext','filmPrev','filmNext'])$(id).hidden=n<2;
    data.reels.forEach((r,i)=>{
      const b=el('button','rj-reel');
      const label=el('span','rj-caption');
      label.append(el('small','',r.label),el('strong','',r.title));
      const meta=el('span','rj-time'),play=el('i');
      meta.append(el('span','','Film '+pad(i+1)),el('span','',duration(r.duration)));
      play.innerHTML=icon('play');
      b.append(photo(r),label,meta,play,el('progress'));
      b.onclick=()=>{if(i===active)full();else choose(i);};
      stage.append(b);
    });
    choose(0,false);
  }
  preview.ontimeupdate=()=>{
    const bar=preview.parentNode?.querySelector('progress');
    if(bar&&preview.duration)bar.value=preview.currentTime/preview.duration;
  };
  preview.onended=()=>{
    if(paused||viewer.open)return;
    // Keep a shopper's target still while they interact with it.
    if(reelDrag||stage.querySelector(':focus-visible')||data.reels.length===1){
      playback();
    }else choose(active+1,false);
  };
  $('reelPlay').onclick=()=>{paused=!paused;playback();};
  $('reelPrev').onclick=$('filmPrev').onclick=()=>choose(active-1);
  $('reelNext').onclick=$('filmNext').onclick=()=>choose(active+1);
  function loadFull(){
    const r=current(),p=product(r.product);
    $('filmError').hidden=true;
    $('currentFilm').textContent=r.title;
    $('shopFilm').hidden=!p;
    if(p)$('shopFilm').textContent='View '+p.title+' · '+price(p)+(p.sample?' (sample)':'');
    big.poster=r.image;big.src=r.video;
    big.play().catch(()=>{});
  }
  big.onerror=()=>{if(viewer.open)$('filmError').hidden=false;};
  function full(){preview.pause();viewer.showModal();loadFull();}
  $('shopFilm').onclick=()=>{
    const p=product(current().product);viewer.close();if(p)openProduct(p);
  };
  $('filmClose').onclick=()=>viewer.close();
  viewer.onclick=e=>{if(e.target===viewer)viewer.close();};
  viewer.onclose=()=>{big.pause();big.removeAttribute('src');big.load();playback();};
  for(const node of [viewer,stage]){
    node.addEventListener('keydown',e=>{
      if(e.target===big||!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();choose(active+(e.key==='ArrowLeft'?-1:1));
      if(node===stage)stage.children[active].focus({preventScroll:true});
    });
  }

  // Capture only horizontal drags. A vertical swipe or a pinch stays native.
  let reelDrag=null;
  stage.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||data.reels.length<2)return;
    reelDrag={id:e.pointerId,x:e.clientX,y:e.clientY};
  });
  stage.addEventListener('pointermove',e=>{
    if(reelDrag?.id!==e.pointerId)return;
    const dx=e.clientX-reelDrag.x,dy=e.clientY-reelDrag.y;
    if(!reelDrag.captured){
      if(Math.abs(dx)<Math.max(7,Math.abs(dy)*1.35))return;
      reelDrag.captured=true;
      stage.setPointerCapture(e.pointerId);
      stage.classList.add('grabbing');
    }
    if(reduced.matches)return;
    const max=stage.children[active].offsetWidth*.5;
    stage.style.setProperty('--drag',Math.max(-max,Math.min(max,dx*.75))+'px');
  });
  function releaseReelDrag(e){
    if(reelDrag?.id!==e.pointerId||(e.type==='lostpointercapture'&&e.target!==stage))return;
    const dx=e.clientX-reelDrag.x,move=reelDrag.captured&&e.type==='pointerup'&&Math.abs(dx)>36;
    reelDrag=null;
    stage.classList.remove('grabbing');
    stage.style.removeProperty('--drag');
    if(move)choose(active+(dx>0?-1:1));
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(event,releaseReelDrag);
  stage.addEventListener('pointerleave',e=>{if(!reelDrag?.captured)releaseReelDrag(e);});
  let finger;
  viewer.addEventListener('touchstart',e=>{
    finger=e.touches.length===1?e.touches[0]:null;
    if(finger&&e.target===big&&finger.clientY>big.getBoundingClientRect().bottom-65)finger=null;
  },{passive:true});
  viewer.addEventListener('touchend',e=>{
    if(!finger)return;
    const end=e.changedTouches[0],dx=end.clientX-finger.clientX,dy=end.clientY-finger.clientY;
    finger=null;
    if(Math.abs(dx)>Math.max(38,Math.abs(dy)*1.35)){
      if(e.cancelable)e.preventDefault();
      choose(active+(dx>0?-1:1));
    }
  },{passive:false});
  new IntersectionObserver(([e])=>{inView=e.intersectionRatio>=.3;playback();},{threshold:.3}).observe(stage);
  const observer=new MutationObserver(playback);
  for(const dialog of document.querySelectorAll('dialog'))observer.observe(dialog,{attributes:true,attributeFilter:['open']});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)big.pause();playback();});
  reduced.onchange=()=>{paused=reduced.matches;playback();};
  // Earlier sections can change height while the catalogue and fonts load.
  const initialHash=location.hash;
  const params=new URLSearchParams(location.search);
  const directSection=['#top-collections','#category-rack','#occasion','#films'].includes(initialHash);
  const initialTarget=directSection&&!params.has('category')&&!params.has('product')&&document.querySelector(initialHash);
  const intent=new AbortController();
  if(initialTarget)for(const type of ['pointerdown','wheel','keydown','touchstart']){
    window.addEventListener(type,()=>intent.abort(),{passive:true,signal:intent.signal});
  }
  $('showroomYear').textContent=new Date().getFullYear();
  function updateFooter(){
    const number=$('showroomNumber');
    for(const link of [number,$('visitCall')]){
      link.hidden=!data.phone;
      if(data.phone)link.href='tel:'+data.phone;
      else link.removeAttribute('href');
    }
    if(data.phone){
      const label=data.phone.replace(/^(\+91)?(\d{5})(\d{5})$/,'$1 $2 $3').trim();
      number.innerHTML=handset;
      number.append(label);
      number.setAttribute('aria-label','Call Raja Jawli and Readymades at '+label);
    }
    document.querySelector('#rjFooter [data-action="featured"]').hidden=$('top-collections').hidden;
  }
  function paint(next){
    data={...window.showcaseDefaults,...next};
    selection.register(data);cards();films();updateFooter();
    for(const link of document.querySelectorAll('a[href="#films"],a[href="#occasion"]')){
      link.hidden=document.querySelector(link.hash).hidden;
    }
    if(initialTarget)document.fonts.ready.then(()=>requestAnimationFrame(()=>{
      if(!intent.signal.aborted&&location.hash===initialHash&&!initialTarget.hidden)initialTarget.scrollIntoView();
      intent.abort();
    }));
  }
  async function load(){
    if(location.protocol==='file:')return data;
    try {
      const response=await fetch('/api/showcase',{cache:'no-store'});
      if(response.status===404)return data;
      if(!response.ok)throw Error();
      return await response.json();
    } catch {
      // Avoid showing sample prices in place of published ones during an outage.
      return {phone:'',silks:[],drapes:[],rack:[],products:[],reels:[]};
    }
  }
  load().then(paint);
})();
