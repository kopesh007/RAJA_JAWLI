(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  if(location.protocol==='file:'){
    $('message').textContent='Double-click Start Admin.cmd or open ';
    const link=document.createElement('a');
    link.href=link.textContent='http://localhost:4185/admin';
    $('message').append(link);
    return;
  }
  let data=window.showcaseDefaults,tab='products',index=0,signed=false,setup=false,dirty=false,busy=false;
  const sections={
    silks:{editor:'Silk collection',url:'/#collections'},
    drapes:{editor:'Signature drape',url:'/#top-collections'},
    rack:{url:'/#category-rack'},
    products:{editor:'Product card',url:'/#occasion'},
    reels:{editor:'Video reel',url:'/#films'},
    contact:{editor:'Store details',url:'/'}
  };
  const groups=window.rackCatalog;
  let category=groups[0].id,creating=false;
  let draft,selection,upload,poster,localUrl,fabric;
  const isSaree=()=>tab==='rack'&&category==='sarees';
  const isFilm=()=>tab==='reels';
  // All selection and order indices are local to the open section or rail.
  function current(){
    if(tab==='contact')return [];
    if(tab==='rack')return data.rack.filter(item=>item.category===category);
    return data[tab];
  }
  function replaceRows(next,rows){
    if(tab==='rack'){
      next.rack=groups.flatMap(g=>g.id===category?rows:next.rack.filter(item=>item.category===g.id));
    }else next[tab]=rows;
  }
  function countBadge(button){
    const badge=document.createElement('span');
    badge.className='count';
    button.append(badge);
  }
  for(const button of $('tabs').children){
    const section=sections[button.dataset.tab];
    section.name=button.textContent;
    if(button.dataset.tab!=='contact')countBadge(button);
    button.onclick=()=>{if(tab!==button.dataset.tab&&canLeave())select(button.dataset.tab,0);};
  }
  for(const group of groups){
    const button=document.createElement('button');
    button.type='button';
    button.dataset.category=group.id;
    button.textContent=group.label;
    countBadge(button);
    button.onclick=()=>{
      if(group.id===category||!canLeave())return;
      category=group.id;
      select('rack',0);
    };
    $('rackGroups').append(button);
  }
  const notice=(text,error=false)=>{ $('message').textContent=text; $('message').classList.toggle('error',error); };
  const canLeave=()=>{
    if(busy || (dirty&&!confirm('Discard your unsaved changes?')))return false;
    return true;
  };
  window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
  async function api(route,payload){
    const file=payload instanceof Blob;
    const response=await fetch('/api/admin/'+route,{cache:'no-store',method:payload?'POST':'GET',
      headers:{'X-Showroom':'admin',...(file?{'Content-Type':payload.type}:{'Content-Type':'application/json'})},
      body:file?payload:JSON.stringify(payload)});
    const json=await response.json();
    if(!response.ok) throw Error(json.error||'Could not save changes.');
    return json;
  }
  async function run(fn){
    if(busy)return;
    busy=true;
    $('editor').inert=$('login').inert=true;
    try {await fn();} catch(e){notice(e.message,true);}
    finally {busy=false;$('editor').inert=$('login').inert=false;}
  }
  function welcome(state){
    signed=!!state.data;
    setup=!!state.setup;
    $('login').hidden=signed;
    $('tabs').hidden=$('logout').hidden=$('editor').hidden=!signed;
    $('welcome').textContent=setup?'Set up your studio':'Welcome back';
    $('intro').textContent=setup?'Create a local admin password of at least 10 characters. Keep it somewhere safe.':'Sign in to manage collections, hanging garments, prices and films.';
    $('enter').textContent=setup?'Create password':'Sign in';
    $('password').autocomplete=setup?'new-password':'current-password';
    $('again').hidden=!setup;
    $('confirm').required=setup;
    $('login').reset();
    data=state.data||window.showcaseDefaults;
    category=groups[0].id;
    select(signed?'silks':'products',0);
  }
  $('login').onsubmit=e=>{
    e.preventDefault();
    const password=$('password').value;
    if(setup&&password!==$('confirm').value)return notice('The two passwords must match.',true);
    run(async()=>{notice('Opening your studio…');welcome(await api(setup?'setup':'login',{password}));});
  };
  $('logout').onclick=()=>{
    if(canLeave())run(async()=>{await api('logout',{});welcome({});});
  };

  function drawGarment(row,parent){
    const art=document.createElement('span');
    parent.replaceChildren(art);
    window.rackArt.draw(row,art);
  }
  function showMedia(){
    const rack=tab==='rack';
    const film=isFilm() && !!(localUrl||draft?.video);
    $('model').hidden=rack||film;
    $('rackPreview').hidden=!rack;
    $('wash').hidden=rack;
    const fitted=fabric?!!fabric.crop:!!draft?.cut;
    $('hangerField').hidden=!rack||!(localUrl||draft?.image)||fitted;
    $('rackHint').textContent=isSaree()
      ? 'Photograph the saree flat with the border visible. A plain, contrasting background helps find the edges.'
      : 'Lay the garment flat on a contrasting plain surface. Photograph the front, including the full length and sleeves or legs.';
    $('fitPhoto').hidden=!rack||!(fabric||draft?.mount||(draft?.image&&!fitted&&(!isSaree()||!$('hasHanger').checked)));
    $('fitPhoto').textContent=fabric?.crop||draft?.mount?(isSaree()?'Adjust fabric crop':'Adjust hanger'):'Fit photo to hanger';
    const custom=!rack&&!isFilm()&&tab!=='contact'&&!!(localUrl||draft?.image?.startsWith('media/'));
    $('fitKindField').hidden=!custom;
    $('tryHint').hidden=!rack&&!custom;
    $('tryHint').textContent=isSaree()
      ? 'Try On includes a matching blouse. For uploads, the blouse is a preview made from the saree fabric.'
      : rack?'Try On uses this garment without the hanger.':'For a closer fit, use a centred photo of the garment alone. The camera preview is approximate.';
    if(rack){
      const image=localUrl||draft?.image;
      if(draft&&(!creating||image)){
        drawGarment({...draft,image,cut:fabric?fabric.crop?.cut:draft.cut,mount:fabric?fabric.crop?.mount:draft.mount,hasHanger:$('hasHanger').checked},$('rackPreview'));
      }else $('rackPreview').textContent=creating?'Choose a photo to preview this garment.':'No garments on this rail yet.';
    }else $('rackPreview').replaceChildren();
    const src=draft?.image||'assets/store.webp';
    $('wash').src=src;
    $('model').src=localUrl&&!film?localUrl:src;
    $('model').alt=draft?.title||'Raja showroom';
    const clip=$('clip');
    clip.pause();
    clip.hidden=!film;
    if(film){
      clip.poster=localUrl?'':src;
      clip.src=localUrl||draft.video;
    }else{clip.removeAttribute('src');clip.load();}
  }
  function strip(){
    const rows=creating?[...current(),draft]:current();
    $('strip').hidden=!rows.length;
    $('stripTitle').textContent=tab==='rack'?draft?.title||'New garment':signed?sections[tab].name:'In the showroom';
    $('position').textContent=(index+1)+' / '+rows.length;
    $('prev').disabled=$('next').disabled=rows.length<2;
    $('thumbs').replaceChildren();
    rows.forEach((row,i)=>{
      const button=document.createElement('button');
      button.type='button';button.title=row.title;button.setAttribute('aria-pressed',String(index===i));
      button.classList.toggle('draft',!row.visible);
      button.setAttribute('aria-label',(row.title||'New item')+(row.visible?'':' (hidden)'));
      if(tab==='rack'&&!(creating&&index===i))drawGarment(row,button);
      else{
        const image=document.createElement('img');
        image.src=row.image||'assets/raja.svg';image.alt='';button.append(image);
      }
      button.onclick=()=>{if(i!==index&&canLeave())select(tab,i);};
      $('thumbs').append(button);
      if(index===i)requestAnimationFrame(()=>{const rail=$('thumbs');rail.scrollLeft=button.offsetLeft-rail.offsetLeft-(rail.clientWidth-button.offsetWidth)/2;});
    });
  }
  function position(){
    const length=current().length+(creating?1:0);
    $('place').textContent=(selection+1)+' / '+length;
    $('earlier').disabled=selection===0;
    $('later').disabled=selection>=length-1;
  }
  function select(section,i,add=false){
    if(localUrl) URL.revokeObjectURL(localUrl);
    localUrl=upload=poster=fabric=null;
    tab=section;
    creating=dirty=add;
    notice(add?'Unsaved changes':'');
    const contact=tab==='contact',movie=isFilm(),rack=tab==='rack',drape=tab==='drapes',product=tab==='products';
    const rows=current();
    index=selection=add?rows.length:i;
    draft=add?{id:crypto.randomUUID(),title:'',visible:true}:rows[index];
    if(add&&movie)draft.label='Look';
    if(add&&rack)draft.category=category;
    const empty=!draft&&!contact;
    for(const b of $('tabs').children){
      const key=b.dataset.tab;
      b.setAttribute('aria-pressed',String(key===tab));
      if(key!=='contact')b.querySelector('.count').textContent=data[key].length;
    }
    $('rackGroups').hidden=!rack;
    if(rack)for(const b of $('rackGroups').children){
      b.setAttribute('aria-pressed',String(b.dataset.category===category));
      b.querySelector('.count').textContent=data.rack.filter(row=>row.category===b.dataset.category).length;
    }
    $('editor').dataset.section=tab;
    $('preview').href=rack?'/?category='+category+'#category-rack':sections[tab].url;
    $('editTitle').textContent=rack?groups.find(g=>g.id===category).label+' on the rail':sections[tab].editor;
    $('new').hidden=contact;
    $('store').hidden=!contact;
    $('fields').hidden=contact||empty;
    $('remove').hidden=contact||empty;
    $('publish').hidden=empty;
    $('remove').textContent=add?'Cancel new item':movie?'Remove reel':rack?'Remove garment':'Remove card';
    $('previewTag').hidden=rack;
    $('previewTag').textContent=draft?.title||'Raja Jawli';
    $('phone').value=data.phone;
    $('labelCaption').textContent=movie?'Video type':drape?'Swatch label':'Fabric';
    $('label').maxLength=drape?20:32;
    $('labelText').hidden=$('label').disabled=!(movie||product||drape);
    $('linkField').hidden=!movie;
    $('amount').hidden=$('example').hidden=$('price').disabled=!product;
    $('title').disabled=contact||empty;
    $('drapeFields').hidden=$('colourField').hidden=!drape;
    $('notesField').hidden=$('rackHint').hidden=!rack;
    $('file').value='';
    $('fitKind').value=draft?.fitKind||'sarees';
    $('file').accept=movie?'video/mp4,video/webm':'image/jpeg,image/webp,image/png';
    $('limit').textContent=movie?'MP4 or WebM · 80 MB · 2 min':'JPG, PNG or WebP · 10 MB';
    $('fileLabel').textContent=movie?'Upload video':'Choose photo';
    if(draft){
      for(const key of ['title','label','price','description','drape','pairing','notes'])$(key).value=draft[key]??'';
      $('colour').value=draft.colour||'#8e2141';
      $('hasHanger').checked=!!draft.image&&!!draft.hasHanger;
      $('visible').checked=draft.visible;
      $('sample').checked=!!draft.sample;
      $('product').replaceChildren(new Option('No product · film only',''),...data.products.map(p=>new Option(p.title+(p.visible?'':' (hidden)'),p.id)));
      $('product').value=draft.product||'';
      position();
    }else if(empty)notice('Select New to create your first item.');
    strip();showMedia();
  }
  function step(delta){
    if(!canLeave())return;
    const n=current().length;
    select(tab,creating&&delta>0?0:n?(index+delta+n)%n:0);
  }
  $('next').onclick=()=>step(1);
  $('prev').onclick=()=>step(-1);
  $('editor').oninput=()=>{dirty=true;notice('Unsaved changes');};
  $('title').oninput=()=>{$(tab==='rack'?'stripTitle':'previewTag').textContent=$('title').value||'Untitled';};
  $('hasHanger').onchange=showMedia;
  $('earlier').onclick=()=>{selection--;dirty=true;position();notice('Save to change the order.');};
  $('later').onclick=()=>{selection++;dirty=true;position();notice('Save to change the order.');};
  $('new').onclick=()=>{
    if(!canLeave())return;
    select(tab,0,true);
    $('title').focus();
  };
  function waitMedia(el,event){
    return new Promise((resolve,reject)=>{
      const finish=ok=>{clearTimeout(timer);el.onerror=el['on'+event]=null;ok?resolve():reject(Error('Cannot preview this file. Choose a browser-playable format.'));};
      const timer=setTimeout(()=>finish(false),15000);
      el['on'+event]=()=>finish(true);
      el.onerror=()=>finish(false);
    });
  }
  // Local segmentation runs in memory. Only Save changes persists the cutout.
  async function fitRailPhoto(original,automatic){
    const url=original?URL.createObjectURL(original):draft.image;
    try{
      const img=new Image();img.src=url;await img.decode();
      const cutout=isSaree()&&automatic&&window.sareeDrape.transparent(img);
      const initial=automatic?null:fabric?.crop;
      if(!isSaree())notice('Removing the background on this computer…');
      const choice=isSaree()?(cutout?'original':await window.sareeDrape.edit(img,initial)):
        await window.hangerEditor.edit(img,original,category,initial,!original?draft:null);
      notice(dirty?'Unsaved changes':'');
      if(!choice)return;
      const crop=choice==='original'?null:choice;
      if(!crop&&!original&&!fabric?.crop)return;
      if(localUrl)URL.revokeObjectURL(localUrl);
      fabric={original,crop};
      upload=crop?.blob||original;
      localUrl=upload?URL.createObjectURL(upload):null;
      $('hasHanger').checked=!!crop||(original?!cutout:!!draft.hasHanger);
      dirty=true;showMedia();notice('Preview ready. Save changes to upload.');
    }finally{if(original)URL.revokeObjectURL(url);}
  }
  $('fitPhoto').onclick=()=>run(()=>fitRailPhoto(fabric?.original,false));
  $('file').onchange=()=>run(async()=>{
    const file=$('file').files[0];
    if(!file)return;
    const movie=isFilm();
    if(!file.size||file.size>(movie?80:10)*1024*1024||!$('file').accept.split(',').includes(file.type)) throw Error('Choose a supported file within the size limit.');
    if(tab==='rack'){
      $('file').value='';
      return fitRailPhoto(file,true);
    }
    const url=URL.createObjectURL(file);
    try{
      let cover=null,seconds=0;
      if(movie){
        const v=document.createElement('video');v.muted=true;v.playsInline=true;
        const load=waitMedia(v,'loadeddata');v.src=url;await load;
        seconds=v.duration;
        if(!v.videoWidth||!Number.isFinite(seconds)||seconds<=0||seconds>120)throw Error('Select a video up to 120 seconds long.');
        const seek=waitMedia(v,'seeked');v.currentTime=Math.min(.55,seconds/3);await seek;
        const c=document.createElement('canvas'),ratio=Math.min(1,960/Math.max(v.videoWidth,v.videoHeight));
        c.width=Math.round(v.videoWidth*ratio);c.height=Math.round(v.videoHeight*ratio);
        c.getContext('2d').drawImage(v,0,0,c.width,c.height);
        cover=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.92));
        if(!cover)throw Error('Could not prepare a cover.');
        v.removeAttribute('src');v.load();
      }else{const img=new Image();img.src=url;await img.decode();}
      if(localUrl) URL.revokeObjectURL(localUrl);
      localUrl=url;upload=file;poster=cover;
      if(movie)draft={...draft,duration:seconds};
      dirty=true;showMedia();notice('Preview ready. Save changes to upload.');
    }catch(e){URL.revokeObjectURL(url);$('file').value='';throw e;}
  });
  async function save(next,i){
    const result=await api('save',next);
    data=result.data;
    select(tab,i);notice('Saved to the showroom.');
  }
  $('remove').onclick=()=>{
    if(creating){select(tab,Math.max(0,current().length-1));return;}
    if(!confirm('Remove this item from the showroom?'))return;
    const next=structuredClone(data);
    replaceRows(next,current().filter((_,i)=>i!==index));
    if(tab==='products')for(const r of next.reels)if(r.product===draft.id)r.product='';
    run(()=>save(next,Math.max(0,index-1)));
  };
  $('editor').onsubmit=e=>{
    e.preventDefault();
    run(async()=>{
      const next=structuredClone(data);
      if(tab==='contact'){next.phone=$('phone').value;return save(next,0);}
      const row={...draft,title:$('title').value.trim(),visible:$('visible').checked};
      if(!row.title)throw Error('Enter a title.');
      if(!$('label').disabled){
        row.label=$('label').value.trim();
        if(!row.label)throw Error('Enter a label.');
      }
      if(!upload&&!row.image&&(tab!=='rack'||creating))throw Error(isFilm()?'Choose a video first.':'Choose a photo first.');
      if(upload){
        notice('Uploading…');
        if(poster)row.video=(await api('upload',upload)).src;
        row.image=(await api('upload',poster||upload)).src;
      }
      if(isFilm())row.product=$('product').value;
      if(tab==='products'){row.price=Number($('price').value);row.sample=$('sample').checked;}
      if(tab==='drapes'){
        row.colour=$('colour').value;
        for(const key of ['description','drape','pairing'])row[key]=$(key).value.trim();
      }
      if(tab==='rack'){
        row.notes=$('notes').value.trim();
        row.hasHanger=row.image?$('hasHanger').checked:true;
        if(fabric){row.cut=fabric.crop?.cut;row.mount=fabric.crop?.mount;}
      }
      if(!$('fitKindField').hidden)row.fitKind=$('fitKind').value;
      const rows=current().filter((_,i)=>i!==index);
      rows.splice(selection,0,row);
      replaceRows(next,rows);
      await save(next,selection);
    });
  };
  run(async()=>welcome(await api('session')));
})();
