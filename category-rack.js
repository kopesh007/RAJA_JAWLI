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

  // The transparent sheets have different natural margins. Each row describes
  // the hook, hem and column boundaries in the original 1536 × 1024 photo.
  const categories = [
    {
      id:'sarees', label:'Sarees', model:[0,417],
      sheets:[
        [10,1020,[0,504,1024,1536]],
        [179,824,[7,275,517,767,1014,1265,1536]]
      ],
      styles:[
        ['Crimson wedding silk','Crimson folds with a broad antique-gold floral border.'],
        ['Emerald zari saree','Emerald silk, gold florals and a magenta edge.'],
        ['Aubergine silk','Deep plum with scattered gold motifs.'],
        ['Cobalt silk','Royal blue with small woven gold flowers.'],
        ['Ivory brocade','Soft ivory with a luminous gold border.'],
        ['Magenta temple silk','A magenta drape with a deep green and gold hem.'],
        ['Marigold silk','Sunlit yellow with a contrasting red border.'],
        ['Peacock teal','Teal folds edged in intricate gold zari.'],
        ['Coral checks','A fine gold grid over coral pink.']
      ]
    },
    {
      id:'shirts', label:'Shirts', model:[418,778],
      sheets:[
        [72,933,[0,506,1026,1536]],
        [268,704,[8,265,519,770,1020,1272,1536]]
      ],
      styles:[
        ['Ivory button-down','Warm ivory with a subtle woven texture.'],
        ['Bottle-green shirt','Deep green with a soft collar and chest pocket.'],
        ['Wine check shirt','A small wine-and-ivory check.'],
        ['Sky blue Oxford','A pale blue button-down with a single chest pocket.'],
        ['Navy plaid','A bold white check on navy.'],
        ['Mustard shirt','A warm ochre shirt with a textured finish.'],
        ['Blue pinstripe','Fine blue stripes on a crisp white shirt.'],
        ['Terracotta shirt','Earthy rust with tonal buttons.'],
        ['Midnight black','A classic black shirt with a neat button-down collar.']
      ]
    },
    {
      id:'pants', label:'Pants', model:[778,1128],
      sheets:[
        [10,1008,[0,512,1024,1536]],
        [173,854,[12,274,521,768,1013,1270,1536]]
      ],
      styles:[
        ['Navy tailored pants','Straight navy trousers with a pressed crease.'],
        ['Sand chinos','A light beige pair with a clean, straight leg.'],
        ['Charcoal trousers','Dark trousers with a subtle woven pattern.'],
        ['Washed blue jeans','Mid-blue denim with a faded finish.'],
        ['Olive chinos','A straight cut in soft olive green.'],
        ['Black dress pants','Classic black with a sharp front crease.'],
        ['Ivory trousers','A light, relaxed pair in warm ivory.'],
        ['Indigo jeans','Deep indigo with contrasting stitching.'],
        ['Chestnut chinos','A warm brown pair with slanted pockets.']
      ]
    },
    {
      id:'kidswear', label:'Kidswear', model:[1128,1536],
      sheets:[
        [61,940,[0,501,1044,1536]],
        [265,737,[0,270,515,777,1031,1275,1536]]
      ],
      styles:[
        ['Mustard floral dress','A flared skirt with little white flowers.'],
        ['Magenta pavadai set','A festive blouse and skirt finished with gold.'],
        ['Teal kurta set','A teal kurta paired with off-white bottoms.'],
        ['Ruby party dress','Embroidered flowers and a gold bow.'],
        ['Ivory festive dress','Gold motifs and a wide brocade hem.'],
        ['Rose tulle dress','Soft pink tiers with a floral bodice.'],
        ['Emerald silk dress','Puffed sleeves and a gold waistband.'],
        ['Lilac floral dress','A violet floral print with a rosette at the waist.'],
        ['Navy bow dress','Gold flowers on navy with a satin bow.']
      ]
    }
  ];

  function crop(element, file, x, y, width, height) {
    const style = element.style;
    style.aspectRatio = width + ' / ' + height;
    style.backgroundImage = 'url("assets/rack/' + file + '.webp")';
    style.backgroundSize = 153600 / width + '% ' + 102400 / height + '%';
    style.backgroundPosition = 100 * x / (1536 - width) + '% ' + (y ? 100 * y / (1024 - height) : 0) + '%';
  }

  // Keep the rail selectable even when a whole sheet is missing.
  const sheets = new Map();
  function checkSheet(file, art) {
    if (!sheets.has(file)) {
      const image = new Image();
      sheets.set(file,new Promise(resolve => {
        image.onload = () => resolve(true);
        image.onerror = () => resolve(false);
      }));
      image.src = 'assets/rack/' + file + '.webp';
    }
    art.dataset.sheet = file;
    sheets.get(file).then(loaded => {
      if (!loaded && art.dataset.sheet === file) art.classList.add('missing');
    });
  }

  for (const category of categories) {
    category.pieces = category.styles.map(([name,notes],index) => ({
      id:'rack-' + category.id + '-' + index, category, index, name, notes
    }));
  }
  function artwork({category,index}, art = document.createElement('span')) {
    const extra = index >= 3;
    const [top,bottom,bounds] = category.sheets[extra ? 1 : 0];
    const i = extra ? index - 3 : index;
    const file = category.id + (extra ? '-more' : '');
    art.className = 'rack-art';
    checkSheet(file,art);
    art.setAttribute('aria-hidden','true');
    crop(art,file,bounds[i],top - 3,bounds[i+1] - bounds[i],bottom - top + 3);
    return art;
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
    button.innerHTML = category.label + ' <span>' + category.pieces.length + '</span>';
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
      ],{duration:670,delay:i*54,fill:'backwards',easing:'cubic-bezier(.22,.72,.2,1)'});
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
  function changePiece(direction) {
    if (closing) return;
    const pieces = current.category.pieces;
    const piece = pieces[wrap(current.index + direction,pieces.length)];
    if (list.contains(source)) {
      source.classList.remove('lifted');
      source = list.children[piece.index].firstElementChild;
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
    pieces:categories.flatMap(category => category.pieces),
    artwork, open:openPiece,
    show(piece) {
      selectCategory(piece.category,false);
      const button=list.children[piece.index].firstElementChild;
      button.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
      openPiece(piece,button);
    }
  };
})();
