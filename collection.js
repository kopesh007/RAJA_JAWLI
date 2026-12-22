(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const panel = $('panel'), content = $('panelContent'), back = $('panelBack');
  const showroom = window.showroom;
  const looks = [
    {
      id:'plum', name:'Deep Plum',
      copy:'Small gold motifs run across the plum drape. A broad floral border frames the shoulder and repeats along the pleats.',
      pairing:'A warm gold blouse picks up the border, with jasmine tucked into the hair.'
    },
    {
      id:'green', name:'Peacock Green',
      copy:'A deep green drape catches the light with rows of gold motifs. A narrow pink edge traces the wide gold border.',
      pairing:'A bright magenta blouse brings out the pink edge, finished with gold earrings and bangles.'
    }
  ];
  const pages = [
    ['aisle','The walk','Two models walking into the showroom in plum and green sarees'],
    ['drape','The drape','The models turning to take their seats'],
    ['portrait','A pair of jewel tones','Seated models in festive sarees'],
    ['details','A closer look at the border','The models looking down at the gold borders'],
    ['closeup','The final portrait','The two sarees paired with gold jewellery']
  ];
  const rail=$('collectionRail');
  const catalog=new Map(looks.map(look=>[look.id,look]));
  const merchandise=new Map();
  const lookup = id => catalog.get(id)||merchandise.get(id);
  const featuredStage=$('featuredStage'), featuredSave=$('featuredSave');
  let cards=[],featuredLooks=[],featuredSlides=[],swatches=[];

  // Product identity belongs to each section. Prepared fitting assets follow
  // the actual image, so reordering or replacing a photo never swaps outfits.
  function portraitItem(row,section){
    const asset=window.showcaseDefaults.products.find(item=>item.image===row.image);
    const fitId=asset?.id||(row.image.startsWith('media/')?'photo-'+section+'-'+row.id:null);
    return {...row,name:row.title,fitId};
  }
  function renderSilks(items){
    cards=items.map((item,i)=>{
      const button=$('silkTemplate').content.firstElementChild.cloneNode(true);
      button.dataset.id=item.id;
      button.style.setProperty('--order',Math.min(i,5));
      const photo=button.querySelector('img');
      if(i>=6)photo.loading='lazy';
      photo.src=item.image;
      button.querySelector('.mood-name').textContent=item.title;
      return button;
    });
    rail.replaceChildren(...cards);
    rail.parentElement.hidden=!cards.length;
    if(!cards.length)document.querySelector('#collections .intro-note').textContent='New collections are coming soon.';
    progress();
  }
  function progress() {
    const width=rail.clientWidth, range=rail.scrollWidth-width;
    $('prevMood').disabled=rail.scrollLeft<=1;
    $('nextMood').disabled=rail.scrollLeft>=range-1;
    rail.nextElementSibling.hidden=range<=1;
    if (width && range>0) {
      const bar=rail.nextElementSibling.style;
      bar.setProperty('--portion',100*width/rail.scrollWidth+'%');
      bar.setProperty('--offset',100*rail.scrollLeft/width+'%');
    }
  }
  function slideRail(direction) {
    if(cards.length<2)return;
    const step=cards[1].offsetLeft-cards[0].offsetLeft;
    rail.scrollBy({left:direction*step,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  rail.addEventListener('scroll',progress,{passive:true});
  new ResizeObserver(progress).observe(rail);
  $('prevMood').onclick=()=>slideRail(-1);
  $('nextMood').onclick=()=>slideRail(1);
  rail.addEventListener('keydown',e=>{
    const i=cards.indexOf(e.target);
    if (i<0 || (e.key!=='ArrowRight' && e.key!=='ArrowLeft')) return;
    e.preventDefault();
    cards[Math.min(cards.length-1,Math.max(0,i+(e.key==='ArrowRight'?1:-1)))].focus();
  });
  const icon = (name,reverse=false) => '<svg aria-hidden="true" class="'+(reverse?'reverse':'')+'"><use href="#'+name+'"/></svg>';
  const button = (action,label,symbol='up-right',id='') =>
    '<button class="cta" data-action="'+action+'" data-id="'+id+'">'+label+' <i>'+icon(symbol)+'</i></button>';
  const textLink = (action,label,id='') =>
    '<button class="text-link" data-action="'+action+'" data-id="'+id+'">'+label+'</button>';

  function read(key) {
    try {
      const ids = JSON.parse(localStorage.getItem('raja.'+key));
      if (Array.isArray(ids)) return new Set(ids.filter(id=>merchandise.has(id)||(key==='bag' ? looks.includes(lookup(id)) : lookup(id))));
    } catch {}
    return new Set();
  }
  const saved = read('saved'), bag = read('bag');
  function updateSaveLabel(button) {
    const active=saved.has(button.dataset.id);
    button.setAttribute('aria-pressed',String(active));
    button.querySelector('span').textContent=active?'Saved to Wishlist':'Save to Wishlist';
  }
  function badges() {
    for (const [key,group] of [['heart',saved],['bag',bag]]) {
      const badge = $(key+'Count');
      badge.textContent = String(group.size);
      badge.hidden = !group.size;
      badge.parentElement.setAttribute('aria-label',(key==='heart'?'Wishlist':'Shopping bag')+', '+group.size+' looks');
    }
    updateSaveLabel(featuredSave);
    updateSaveLabel($('rackSave'));
  }
  function persist() {
    badges();
    try {
      localStorage.setItem('raja.saved',JSON.stringify([...saved]));
      localStorage.setItem('raja.bag',JSON.stringify([...bag]));
    } catch { $('notice').textContent = 'Your selection is available for this visit only.'; }
  }
  function photo(look) {
    if (look.category) return '<span class="piece rack-thumb">'+window.garmentRail.artwork(look).outerHTML+'</span>';
    if (look.image) return '<span class="piece"><img src="'+look.image+'" alt=""></span>';
    return '<span class="piece"><img src="assets/portrait.webp" alt="'+escapeName(look.name)+' saree with a gold border"></span>';
  }
  function escapeName(value) {
    const span=document.createElement('span');
    span.textContent=value;
    return span.innerHTML.replaceAll('"','&quot;');
  }
  function favorite(look) {
    return '<button class="fav" data-action="favorite" data-id="'+look.id+'" aria-pressed="'+saved.has(look.id)+'" aria-label="Save '+escapeName(look.name)+' to wishlist">'+icon('heart')+'</button>';
  }
  function card(look,isBag) {
    if(merchandise.has(look.id))return window.shopCards.panelCard(merchandise.get(look.id),isBag);
    const action = look.category ? 'garment' : look.image ? 'edit' : 'detail';
    return '<article class="look" data-id="'+look.id+'"><button data-action="'+action+'" data-id="'+look.id+'">'+photo(look)+
      '<span class="look-title">'+escapeName(look.name)+icon('up-right')+'</span></button>'+favorite(look)+
      (isBag?textLink('remove','Remove',look.id):'')+'</article>';
  }
  function grid(kind) {
    const isBag = kind==='bag', isSaved = kind==='saved';
    const entries = isBag ? [...bag].map(lookup) : isSaved ? [...saved].map(lookup) : looks;
    if (!entries.length) return '<h3>'+(isBag?'Your bag is empty.':'Save your favourites.')+'</h3><p>'+
      (isBag?'Add the sarees you would like to see in the showroom.':'Tap the heart on a look to keep it here.')+'</p>'+button(isBag?'collection':'archive','Explore Sarees');
    const intro = isBag ? 'Show this selection during your visit or copy the names to share. Adding a look here does not place an order.' :
      isSaved ? 'Your favourite looks and collections.' : 'Explore the two sarees worn in our showroom film.';
    return '<p>'+intro+'</p><div class="panel-grid">'+entries.map(look=>card(look,isBag)).join('')+'</div>'+
      (isBag ? button('copy','Copy selection','arrow') : textLink('lookbook','View the lookbook ↗'));
  }
  function details(look) {
    const inBag = bag.has(look.id);
    return '<article class="feature" data-id="'+look.id+'">'+photo(look)+'<h3>'+escapeName(look.name)+'</h3><p>'+look.copy+'</p><p>'+look.pairing+
      '</p><div class="item-actions">'+button(inBag?'bag':'add',inBag?'View bag':'Add to bag','bag',look.id)+favorite(look)+
      '<button type="button" class="try-button" data-try="'+look.id+'" aria-haspopup="dialog">'+icon('camera')+'Try On</button></div></article>';
  }
  function slide(index) {
    const [file,title,alt] = pages[index];
    return '<figure><img src="assets/'+file+'.webp" alt="'+alt+'"><div class="panel-controls">'+
      '<button data-action="prev" aria-label="Previous photo">'+icon('arrow',true)+'</button>'+
      '<figcaption aria-live="polite"><small>0'+(index+1)+' / 0'+pages.length+'</small>'+title+'</figcaption>'+
      '<button data-action="next" aria-label="Next photo">'+icon('arrow')+'</button></div></figure>';
  }
  // Keep the source in the layout so dismissal always lands in the same slot.
  const view=$('focusView'), portrait=$('focusPortrait'), saveEdit=$('saveEdit');
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
  let lifted=null, flight=null, returning=false;

  function updateSaveButton() {
    const active=saved.has(lifted.dataset.id);
    saveEdit.setAttribute('aria-pressed',active);
    saveEdit.querySelector('span').textContent=active?'Added to Wishlist':'Add to Wishlist';
  }
  function movePortrait(from,to,duration,finish) {
    if (reduceMotion.matches || !portrait.animate) { finish(); return; }
    const center=portrait.getBoundingClientRect();
    function transform(rect) {
      if (!rect) return 'none';
      const dx=rect.left-center.left+(rect.width-center.width)/2;
      const dy=rect.top-center.top+(rect.height-center.height)/2;
      const scaleX=rect.width/center.width, scaleY=rect.height/center.height;
      return 'translate('+dx+'px,'+dy+'px) scale('+scaleX+','+scaleY+')';
    }
    flight=portrait.animate([{transform:transform(from)},{transform:transform(to)}],{
      duration,easing:'cubic-bezier(.22,.75,.18,1)',fill:'both'
    });
    flight.onfinish=()=>{
      flight.cancel();
      flight=null;
      finish();
    };
  }
  function sourceRect() {
    return lifted.querySelector('.portrait,.piece,.featured-photo').getBoundingClientRect();
  }
  function focusCollection(control) {
    if (lifted) return;
    showroom.stop();
    lifted=control;
    const id=control.dataset.id;
    const item=lookup(id);
    const start=sourceRect();
    portrait.querySelector('img').src=item.image;
    view.setAttribute('aria-label',item.name);
    $('editTry').dataset.try=id;
    $('editTry').hidden=!item.fitId;
    updateSaveButton();
    control.classList.add('lifted');
    view.showModal();
    movePortrait(start,null,650,()=>view.classList.add('settled'));
  }
  function releaseCollection() {
    if (!lifted || returning) return;
    returning=true;
    const start=portrait.getBoundingClientRect();
    // A second tap or Escape can reverse a lift before it finishes.
    if (flight) {
      flight.onfinish=null;
      flight.cancel();
      flight=null;
    }
    view.classList.remove('settled');
    movePortrait(start,sourceRect(),470,()=>{
      const trigger=lifted;
      trigger.classList.remove('lifted');
      view.close();
      portrait.querySelector('img').removeAttribute('src');
      lifted=null;
      returning=false;
      if (panel.open && page?.kind==='saved' && !saved.has(trigger.dataset.id)) {
        const offset=content.scrollTop;
        content.innerHTML=grid('saved');
        content.scrollTop=offset;
        refocus({action:'edit',id:trigger.dataset.id});
      } else trigger.focus({preventScroll:true});
    });
  }
  view.addEventListener('click',e=>{
    if (e.target===view) releaseCollection();
  });
  view.addEventListener('cancel',e=>{
    e.preventDefault();
    releaseCollection();
  });
  saveEdit.onclick=()=>{
    if (!view.classList.contains('settled')) return;
    toggleSaved(lifted.dataset.id);
    updateSaveButton();
  };
  function toggleSaved(id) {
    if (saved.has(id)) saved.delete(id); else saved.add(id);
    persist();
  }
  const titles = {
    menu:'Menu',collection:'Festive sarees',detail:'The look',saved:'Wishlist',
    bag:'Showroom bag',film:'The showroom film',story:'Our story',lookbook:'Lookbook'
  };
  const history = [];
  let page = null;
  function markup(kind,id) {
    switch(kind) {
      case 'detail': return details(lookup(id));
      case 'story': return '<img class="story-image" alt="A view into the Raja showroom" src="assets/store.webp">'+
        '<h3>Raja Jawli &amp; Readymades</h3><p>Our story begins with a familiar ritual. Take a seat, open a fold of colour and hold the border up to the light.</p>'+
        '<p>In this collection we bring two festive looks together, one in deep plum and the other in peacock green. Follow them from the showroom entrance to the last pleat.</p>'+
        button('film','Watch Film','play');
      case 'menu': return [['home','Home'],['archive','Collections'],['occasion','Occasion edit'],['films','Silk in motion'],['lookbook','Lookbook'],['story','Our Story'],['tour','Store Tour']].filter(
        ([action])=>!['occasion','films'].includes(action)||!$(action).hidden).map(
        ([action,label])=>'<button class="menu-entry" data-action="'+action+'">'+label+icon('arrow')+'</button>').join('');
      case 'film': return '<video controls playsinline preload="auto" aria-label="A silent journey from the Raja storefront to the festive saree portrait" src="'+showroom.src+'" poster="assets/arrival.webp"></video>';
      case 'lookbook': return slide(id);
      default: return grid(kind);
    }
  }
  function open(kind,id='',push=true) {
    showroom.stop();
    if (push && page && panel.open) {
      page.offset = content.scrollTop;
      const active = document.activeElement;
      page.trigger = {action:active.dataset.action,id:active.dataset.id};
      history.push(page);
    }
    page = {kind,id:kind==='lookbook'?Number(id):id};
    panel.classList.toggle('wide',kind==='film'||kind==='lookbook');
    $('panelTitle').textContent = titles[kind];
    $('notice').textContent = '';
    back.hidden = !history.length;
    content.innerHTML = markup(kind,page.id);
    content.scrollTop = 0;
    if (!panel.open) panel.showModal();
    $('closePanel').focus({preventScroll:true});
    if (kind==='film') {
      const player = content.querySelector('video');
      player.addEventListener('error',()=>{
        content.innerHTML = '<p style="padding:22px">The film could not load. '+textLink('lookbook','View the photographs')+'</p>';
      });
      player.play().catch(()=>{});
    }
  }
  function refocus(trigger) {
    if (!trigger) return;
    const item = Array.from(content.querySelectorAll('button')).find(b =>
      b.dataset.action===trigger.action && b.dataset.id===trigger.id);
    (item || content.querySelector('button') || $('closePanel')).focus({preventScroll:true});
  }
  back.onclick = () => {
    const prev = history.pop();
    open(prev.kind,prev.id,false);
    content.scrollTop = prev.offset;
    refocus(prev.trigger);
  };
  $('closePanel').onclick = () => panel.close();
  panel.addEventListener('close',() => {
    history.length = 0;
    page = null;
    content.replaceChildren();
  });
  panel.addEventListener('click',e => {
    if (e.target!==panel) return;
    const r = panel.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) panel.close();
  });
  function flip(direction) {
    page.id = (page.id + (direction==='next'?1:-1) + pages.length)%pages.length;
    const [file,title,alt] = pages[page.id];
    const img = content.querySelector('img');
    img.src = 'assets/'+file+'.webp';
    img.alt = alt;
    content.querySelector('figcaption').innerHTML = '<small>0'+(page.id+1)+' / 0'+pages.length+'</small>'+title;
  }
  panel.addEventListener('keydown', e=>{
    if (page.kind==='lookbook' && (e.key==='ArrowLeft'||e.key==='ArrowRight')) {
      e.preventDefault(); flip(e.key==='ArrowLeft'?'prev':'next');
    }
  });
  async function copySelection() {
    const text = 'Raja Jawli & Readymades · Festive sarees\n'+[...bag].map(id=>lookup(id).name).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      $('notice').textContent = 'Selection copied.';
    } catch {
      const field = content.querySelector('textarea') || document.createElement('textarea');
      field.setAttribute('aria-label','Selected sarees');
      field.value = text;
      field.readOnly = true;
      content.append(field);
      field.focus(); field.select();
      $('notice').textContent = 'Copy the selected names to share them.';
    }
  }
  document.addEventListener('click',e=>{
    const tryButton = e.target.closest('[data-try]');
    if (tryButton) {
      showroom.stop();
      const item=lookup(tryButton.dataset.try);
      if(item?.fitId)window.tryOn.open({...item,sourceId:item.id,id:item.fitId});
      else if(item&&(!item.image||item.category))window.tryOn.open(item);
      return;
    }
    const control = e.target.closest('[data-action]');
    if (!control) return;
    e.preventDefault();
    const {action,id} = control.dataset;
    switch(action) {
      case 'category-rack': case 'films': case 'occasion':
        if(panel.open)panel.close();
        if($('shop').hidden){
          if(location.hash==='#'+action)showroom.resetEntrance();
          else location.hash=action;
        }
        else {
          if(location.hash!=='#'+action)window.history.pushState(null,'','#'+action);
          $(action).scrollIntoView({behavior:reduceMotion.matches?'instant':'smooth'});
          $(action).querySelector('h2').focus({preventScroll:true});
        }
        break;
      case 'garment': window.garmentRail.open(lookup(id),control); break;
      case 'edit': focusCollection(control); break;
      case 'archive':
        if (panel.open) panel.close();
        showroom.browse();
        break;
      case 'featured':
        $(featuredLooks.length?'top-collections':'category-rack').scrollIntoView({behavior:reduceMotion.matches?'instant':'smooth'});
        $(featuredLooks.length?'featuredTitle':'categoryTitle').focus({preventScroll:true});
        break;
      case 'tour': case 'home': case 'replay':
        if (action!=='home' && showroom.stillMode()) { open('film'); break; }
        if (panel.open) panel.close();
        if (action==='home') showroom.home();
        else showroom.tour(action==='replay');
        break;
      case 'prev': case 'next': flip(action); break;
      case 'favorite':
        toggleSaved(id);
        if (panel.open && page?.kind==='saved') {
          content.innerHTML = grid('saved');
          if (!$('rackPreview').open) refocus({action,id});
        } else control.setAttribute('aria-pressed',saved.has(id));
        $('notice').textContent = lookup(id).name + (saved.has(id)?' saved to wishlist.':' removed from wishlist.');
        break;
      case 'add':
        bag.add(id);
        control.dataset.action = 'bag';
        control.firstChild.textContent = 'View bag ';
        $('notice').textContent = lookup(id).name+' added to your showroom bag.';
        persist();
        break;
      case 'remove':
        bag.delete(id);
        content.innerHTML = grid('bag');
        refocus({action,id});
        $('notice').textContent = lookup(id).name+' removed from your bag.';
        persist();
        break;
      case 'copy': copySelection(); break;
      default: open(action,id);
    }
  });

  window.showroomSelection={
    register({silks,drapes,rack,products}){
      const archive=silks.map(item=>portraitItem(item,'silks'));
      featuredLooks=drapes.map(item=>portraitItem(item,'drapes'));
      const pieces=window.garmentRail.populate(rack);
      for(const item of [...archive,...featuredLooks,...pieces])catalog.set(item.id,item);
      renderSilks(archive);
      renderFeatured();
      merchandise.clear();
      for(const item of products)merchandise.set('show-'+item.id,{...portraitItem(item,'products'),id:'show-'+item.id});
      for(const [key,set] of [['saved',saved],['bag',bag]]){
        for(const id of set)if(!lookup(id))set.delete(id);
        for(const id of read(key))set.add(id);
      }
      badges();
      resumeSelection();
    },
    saved:id=>saved.has('show-'+id),inBag:id=>bag.has('show-'+id),
    save(id){toggleSaved('show-'+id);},
    add(id){bag.add('show-'+id);persist();},
    bag(){open('bag');}
  };
  $('rackPreview').addEventListener('piecechange',()=>updateSaveLabel($('rackSave')));

  function renderFeatured(){
    $('top-collections').hidden=!featuredLooks.length;
    if(!featuredLooks.length){
      const link=document.querySelector('.featured-link');
      link.href='#category-rack';
      link.firstChild.textContent='Browse by category ';
      return;
    }
    $('previousLook').hidden=$('nextLook').hidden=featuredLooks.length<2;
    featuredSlides=featuredLooks.map(({id})=>{
      const {name,image}=lookup(id);
      const slide=document.createElement('button');
      slide.type='button';
      slide.className='featured-slide';
      slide.dataset.id=id;
      slide.innerHTML='<span class="featured-photo"><img alt="" draggable="false" decoding="async">'+
        '<span class="featured-view" aria-hidden="true">View look '+icon('up-right')+'</span></span>';
      const photo=slide.querySelector('img');
      photo.loading='lazy';
      photo.src=image;
      slide.setAttribute('aria-label','Select '+name);
      featuredStage.append(slide);
      return slide;
    });
    swatches=featuredLooks.map(({id,label,colour},index)=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=label;
      button.setAttribute('aria-label',lookup(id).name);
      button.setAttribute('aria-controls','featuredStage');
      button.style.setProperty('--swatch',colour);
      button.onclick=()=>selectLook(index);
      $('featuredSwatches').append(button);
      return button;
    });
    selectLook(0);
  }
  let selectedLook=0;
  function selectLook(index) {
    const count=featuredLooks.length;
    if(!count)return;
    selectedLook=(index+count)%count;
    const look=featuredLooks[selectedLook], {name}=lookup(look.id);
    featuredSlides.forEach((slide,i)=>{
      let distance=(i-selectedLook+count)%count;
      if (distance>count/2) distance-=count;
      const depth=Math.abs(distance), active=depth===0;
      slide.classList.toggle('active',active);
      slide.style.setProperty('--offset',distance*78+'%');
      slide.style.setProperty('--drop',depth*2+'%');
      slide.style.setProperty('--tilt',distance*8+'deg');
      slide.style.setProperty('--scale',1-Math.min(2,depth)*.21);
      slide.style.setProperty('--depth',count-depth);
      slide.style.setProperty('--visibility',depth>1?0:1);
      slide.setAttribute('aria-hidden',String(depth>1));
      slide.tabIndex=active?0:-1;
      slide.setAttribute('aria-label',(active?'View ':'Select ')+lookup(slide.dataset.id).name);
      if (active) {
        slide.dataset.action='edit';
        slide.setAttribute('aria-haspopup','dialog');
      } else {
        delete slide.dataset.action;
        slide.removeAttribute('aria-haspopup');
      }
    });
    swatches.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===selectedLook)));
    const picker=$('featuredSwatches'),selected=swatches[selectedLook];
    if(picker.scrollWidth>picker.clientWidth)picker.scrollTo({left:selected.offsetLeft+(selected.offsetWidth-picker.clientWidth)/2,behavior:reduceMotion.matches?'instant':'smooth'});
    featuredStage.style.setProperty('--look-colour',look.colour);
    $('featuredName').textContent=name;
    $('featuredDescription').textContent=look.description;
    $('featuredDrape').textContent=look.drape;
    $('featuredPairing').textContent=look.pairing;
    featuredSave.dataset.id=look.id;
    $('featuredTry').dataset.try=look.id;
    $('featuredTry').hidden=!look.fitId;
    $('featuredDrape').parentElement.hidden=!look.drape;
    $('featuredPairing').parentElement.hidden=!look.pairing;
    $('featuredDescription').hidden=!look.description;
    updateSaveLabel(featuredSave);
  }
  $('previousLook').onclick=()=>selectLook(selectedLook-1);
  $('nextLook').onclick=()=>selectLook(selectedLook+1);
  featuredStage.closest('.featured-inner').addEventListener('keydown',event=>{
    if (event.altKey || event.ctrlKey || event.metaKey ||
        (event.key!=='ArrowLeft' && event.key!=='ArrowRight')) return;
    event.preventDefault();
    const focusSlide=event.target.classList.contains('featured-slide');
    selectLook(selectedLook+(event.key==='ArrowLeft'?-1:1));
    if (focusSlide) featuredSlides[selectedLook].focus({preventScroll:true});
  });
  let drag=null, suppressClick=false;
  featuredStage.addEventListener('pointerdown',event=>{
    if (!event.isPrimary || event.button!==0) return;
    drag={pointer:event.pointerId,x:event.clientX,y:event.clientY,active:false};
    suppressClick=false;
  });
  featuredStage.addEventListener('pointermove',event=>{
    if (!drag || drag.pointer!==event.pointerId) return;
    const dx=event.clientX-drag.x, dy=event.clientY-drag.y;
    if (!drag.active) {
      if (Math.abs(dx)<9 || Math.abs(dx)<Math.abs(dy)) return;
      drag.active=true;
      featuredStage.setPointerCapture(event.pointerId);
      featuredStage.classList.add('dragging');
    }
    if (!reduceMotion.matches) {
      const offset=Math.max(-96,Math.min(96,dx*.6));
      featuredStage.style.setProperty('--drag',offset+'px');
    }
  });
  function endDrag(event) {
    if (!drag || drag.pointer!==event.pointerId) return;
    const distance=event.clientX-drag.x;
    if (drag.active) {
      suppressClick=true;
      if (event.type==='pointerup' && Math.abs(distance)>36) {
        selectLook(selectedLook+(distance<0?1:-1));
      }
    }
    drag=null;
    featuredStage.classList.remove('dragging');
    featuredStage.style.removeProperty('--drag');
  }
  featuredStage.addEventListener('pointerup',endDrag);
  featuredStage.addEventListener('pointercancel',endDrag);
  featuredStage.addEventListener('lostpointercapture',event=>{
    if (event.target===featuredStage) endDrag(event);
  });
  featuredStage.addEventListener('click',event=>{
    if (suppressClick && event.detail>0) {
      event.stopPropagation();
      suppressClick=false;
      return;
    }
    const index=featuredSlides.indexOf(event.target.closest('.featured-slide'));
    if (index<0 || index===selectedLook) return;
    // Avoid opening the preview on the same click that selects the next look.
    event.stopPropagation();
    selectLook(index);
    featuredSlides[index].focus({preventScroll:true});
  });
  function resumeSelection(){
    const params=new URLSearchParams(location.search);
    const requested=lookup(params.get('product')),category=params.get('category');
    if(!requested&&!category)return;
    const show=()=>{
      if(merchandise.has(requested?.id))window.shopCards.open(requested.id.slice(5));
      else if(requested?.category)window.garmentRail.show(requested);
      else if(requested?.image){
        const source=[...cards,...featuredSlides].find(card=>card.dataset.id===requested.id);
        if(source)focusCollection(source);
      }else if(requested)open('detail',requested.id);
      else if(location.hash==='#category-rack')window.garmentRail.browse(category);
    };
    if(document.readyState==='complete')show();
    else window.addEventListener('load',show,{once:true});
  }
})();
