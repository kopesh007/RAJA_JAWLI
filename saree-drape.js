// Map a flat fabric photograph to the first silhouette in assets/rack/sarees.webp.
// Only the wood, hook, outline and fold lighting come from the showroom asset.
(() => {
  'use strict';
  const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
  const mix=(a,b,t)=>a+(b-a)*t;
  const frame=()=>[[0,0],[1,0],[1,1],[0,1]];
  function valid(points) {
    return points.every(([x,y],i)=>{
      const [a,b]=points[(i+1)%4],[c,d]=points[(i+2)%4];
      return x>=0&&y>=0&&x<=1&&y<=1&&(a-x)*(d-y)-(b-y)*(c-x)>.012;
    });
  }

  // Estimate four straight fabric edges on a contrasting surface. Fit the
  // centre of each edge first so shadows or a skewed corner have less weight.
  function detect({data,width:w,height:h}){
    const at=(x,y)=>4*(Math.round(y*(h-1))*w+Math.round(x*(w-1)));
    const corners=frame().map(([x,y])=>at(mix(.012,.988,x),mix(.012,.988,y)));
    const bg=[0,1,2].map(c=>corners.reduce((sum,i)=>sum+data[i+c],0)/4);
    function distance(i){
      return Math.max(...bg.map((v,c)=>Math.abs(data[i+c]-v)));
    }
    const noise=Math.max(...corners.map(distance));
    if(noise>44)return null;
    const level=Math.max(34,noise*2);
    function edge(vertical,reverse){
      const samples=[];
      for(let k=20;k<=80;k+=2){
        const a=k/100;
        let streak=0;
        for(let j=0;j<120;j++){
          const b=reverse?1-j/200:j/200;
          const i=vertical?at(b,a):at(a,b);
          streak=distance(i)>level&&data[i+3]>220?streak+1:0;
          if(streak===3){samples.push([a,b+(reverse ? .006 : -.006)]);break;}
        }
      }
      if(samples.length<12)return null;
      const sorted=samples.map(p=>p[1]).sort((a,b)=>a-b);
      const median=sorted[Math.floor(sorted.length/2)];
      const kept=samples.filter(p=>Math.abs(p[1]-median)<.085);
      if(kept.length<12)return null;
      const avg=k=>kept.reduce((s,p)=>s+p[k],0)/kept.length;
      const x=avg(0),y=avg(1);
      const m=kept.reduce((s,[u,v])=>s+(u-x)*(v-y),0)/kept.reduce((s,[u])=>s+(u-x)**2,0);
      if(Math.abs(m)>.42)return null;
      return [m,y-m*x];
    }
    const l=edge(true,false),r=edge(true,true),t=edge(false,false),b=edge(false,true);
    if(!l||!r||!t||!b)return null;
    const cross=([a,b],[c,d])=>{
      const x=(a*d+b)/(1-a*c);
      return [clamp(x),clamp(x*c+d)];
    };
    const points=[cross(l,t),cross(r,t),cross(r,b),cross(l,b)];
    return valid(points)&&points[0][0]<points[1][0]&&points[0][1]<points[3][1]?points:null;
  }

  // Measured X landmarks at each height: selvage, pleat valleys and outer panel.
  const rows=[
    [190,122,191,225,246,260,271,278,396],
    [300,115,165,205,233,258,265,277,406],
    [400,102,151,205,234,256,266,280,414],
    [500,86,144,190,226,254,268,287,423],
    [600,72,132,175,218,251,271,294,431],
    [700,59,122,157,210,250,276,304,442],
    [800,49,102,130,203,250,282,317,455],
    [840,46,96,122,199,250,285,322,459],
    [970,33,78,100,188,251,297,342,474],
    [1024,27,72,94,184,252,302,350,480]
  ];
  const uv=[0,.137,.272,.414,.55,.652,.75,1];
  function landmarks(y){
    const i=rows.findIndex(line=>line[0]>y);
    const a=rows[i-1],b=rows[i];
    return a.slice(1).map((x,j)=>mix(x,b[j+1],(y-a[0])/(b[0]-a[0])));
  }

  function makeMap({width,height,data}){
    const map=new Float32Array(width*height*3);
    const base=new Uint8ClampedArray(data);
    const hem=new Int16Array(width);
    for(let x=0;x<width;x++){
      let y=height-1;
      while(y>0&&data[(y*width+x)*4+3]<100)y--;
      hem[x]=y;
    }
    for(let y=179;y<height;y++){
      const line=landmarks(Math.max(y,190));
      // Continue the pleats through the hem without copying any gold motifs.
      const sy=Math.min(y,832),ref=landmarks(Math.max(190,sy));
      let k=0;
      for(let x=0;x<width;x++){
        const p=y*width+x;
        if(!base[4*p+3])continue;
        const top=195-(x-120)*.029;
        if(y<220&&(x<line[0]-2||x>line[7]+2||y<top-2)){
          // Trim stray red pixels around the bar, retaining the wooden ends.
          if(data[4*p]>3*data[4*p+1])base[4*p+3]=0;
          continue;
        }
        while(k<6&&x>line[k+1])k++;
        const t=clamp((x-line[k])/(line[k+1]-line[k]));
        const fold=t+.088*Math.sin(t*Math.PI*2);
        const u=mix(uv[k],uv[k+1],k===6?t:fold);
        const sx=Math.min(ref[6]-2,mix(ref[k],ref[k+1],t));
        const sample=(sy*width+Math.round(sx))*4;
        let shade=clamp(data[sample]/174,.17,1.32);
        if(k===6){
          shade=.97+.075*Math.sin(5*t)-.34*Math.exp(-13*t)-.26*t**9;
        }
        const depth=y-top;
        if(depth<19)shade=mix(.64+.46*Math.exp(-(((depth-5)/3)**2))+.015*depth,shade,clamp(depth/19));
        const bottom=hem[x],gap=bottom-y;
        if(gap<17)shade*=.55+.45*clamp(gap/17);
        const end=k===6?mix(996,975,t):1015-.00055*(x-211)**2;
        const ripple=.0045*Math.cos(2*Math.PI*t)*(k===6?1-t:1);
        const v=clamp(depth/(end-top)+ripple*clamp(depth/280));
        map[p*3]=u;map[p*3+1]=v;map[p*3+2]=shade;
      }
    }
    return {width,height,map,base};
  }

  function render({width,height,map,base},photo,points,step=1){
    const {data,width:w,height:h}=photo;
    const out=new Uint8ClampedArray(width*height*4/(step*step));
    const [tl,tr,br,bl]=points;
    let j=0;
    for(let y=0;y<height;y+=step)for(let x=0;x<width;x+=step,j+=4){
      const p=y*width+x;
      if(!base[4*p+3])continue;
      const light=map[p*3+2];
      if(!light){
        out[j]=base[4*p];out[j+1]=base[4*p+1];out[j+2]=base[4*p+2];out[j+3]=base[4*p+3];
        continue;
      }
      const u=map[p*3],v=map[p*3+1];
      const px=mix(mix(tl[0],tr[0],u),mix(bl[0],br[0],u),v)*(w-1);
      const py=mix(mix(tl[1],tr[1],u),mix(bl[1],br[1],u),v)*(h-1);
      const a=Math.min(Math.floor(px),w-2),b=Math.min(Math.floor(py),h-2);
      const offset=4*(b*w+a);
      for(let c=0;c<3;c++){
        const i=offset+c,s=i+4*w;
        const value=mix(mix(data[i],data[i+4],px-a),mix(data[s],data[s+4],px-a),py-b);
        out[j+c]=value*light+Math.max(0,light-1)*26;
      }
      out[j+3]=base[p*4+3];
    }
    return out;
  }
  if(typeof module==='object'){module.exports={detect,valid,frame,makeMap,render};return;}

  const $=id=>document.getElementById(id);
  const panel=$('drapeStudio'),bounds=$('fitBounds'),source=$('fabricPhoto'),result=$('drapedPhoto');
  const handles=Array.from(bounds.querySelectorAll('button'));
  const canvas=()=>document.createElement('canvas');
  let template;
  async function layout(){
    if(template)return template;
    const img=new Image();img.src='assets/rack/sarees.webp';await img.decode();
    const c=canvas();c.width=504;c.height=1024;
    const ctx=c.getContext('2d');
    ctx.drawImage(img,0,0);
    template=makeMap(ctx.getImageData(0,0,c.width,c.height));
    return template;
  }
  function transparent(img){
    const c=canvas();c.width=c.height=32;
    const ctx=c.getContext('2d');ctx.drawImage(img,0,0,32,32);
    const pixels=ctx.getImageData(0,0,32,32).data;
    let clear=0;
    for(let i=3;i<pixels.length;i+=4)if(pixels[i]<128)clear++;
    return clear>12;
  }
  async function edit(img,initial){
    $('railCut').hidden=true;
    const map=await layout();
    source.setAttribute('aria-label','Photo with adjustable garment outline');
    result.setAttribute('aria-label','Garment on the rail');
    const ctx=source.getContext('2d',{willReadFrequently:true});
    const ratio=Math.min(1,1800/Math.max(img.naturalWidth,img.naturalHeight));
    const w=Math.max(2,Math.round(img.naturalWidth*ratio)),h=Math.max(2,Math.round(img.naturalHeight*ratio));
    let angle=initial?.angle||0,points,photo,raf,drag,choice;
    const events=new AbortController();
    const on=(el,type,fn)=>el.addEventListener(type,fn,{signal:events.signal});
    const status=text=>{$('fitStatus').textContent=text;};
    function preview(target,step){
      target.width=map.width/step;target.height=map.height/step;
      const pixels=render(map,photo,points,step);
      target.getContext('2d').putImageData(new ImageData(pixels,target.width,target.height),0,0);
    }
    function resize(){
      const box=bounds.parentElement;
      const scale=Math.min((box.clientWidth-42)/source.width,(box.clientHeight-42)/source.height);
      bounds.style.width=source.width*scale+'px';
      bounds.style.height=source.height*scale+'px';
    }
    function paint(){
      ctx.putImageData(photo,0,0);
      ctx.beginPath();
      points.forEach(([x,y],i)=>{
        handles[i].style.left=x*100+'%';handles[i].style.top=y*100+'%';
        ctx.lineTo(x*source.width,y*source.height);
      });
      ctx.closePath();ctx.lineWidth=2*source.width/Math.max(1,bounds.clientWidth);
      ctx.strokeStyle='#ffdb70';ctx.stroke();
      ctx.rect(0,0,source.width,source.height);
      ctx.fillStyle='#15071499';ctx.fill('evenodd');
      cancelAnimationFrame(raf);
      raf=requestAnimationFrame(()=>preview(result,2));
    }
    function find(){
      const guess=detect(photo);
      points=guess||frame();
      status(guess?'Check the edges and details before using this preview.':'Check all four corners. For best results, use a plain, contrasting surface.');
      paint();
    }
    function orient(saved){
      source.width=angle%2?h:w;source.height=angle%2?w:h;
      ctx.save();ctx.translate(source.width/2,source.height/2);ctx.rotate(angle*Math.PI/2);
      ctx.drawImage(img,-w/2,-h/2,w,h);ctx.restore();
      photo=ctx.getImageData(0,0,source.width,source.height);
      resize();
      if(saved){points=structuredClone(saved);paint();}
      else find();
    }
    function move(i,x,y){
      const next=points.slice();next[i]=[clamp(x),clamp(y)];
      if(!valid(next))return;
      points=next;paint();
    }
    handles.forEach((btn,i)=>{
      on(btn,'pointerdown',e=>{
        btn.setPointerCapture(e.pointerId);
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,from:points[i]};
      });
      on(btn,'pointermove',e=>{
        if(drag?.id!==e.pointerId)return;
        move(i,drag.from[0]+(e.clientX-drag.x)/bounds.clientWidth,drag.from[1]+(e.clientY-drag.y)/bounds.clientHeight);
      });
      on(btn,'lostpointercapture',()=>{drag=null;});
      on(btn,'keydown',e=>{
        const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
        if(!dir)return;
        e.preventDefault();
        const d=e.shiftKey ? .04 : .004;
        move(i,points[i][0]+dir[0]*d,points[i][1]+dir[1]*d);
      });
    });
    on($('turnPhoto'),'click',()=>{angle=(angle+1)%4;orient();});
    on($('fullFabric'),'click',()=>{points=frame();paint();status('Using the whole photo. Check for background along the edges.');});
    on($('findFabric'),'click',find);
    on($('fitCancel'),'click',()=>panel.close());
    on($('keepPhoto'),'click',()=>{choice='original';panel.close();});
    on($('applyDrape'),'click',()=>{choice='drape';panel.close();});
    const observer=new ResizeObserver(resize);
    try{
      panel.showModal();
      observer.observe(bounds.parentElement);
      orient(initial?.points);
      await new Promise(resolve=>on(panel,'close',resolve));
      if(choice!=='drape')return choice;
      const output=canvas();preview(output,1);
      const blob=await new Promise(resolve=>output.toBlob(resolve,'image/webp',.95));
      if(!blob)throw Error('Could not prepare this saree. Try a smaller photo.');
      return {blob,angle,points};
    }finally{
      events.abort();observer.disconnect();cancelAnimationFrame(raf);
      if(panel.open)panel.close();
      source.width=result.width=1;
      status('');
    }
  }
  window.sareeDrape={edit,transparent};
})();
