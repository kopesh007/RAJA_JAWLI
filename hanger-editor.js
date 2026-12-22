(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const canvas=(width,height)=>Object.assign(document.createElement('canvas'),{width,height});
  async function isolate(img,original,initial,existing,kind){
    if(initial?.source)return initial.source;
    const bytes=original||await (await fetch(img.src)).blob();
    if(existing?.mount)return bytes;
    const response=await fetch('/api/admin/cutout',{method:'POST',headers:{'X-Showroom':'admin','X-Garment':kind},body:bytes});
    if(response.status===401)throw Error('Sign in again to prepare a photo.');
    if(!response.ok)throw Error('Could not isolate the garment. Try a clearer photo against a contrasting background.');
    return response.blob();
  }
  async function edit(img,original,kind,initial,existing){
    const source=await isolate(img,original,initial,existing,kind);
    const bitmap=await createImageBitmap(source);
    const layer=canvas(bitmap.width,bitmap.height),ctx=layer.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(bitmap,0,0);bitmap.close();
    const panel=$('drapeStudio'),view=$('fabricPhoto'),preview=$('mountPreview'),box=$('fitBounds');
    const paint=view.getContext('2d'),style=$('railCut'),mode=$('mountMode');
    const originalPhoto=canvas(layer.width,layer.height);
    originalPhoto.getContext('2d').drawImage(img,0,0,layer.width,layer.height);
    const start=canvas(layer.width,layer.height);start.getContext('2d').drawImage(layer,0,0);
    let brush='erase',drawing=false,choice,objectUrl,blob,placement,angle=initial?.angle||0,last;
    const events=new AbortController();
    const on=(el,type,fn)=>el.addEventListener(type,fn,{signal:events.signal});
    const fit=window.garmentFit;
    const names={shirt:'Long sleeves',short:'Short sleeves',pants:'Trousers',dress:'Dress',kurta:'Kurta set'};
    const options=Object.keys(names).filter(name=>fit.cuts[name].kind===kind);
    const previous=initial||existing;
    style.replaceChildren(...options.map(key=>new Option(names[key],key)));
    style.value=previous?.cut||fit.defaults[kind];
    style.hidden=options.length<2;
    const sliders={x:$('mountX'),y:$('mountY'),span:$('mountSpan')};
    const level=$('mountLevel');
    let tilt=0,frame;
    const status=text=>{$('fitStatus').textContent=text;};
    const undo=[],redo=[];
    let committed,pendingInput;
    function controls(){
      $('mountUndo').disabled=!undo.length;
      $('mountRedo').disabled=!redo.length;
    }
    function state(){
      return {angle,tilt,cut:style.value,mount:placement&&{...placement}};
    }
    // Save exact pixels only in the tiles touched by a stroke. A slider
    // adjustment uses no image storage, and Reset snapshots the full layer.
    function snapshot(tiles=[]){
      const item={...(committed||state()),tiles:new Map()};
      for(const [key,{x,y,image}] of tiles){
        item.tiles.set(key,{x,y,image:ctx.getImageData(x,y,image.width,image.height)});
      }
      return item;
    }
    function trimHistory(){
      let budget=48*1024*1024;
      for(let i=undo.length-1;i>=0;i--){
        for(const {image} of undo[i].tiles.values())budget-=image.data.byteLength;
        if(budget<0||undo.length-i>40){undo.splice(0,i+1);break;}
      }
    }
    function remember(full=false){
      const item=snapshot();
      if(full)item.tiles.set(0,{x:0,y:0,image:ctx.getImageData(0,0,layer.width,layer.height)});
      undo.push(item);redo.length=0;
      trimHistory();controls();
    }
    function saveBrushArea(x,y,r){
      const tiles=undo.at(-1).tiles;
      const l=Math.max(0,Math.floor((Math.min(x,last?.x??x)-r)/128)*128);
      const t=Math.max(0,Math.floor((Math.min(y,last?.y??y)-r)/128)*128);
      const right=Math.min(layer.width,Math.max(x,last?.x??x)+r);
      const bottom=Math.min(layer.height,Math.max(y,last?.y??y)+r);
      for(let ty=t;ty<bottom;ty+=128)for(let tx=l;tx<right;tx+=128){
        const key=ty*layer.width+tx;
        if(!tiles.has(key)){
          const image=ctx.getImageData(tx,ty,Math.min(128,layer.width-tx),Math.min(128,layer.height-ty));
          tiles.set(key,{x:tx,y:ty,image});
        }
      }
    }
    function travel(from,to){
      if(!from.length||drawing)return;
      cancelAnimationFrame(frame);pendingInput=null;
      const item=from.pop();
      to.push(snapshot(item.tiles));
      while(angle!==item.angle)rotate();
      for(const {image,x,y} of item.tiles.values())ctx.putImageData(image,x,y);
      style.value=item.cut;committed=item;
      draw();controls();refresh(item.mount,item.tilt);
    }
    function beginInput(e){
      if(pendingInput!==e.target){remember();pendingInput=e.target;}
    }
    const brushSize=$('mountBrush'),ring=$('brushRing'),board=box.parentElement;
    let zoom=1,ringTimer,pan;
    const panButton=$('mountPan');
    function panning(active){
      pan=null;ring.hidden=true;
      panButton.setAttribute('aria-pressed',String(active));
      board.classList.toggle('panning',active);
    }
    on(panButton,'click',()=>panning(!board.classList.contains('panning')));
    function showBrush(x,y){
      clearTimeout(ringTimer);
      ring.style.left=x+'px';ring.style.top=y+'px';ring.hidden=false;
    }
    function sizeBrush(show=true){
      const diameter=Number(brushSize.value);
      ring.style.width=ring.style.height=diameter+'px';
      $('brushValue').value=diameter+' px';
      brushSize.setAttribute('aria-valuetext',diameter+' pixels');
      if(show){
        const bounds=box.getBoundingClientRect(),area=board.getBoundingClientRect();
        showBrush(area.left+area.width/2-bounds.left,area.top+area.height/2-bounds.top);
        ringTimer=setTimeout(()=>ring.hidden=true,1200);
      }
    }
    function pointer(e){
      const rect=view.getBoundingClientRect();
      showBrush(e.clientX-rect.left,e.clientY-rect.top);
    }
    on(brushSize,'input',()=>sizeBrush());
    on(brushSize,'focus',()=>sizeBrush());
    on(view,'pointerleave',()=>{if(!drawing)ring.hidden=true;});
    on($('zoomPhoto'),'click',()=>{
      zoom=zoom===3?1:zoom+1;
      board.classList.toggle('zoomed',zoom>1);
      panButton.hidden=zoom===1;
      if(zoom===1)panning(false);
      $('zoomPhoto').textContent='Zoom '+zoom+'×';
      resize();
      board.scrollLeft=(board.scrollWidth-board.clientWidth)/2;
      board.scrollTop=(board.scrollHeight-board.clientHeight)/2;
    });
    on(panel,'keydown',e=>{
      const key=e.key.toLowerCase();
      if((e.ctrlKey||e.metaKey)&&!e.altKey&&(key==='z'||key==='y')){
        e.preventDefault();
        if(key==='y'||e.shiftKey)travel(redo,undo);else travel(undo,redo);
      }else if(key==='['||key===']'){
        e.preventDefault();
        brushSize.value=Number(brushSize.value)+(key===']'?2:-2);
        sizeBrush();
      }
    });
    function resize(){
      const pad=parseFloat(getComputedStyle(board).paddingLeft)*2;
      const scale=zoom*Math.min((board.clientWidth-pad)/layer.width,(board.clientHeight-pad)/layer.height);
      box.style.width=scale*layer.width+'px';box.style.height=scale*layer.height+'px';
    }
    function draw(){
      paint.clearRect(0,0,view.width,view.height);
      paint.globalAlpha=.21;paint.drawImage(originalPhoto,0,0);paint.globalAlpha=1;
      paint.drawImage(layer,0,0);
      controls();
    }
    function selectBrush(name){
      panning(false);
      brush=name;
      ring.classList.toggle('restore',brush==='restore');
      $('mountErase').setAttribute('aria-pressed',String(name==='erase'));
      $('mountRestore').setAttribute('aria-pressed',String(name==='restore'));
    }
    function display(){
      if(!objectUrl||!placement)return;
      placement.mode=mode.value;
      for(const [key,input] of Object.entries(sliders)){
        placement[key]=Number(input.value);input.disabled=mode.value==='existing'||(key==='y'&&mode.value==='hook');
        input.parentElement.querySelector('output').value=input.disabled?'—':Number(input.value)/10+'%';
      }
      committed=state();
      window.rackArt.draw({image:objectUrl,mount:placement,category:kind},preview);
    }
    let version=0;
    async function refresh(saved,degrees){
      const id=++version;
      cancelAnimationFrame(frame);
      $('applyDrape').disabled=true;
      let pixels=ctx.getImageData(0,0,layer.width,layer.height);
      tilt=degrees??window.hangerMount.straighten(pixels,kind);
      level.value=tilt;
      $('levelValue').value=tilt+'°';
      let aligned=layer;
      if(tilt){
        const a=tilt*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));
        aligned=canvas(Math.ceil(c*layer.width+s*layer.height),Math.ceil(c*layer.height+s*layer.width));
        const g=aligned.getContext('2d');
        g.translate(aligned.width/2,aligned.height/2);
        g.rotate(a);
        g.drawImage(layer,-layer.width/2,-layer.height/2);
        pixels=g.getImageData(0,0,aligned.width,aligned.height);
      }
      let bounds;
      try{bounds=window.hangerMount.analyse(pixels,kind);}
      catch(err){status(err.message);preview.replaceChildren();placement=null;committed=state();return;}
      const {left,top,width,height,mount}=bounds;
      const crop=canvas(width,height);
      crop.getContext('2d').drawImage(aligned,-left,-top);
      placement={...mount,...saved,aspect:mount.aspect};
      mode.value=placement.mode;
      sliders.y.max=Math.min(mount.aspect,Math.max(300,placement.y+100));
      for(const [key,input] of Object.entries(sliders))input.value=placement[key];
      committed=state();
      const cutout=await new Promise(resolve=>crop.toBlob(resolve,'image/webp',.98));
      if(id!==version||events.signal.aborted)return;
      if(!cutout){status('Could not prepare this photo.');return;}
      if(objectUrl)URL.revokeObjectURL(objectUrl);
      objectUrl=URL.createObjectURL(cutout);blob=cutout;
      display();
      $('applyDrape').disabled=false;
      status(matchMedia('(pointer:coarse)').matches?'Zoom in and use Pan photo to move around. Choose Erase or Restore to brush.':'Ctrl+Z to undo · Ctrl+Shift+Z to redo · [ and ] to resize the brush.');
    }
    function rotate(){
      for(const c of [layer,originalPhoto,start]){
        const copy=canvas(c.width,c.height);copy.getContext('2d').drawImage(c,0,0);
        c.width=copy.height;c.height=copy.width;
        const g=c.getContext('2d');g.save();g.translate(c.width,0);g.rotate(Math.PI/2);g.drawImage(copy,0,0);g.restore();
      }
      angle=(angle+1)%4;
      view.width=layer.width;view.height=layer.height;
      ring.hidden=true;resize();draw();
    }
    function stroke(e){
      const rect=view.getBoundingClientRect();
      const x=(e.clientX-rect.left)*layer.width/rect.width,y=(e.clientY-rect.top)*layer.height/rect.height;
      const radius=Number(brushSize.value)*layer.width/(2*rect.width);
      saveBrushArea(x,y,radius+2);
      const steps=last?Math.ceil(Math.hypot(x-last.x,y-last.y)/(radius*.65)):1;
      ctx.save();ctx.beginPath();
      for(let i=1;i<=steps;i++){
        const px=last?last.x+(x-last.x)*i/steps:x,py=last?last.y+(y-last.y)*i/steps:y;
        ctx.moveTo(px+radius,py);ctx.arc(px,py,radius,0,2*Math.PI);
      }
      last={x,y};ctx.clip();
      ctx.clearRect(0,0,layer.width,layer.height);
      if(brush==='restore')ctx.drawImage(originalPhoto,0,0);
      ctx.restore();draw();
    }
    on(view,'pointerdown',e=>{
      if(!e.isPrimary||e.button!==0||drawing)return;
      if(board.classList.contains('panning')){
        pan={x:e.clientX+board.scrollLeft,y:e.clientY+board.scrollTop};
        view.setPointerCapture(e.pointerId);return;
      }
      remember();
      ++version;cancelAnimationFrame(frame);
      $('applyDrape').disabled=true;
      last=null;view.setPointerCapture(e.pointerId);drawing=true;pointer(e);stroke(e);
    });
    on(view,'pointermove',e=>{
      if(!e.isPrimary)return;
      if(pan){board.scrollLeft=pan.x-e.clientX;board.scrollTop=pan.y-e.clientY;return;}
      if(board.classList.contains('panning'))return;
      pointer(e);if(drawing)stroke(e);
    });
    on(view,'lostpointercapture',e=>{
      pan=null;
      if(!drawing)return;
      drawing=false;trimHistory();
      if(e.pointerType!=='mouse'||!view.matches(':hover'))ring.hidden=true;
      refresh(placement,tilt);
    });
    on($('mountUndo'),'click',()=>travel(undo,redo));
    on($('mountRedo'),'click',()=>travel(redo,undo));
    on($('mountErase'),'click',()=>selectBrush('erase'));
    on($('mountRestore'),'click',()=>selectBrush('restore'));
    on($('findFabric'),'click',()=>{
      remember(true);ctx.clearRect(0,0,layer.width,layer.height);ctx.drawImage(start,0,0);
      draw();refresh();
    });
    on($('turnPhoto'),'click',()=>{remember();rotate();refresh();});
    on(mode,'change',()=>{remember();display();});
    on(style,'change',()=>{remember();committed=state();});
    for(const slider of [level,...Object.values(sliders)]){
      on(slider,'input',beginInput);
      on(slider,'change',()=>pendingInput=null);
    }
    on(level,'input',()=>{
      cancelAnimationFrame(frame);
      $('applyDrape').disabled=true;
      frame=requestAnimationFrame(()=>refresh({mode:mode.value},Number(level.value)));
    });
    for(const slider of Object.values(sliders))on(slider,'input',display);
    on($('fitCancel'),'click',()=>panel.close());
    on($('keepPhoto'),'click',()=>{choice='original';panel.close();});
    on($('applyDrape'),'click',()=>{choice='apply';panel.close();});
    const observer=new ResizeObserver(resize);
    const ids=['fitTitle','fitGuide','applyDrape','findFabric'];
    const labels=ids.map(id=>$(id).textContent);
    try{
      panel.classList.add('ai-fit');
      $('fitTitle').textContent='Fit to hanger';
      $('fitGuide').textContent='Check the alignment in the rail preview. Brush over the photo to erase or restore details.';
      $('applyDrape').textContent='Use on rail';
      $('findFabric').textContent='Reset';
      $('fullFabric').hidden=$('drapedPhoto').hidden=true;
      $('mountTools').hidden=preview.hidden=false;
      view.setAttribute('aria-label','Brush to erase or restore fabric');
      view.width=layer.width;view.height=layer.height;
      $('zoomPhoto').hidden=false;
      $('zoomPhoto').textContent='Zoom 1×';
      ring.hidden=true;sizeBrush(false);
      panel.showModal();
      const done=new Promise(resolve=>on(panel,'close',resolve));
      observer.observe(box.parentElement);
      resize();selectBrush('erase');
      const turns=angle;angle=0;
      for(let i=0;i<turns;i++)rotate();
      if(initial?.edited)ctx.putImageData(initial.edited,0,0);
      draw();await refresh(previous?.mount,initial?.tilt??(existing?.mount?0:undefined));
      await done;
      if(choice!=='apply')return choice;
      return {blob,source,angle,tilt,edited:ctx.getImageData(0,0,layer.width,layer.height),cut:style.value,mount:placement};
    }finally{
      events.abort();observer.disconnect();cancelAnimationFrame(frame);if(panel.open)panel.close();
      if(objectUrl)URL.revokeObjectURL(objectUrl);
      clearTimeout(ringTimer);
      panning(false);panButton.hidden=true;
      $('zoomPhoto').hidden=ring.hidden=true;
      board.classList.remove('zoomed');
      panel.classList.remove('ai-fit');
      ids.forEach((id,i)=>{$(id).textContent=labels[i];});
      $('fullFabric').hidden=$('drapedPhoto').hidden=$('applyDrape').disabled=false;
      $('mountTools').hidden=preview.hidden=true;
      preview.replaceChildren();view.width=1;status('');
    }
  }
  window.hangerEditor={edit};
})();
