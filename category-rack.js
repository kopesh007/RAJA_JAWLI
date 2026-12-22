(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const chooser = $('rackCategories'), selection = $('rackSelection');
  const list = $('rackList'), display = $('rackDisplay'), preview = $('rackPreview');
  const previous = $('rackPrevious'), next = $('rackNext');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 700px)');
  const behavior = () => reduced.matches ? 'instant' : 'smooth';
  const wrap = (value, n) => ((value % n) + n) % n;

  const categories=window.rackCatalog.map(category=>({...category,pieces:[],fitting:[]}));

  function crop(element, file, x, y, width, height) {
    const style = element.style;
    style.aspectRatio = width + ' / ' + height;
    style.backgroundImage = 'url("assets/rack/' + file + '.webp")';
    style.backgroundSize = 153600 / width + '% ' + 102400 / height + '%';
    style.backgroundPosition = 100 * x / (1536 - width) + '% ' + (y ? 100 * y / (1024 - height) : 0) + '%';
  }

  function setPieces(rows){
    categories.forEach((category,i)=>{
      const pieces=rows.filter(row=>row.category===category.id).map((row,order)=>({
        ...row, name:row.title, category, order,
        // The fitting textures use the index from the original photo sheet.
        index:row.image?null:Number(row.id.split('-').pop())
      }));
      category.pieces=pieces;
      category.fitting=pieces;
      filters[i].querySelector('span').textContent=pieces.length;
    });
    if(active) {
      const category=active;
      active=null;
      selectCategory(category,false);
    }
  }

  function artwork(piece,art=document.createElement('span')){
    art.classList.add('rack-art');
    art.setAttribute('aria-hidden','true');
    return window.rackArt.draw(piece,art);
  }

  let active = null;
  let position = 0, target = 0, frame = 0, drag = null;
  const count = categories.length;
  const models = categories.map((category, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rack-category';
    button.setAttribute('aria-controls','rackSelection');
    button.setAttribute('aria-pressed','false');
    button.innerHTML = '<span class="rack-figure"><span class="rack-model"></span></span>' +
      '<span class="rack-category-label">' + category.label + ' <svg aria-hidden="true"><use href="#up-right"/></svg></span>';
    const [left,right] = category.model;
    crop(button.querySelector('.rack-model'),'models',left,0,right-left,1024);
    button.addEventListener('click',() => selectCategory(category,true));
    button.addEventListener('focus',() => {
      if (button.matches(':focus-visible')) goTo(i);
    });
    chooser.append(button);
    return button;
  });
  const filters = categories.map(category => {
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = category.label + ' <span>0</span>';
    button.addEventListener('click',() => selectCategory(category,false));
    $('rackFilters').append(button);
    return button;
  });

  // Four figures span a shallow arc on desktop. On phones one stands in
  // front, with the neighbouring two still reachable on either side.
  function step() { return chooser.clientWidth * (narrow.matches ? .365 : .219); }
  function paint() {
    const spacing = step();
    models.forEach((model,i) => {
      const d = wrap(i - position - (narrow.matches ? 0 : .5) + count/2,count) - count/2;
      const distance = Math.abs(d);
      const depth = narrow.matches ? distance : Math.abs(d + .5) * .72;
      const fade = Math.min(1,(count/2 - distance) * 3);
      model.style.transform = 'translate3d(calc(-50% + ' + d * spacing + 'px),' + (-depth * 1.5) + '%,0) scale(' + (1 - depth * .14) + ')';
      model.style.zIndex = Math.round(20 - distance * 10);
      model.style.opacity = fade;
      model.style.pointerEvents = fade < .3 ? 'none' : '';
    });
  }

  function moveTo(value) {
    target = value;
    cancelAnimationFrame(frame);
    const start = position, duration = reduced.matches ? 0 : 490;
    const startTime = performance.now();
    function tick(now) {
      const t = duration ? Math.min(1,Math.max(0,(now - startTime) / duration)) : 1;
      position = start + (target - start) * (1 - (1 - t) ** 3);
      paint();
      if (t < 1) frame = requestAnimationFrame(tick);
      else {
        position = target = wrap(target,count);
        $('lookPosition').textContent = '0' + (target + 1) + ' / 0' + count + '  ·  ' + categories[target].label;
      }
    }
    tick(startTime);
  }
  function goTo(i) {
    moveTo(target + wrap(i - target + count/2,count) - count/2);
  }
  moveTo(0);
  new ResizeObserver(paint).observe(chooser);
  $('lookPrev').onclick = () => moveTo(target - 1);
  $('lookNext').onclick = () => moveTo(target + 1);
  chooser.addEventListener('keydown',event => {
    if (!['ArrowRight','ArrowLeft'].includes(event.key)) return;
    event.preventDefault();
    const i = wrap(models.indexOf(event.target) + (event.key === 'ArrowRight' ? 1 : -1),count);
    models[i].focus({preventScroll:true});
  });

  // Capture only after horizontal intent, preserving page scroll and taps.
  let suppressClick = false;
  chooser.addEventListener('pointerdown',e => {
    if (!e.isPrimary || e.button !== 0) return;
    suppressClick = false;
    drag = {x:e.clientX,y:e.clientY,id:e.pointerId};
  });
  chooser.addEventListener('pointermove',e => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    if (!suppressClick) {
      if (Math.abs(dx) < 7) return;
      if (Math.abs(dx) < Math.abs(e.clientY - drag.y)) { drag = null; return; }
      chooser.setPointerCapture(e.pointerId);
      cancelAnimationFrame(frame);
      drag.start = position;
      suppressClick = true;
    }
    position = drag.start - dx / step();
    paint();
  });
  function release(e) {
    if (drag?.id !== e.pointerId) return;
    if (suppressClick) {
      const delta = position - drag.start;
      moveTo(Math.round(drag.start) + (Math.abs(delta) < .18 ? 0 : Math.sign(delta) * Math.max(1,Math.round(Math.abs(delta)))));
    }
    drag = null;
  }
  chooser.addEventListener('pointerup',release);
  chooser.addEventListener('pointercancel',release);
  chooser.addEventListener('click',e => {
    if (suppressClick && e.detail) e.stopPropagation();
  },true);
  let lastWheel = -Infinity;
  chooser.addEventListener('wheel',e => {
    if (e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    if (e.timeStamp - lastWheel > 240) moveTo(target + Math.sign(e.deltaX));
    lastWheel = e.timeStamp;
  },{passive:false});

  function deal(elements, selector) {
    if (reduced.matches) return;
    const origins = elements.map(el => el.getBoundingClientRect().x);
    elements.forEach((el,i) => {
      const layer = el.querySelector(selector);
      const offset = origins[0] - origins[i];
      layer.animate([
        {opacity:0,transform:'translateX(' + offset + 'px) scale(.72) rotate(-9deg) rotateY(79deg)'},
        {opacity:1,transform:'translateX(' + offset * .24 + 'px) translateY(-7%) rotate(3deg) rotateY(-12deg)',offset:.56},
        {opacity:1,transform:'none'}
      ],{duration:670,delay:Math.min(i,10)*54,fill:'backwards',easing:'cubic-bezier(.22,.72,.2,1)'});
    });
  }
  const entrance = new IntersectionObserver(entries => {
    if (!entries[0].isIntersecting) return;
    entrance.disconnect();
    const visible = models.filter(model => model.style.opacity !== '0');
    deal(visible.sort((a,b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x),'.rack-figure');
  },{threshold:.18});
  entrance.observe(chooser);

  function selectCategory(category,scroll) {
    if (active !== category) {
      active = category;
      goTo(categories.indexOf(category));
      models.forEach((button,i) => {
        const selected = String(categories[i] === category);
        button.setAttribute('aria-pressed',selected);
        filters[i].setAttribute('aria-pressed',selected);
      });
      const items = category.pieces.map(piece => {
        const item = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'rack-garment';
        button.setAttribute('aria-label',piece.name);
        button.setAttribute('aria-haspopup','dialog');
        button.append(artwork(piece));
        button.addEventListener('click',() => openPiece(piece,button));
        item.append(button);
        return item;
      });
      list.replaceChildren(...items);
      list.style.setProperty('--pieces',Math.max(1,items.length));
      display.hidden=!items.length;
      $('rackStatus').textContent=items.length?'Select a hanger for a closer look':'No garments in this category yet.';
      selection.querySelector('.rack-disclosure').hidden=!items.length;
      $('rackLabel').textContent = category.label;
      selection.hidden = false;
      display.scrollLeft = 0;
      updateRailArrows();
      deal(items,'.rack-art');
    }
    if (scroll) {
      $('rackName').focus({preventScroll:true});
      selection.scrollIntoView({behavior:behavior(),block:'start'});
    }
  }

  function updateRailArrows() {
    const range = display.scrollWidth - display.clientWidth;
    previous.hidden = next.hidden = range < 2;
    previous.disabled = display.scrollLeft <= 1;
    next.disabled = range - display.scrollLeft <= 1;
  }
  function moveRail(direction) {
    display.scrollBy({left:direction * display.clientWidth * .68,behavior:behavior()});
  }
  previous.onclick = () => moveRail(-1);
  next.onclick = () => moveRail(1);
  display.addEventListener('scroll',updateRailArrows,{passive:true});
  new ResizeObserver(updateRailArrows).observe(display);

  $('browseCategories').addEventListener('click',event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    chooser.closest('section').scrollIntoView({behavior:behavior()});
    $('categoryTitle').focus({preventScroll:true});
  });

  let current, source, closing = false;
  const focusArt = $('rackPreviewImage');
  function showPiece(piece) {
    current = piece;
    artwork(piece,focusArt);
    $('rackPreviewTitle').textContent = piece.name;
    $('rackPreviewNotes').textContent = piece.notes;
    $('rackSave').dataset.id = piece.id;
    $('rackTry').dataset.try = piece.id;
    $('rackTry').hidden=false;
    $('piecePrev').hidden=$('pieceNext').hidden=piece.category.pieces.length<2;
    preview.dispatchEvent(new Event('piecechange'));
  }
  function fly(back) {
    if (reduced.matches || !source?.isConnected) return;
    const from = source.querySelector('.rack-art').getBoundingClientRect();
    const to = focusArt.getBoundingClientRect();
    const dx = from.left - to.left + (from.width - to.width)/2;
    const dy = from.top - to.top + (from.height - to.height)/2;
    return focusArt.animate([
      {transform:'translate(' + dx + 'px,' + dy + 'px) scale(' + from.height / to.height + ')'},
      {transform:'translate(' + dx * .33 + 'px,' + (dy * .33 - 32) + 'px) rotate(-3deg) scale(.9)'},
      {transform:'none'}
    ],{duration:back ? 310 : 470, direction:back ? 'reverse' : 'normal', easing:back ? 'ease-in' : 'ease-out'});
  }
  function openPiece(piece,button) {
    source = button;
    showPiece(piece);
    preview.showModal();
    source.classList.add('lifted');
    fly(false);
  }
  function changePiece(direction,chosen) {
    if (closing) return;
    const pieces = current.category.pieces;
    const piece = chosen || pieces[wrap(current.order + direction,pieces.length)];
    if (list.contains(source)) {
      source.classList.remove('lifted');
      source = list.children[piece.order].firstElementChild;
      source.classList.add('lifted');
      display.scrollTo({left:source.offsetLeft + source.offsetWidth/2 - display.clientWidth/2,behavior:behavior()});
    }
    focusArt.getAnimations().forEach(animation => animation.cancel());
    showPiece(piece);
    if (!reduced.matches) focusArt.animate([
      {opacity:0,transform:'translateX(' + direction * 28 + '%) rotate(5deg)'},
      {opacity:1,transform:'none'}
    ],{duration:340,easing:'ease-out'});
  }
  async function dismiss() {
    if (closing) return;
    closing = true;
    focusArt.getAnimations().forEach(animation => animation.cancel());
    if (list.contains(source)) await fly(true)?.finished;
    preview.close();
    source.classList.remove('lifted');
    (source.isConnected ? source : $('closePanel')).focus({preventScroll:true});
    closing = false;
  }
  $('piecePrev').onclick = () => changePiece(-1);
  $('pieceNext').onclick = () => changePiece(1);
  $('closeRackPreview').onclick = dismiss;
  preview.addEventListener('click',e => {
    if (e.target === preview || e.target.classList.contains('rack-preview-inner')) dismiss();
  });
  preview.addEventListener('cancel',e => { e.preventDefault(); dismiss(); });
  preview.addEventListener('keydown',e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      changePiece(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });

  // The shared wishlist uses the same IDs and cutouts as the rail.
  window.garmentRail = {
    populate(rows){
      setPieces(rows);
      return categories.flatMap(category=>category.pieces);
    },
    browse(id){
      const category=categories.find(c=>c.id===id);
      if(!category)return;
      selectCategory(category,false);
      selection.scrollIntoView({behavior:'instant',block:'start'});
      $('rackName').focus({preventScroll:true});
    },
    artwork, open:openPiece, changePiece,
    show(piece) {
      selectCategory(piece.category,false);
      const button=list.children[piece.order].firstElementChild;
      button.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
      openPiece(piece,button);
    }
  };
})();
