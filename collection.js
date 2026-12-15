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
  const rail=$('collectionRail'), cards=Array.from(rail.children);
  const edits=cards.map(card=>({
    id:card.dataset.id, name:card.querySelector('.mood-name').textContent,
    image:card.querySelector('img').getAttribute('src')
  }));
  const catalog=[...looks,...edits];
  const lookup = id => catalog.find(look=>look.id===id);

  function progress() {
    const width=rail.clientWidth, range=rail.scrollWidth-width;
    $('prevMood').disabled=rail.scrollLeft<=1;
    $('nextMood').disabled=rail.scrollLeft>=range-1;
    if (width && range>0) {
      const bar=rail.nextElementSibling.style;
      bar.setProperty('--portion',100*width/rail.scrollWidth+'%');
      bar.setProperty('--offset',100*rail.scrollLeft/width+'%');
    }
  }
  function slideRail(direction) {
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
      if (Array.isArray(ids)) return new Set(ids.filter(id=>key==='bag' ? looks.includes(lookup(id)) : lookup(id)));
    } catch {}
    return new Set();
  }
  const saved = read('saved'), bag = read('bag');
  function badges() {
    for (const [key,group] of [['heart',saved],['bag',bag]]) {
      const badge = $(key+'Count');
      badge.textContent = String(group.size);
      badge.hidden = !group.size;
      badge.parentElement.setAttribute('aria-label',(key==='heart'?'Wishlist':'Shopping bag')+', '+group.size+' looks');
    }
  }
  function persist() {
    badges();
    try {
      localStorage.setItem('raja.saved',JSON.stringify([...saved]));
      localStorage.setItem('raja.bag',JSON.stringify([...bag]));
    } catch { $('notice').textContent = 'Your selection is available for this visit only.'; }
  }
  function photo(look) {
    if (look.image) return '<span class="piece"><img src="'+look.image+'" alt=""></span>';
    return '<span class="piece"><img src="assets/portrait.webp" alt="'+look.name+' saree with a gold border"></span>';
  }
  function favorite(look) {
    return '<button class="fav" data-action="favorite" data-id="'+look.id+'" aria-pressed="'+saved.has(look.id)+'" aria-label="Save '+look.name+' to wishlist">'+icon('heart')+'</button>';
  }
  function card(look,isBag) {
    return '<article class="look" data-id="'+look.id+'"><button data-action="'+(look.image?'edit':'detail')+'" data-id="'+look.id+'">'+photo(look)+
      '<span class="look-title">'+look.name+icon('up-right')+'</span></button>'+favorite(look)+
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
    return '<article class="feature" data-id="'+look.id+'">'+photo(look)+'<h3>'+look.name+'</h3><p>'+look.copy+'</p><p>'+look.pairing+
      '</p><div class="item-actions">'+button(inBag?'bag':'add',inBag?'View bag':'Add to bag','bag',look.id)+favorite(look)+'</div></article>';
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
      return 'translate('+dx+'px,'+dy+'px) scale('+rect.width/center.width+')';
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
    return lifted.querySelector('.portrait,.piece').getBoundingClientRect();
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
      case 'menu': return [['home','Home'],['archive','Collections'],['lookbook','Lookbook'],['story','Our Story'],['tour','Store Tour']].map(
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
    const control = e.target.closest('[data-action]');
    if (!control) return;
    e.preventDefault();
    const {action,id} = control.dataset;
    switch(action) {
      case 'edit': focusCollection(control); break;
      case 'archive':
        if (panel.open) panel.close();
        showroom.browse();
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
        if (page.kind==='saved') {
          content.innerHTML = grid('saved');
          refocus({action,id});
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
  badges();
})();
