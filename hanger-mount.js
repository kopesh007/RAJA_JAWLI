// Positions are expressed in thousandths of the trimmed garment width so
// image compression and responsive resizing cannot move the hanger.
(() => {
  'use strict';
  const limit=(n,l,h)=>Math.min(h,Math.max(l,n));
  function median(values){
    values.sort((a,b)=>a-b);
    const mid=Math.floor(values.length/2);
    return values.length%2?values[mid]:(values[mid-1]+values[mid])/2;
  }

  // Find the rotation that brings the middle of the shoulders, torso and hem
  // onto one vertical axis. Use a small silhouette for the search, then rotate
  // the original once. No row-by-row resizing of the photographed fabric.
  function straighten({data,width,height},kind){
    const step=Math.max(1,Math.max(width,height)/210);
    const xs=[],ys=[];
    for(let y=0;y<height;y+=step)for(let x=0;x<width;x+=step){
      if(data[4*(Math.floor(y)*width+Math.floor(x))+3]>125){
        xs.push((x-width/2)/step);ys.push((y-height/2)/step);
      }
    }
    if(xs.length<100)return 0;
    const lo=new Float32Array(320),hi=new Float32Array(320);
    function score(deg){
      const a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
      lo.fill(200);hi.fill(-200);
      for(let i=0;i<xs.length;i++){
        const x=xs[i]*c-ys[i]*s,y=Math.round(xs[i]*s+ys[i]*c)+160;
        if(x<lo[y])lo[y]=x;
        if(x>hi[y])hi[y]=x;
      }
      const centres=[];
      let widest=0;
      for(let i=0;i<lo.length;i++)widest=Math.max(widest,hi[i]-lo[i]);
      for(let i=0;i<lo.length;i++){
        if(hi[i]-lo[i]>widest*.19)centres.push((hi[i]+lo[i])/2);
      }
      if(centres.length<8)return Infinity;
      const axis=median(centres.slice());
      let error=0;
      for(let i=0;i<centres.length;i++){
        const weight=i<centres.length*.2?(kind==='pants'?3:2):1;
        error+=weight*Math.min(Math.abs(centres[i]-axis),widest*.09);
      }
      return error/centres.length+.009*Math.abs(deg);
    }
    let best=0,cost=score(0);
    const original=cost;
    function check(deg){
      const value=score(deg);
      if(value<cost){best=deg;cost=value;}
    }
    for(let angle=-24;angle<=24;angle+=2)check(angle);
    const coarse=best;
    for(let i=-7;i<=7;i++)check(coarse+i*.25);
    return Math.abs(best)<.75||cost>original*.90?0:best;
  }
  function analyse({data,width:w,height:h},kind){
    const rows=[],cols=new Uint16Array(w);
    for(let y=0;y<h;y++){
      let left=w,right=-1,count=0;
      for(let x=0;x<w;x++)if(data[4*(y*w+x)+3]>115){
        left=Math.min(left,x);right=x;count++;cols[x]++;
      }
      rows.push({left,right,count,span:right-left+1});
    }
    const l=cols.findIndex(n=>n>=2),r=cols.findLastIndex(n=>n>=2);
    const width=r-l+1;
    const top=rows.findIndex(row=>row.count>=2),bottom=rows.findLastIndex(row=>row.count>=2);
    if(l<0||width<6||top<0||bottom-top<8)throw Error('No clear garment found. Use a photo with more contrast.');
    const height=bottom-top+1;
    const pants=kind==='pants';
    const start=rows.findIndex((row,i)=>row.count>width*(pants ? .52 : .22)&&
      (!pants||rows.slice(i,i+Math.round(height*.05)).every(v=>v.count>width*.43)));
    const neck=Math.max(top,start);
    const upper=rows.slice(neck,neck+Math.max(3,Math.round(height*.055))).filter(row=>row.span>width*.12);
    const mid=upper.length?median(upper.map(row=>(row.left+row.right)/2)):(l+r)/2;
    const centre=limit((mid-l)/width,.21,.79);
    const thin=rows.slice(top,neck).filter(a=>a.span<width*.17&&a.count>0).length;
    // An exposed wooden crown forms an arch above the collar. The photo
    // may include the arch but lose the thin metal hook during segmentation.
    // A complete metal hook can be wider than its stem. Count thin
    // rows above the arch so its curved tip doesn't hide the wire.
    const stem=rows.slice(top,neck).filter(row=>row.count>=2&&row.span<width*.062).length;
    let wood=0,gap=0;
    if(!pants&&neck-top>height*.04&&thin>height*.02){
      const col=Math.round(mid);
      for(let y=top;y<Math.min(bottom,neck+height*.075);y++){
        const p=4*(y*w+col);
        if(data[p+3]>115&&data[p]-data[p+2]>33&&data[p]>100)wood++;
        if(wood>height*.018&&data[p+3]<70)gap++;
      }
    }
    const bare=gap>height*.012&&stem<height*.052;
    const existing=!bare&&neck-top>height*.085&&thin>height*.026;
    const x=Math.round(centre*1000);
    const aspect=Math.round(1000*height/width);
    // Estimate usable width from the two shoulders or the waistband.
    const shoulder=rows[Math.min(bottom,neck+Math.round(height*.14))];
    const span=limit(Math.round((pants&&upper.length?median(upper.map(a=>a.span)):shoulder.span)*910/width),pants?420:480,980);
    // Seat both clips past the actual top edge, including a tilted waistband.
    let contact=neck;
    if(pants&&!existing){
      for(const side of [-1,1]){
        const col=limit(Math.round(l+width*(centre+side*.336*span/1000)),l,r);
        for(let y=top;y<top+height*.22;y++){
          if(data[(y*w+col)*4+3]>120){contact=Math.max(contact,y);break;}
        }
      }
    }
    const y=Math.round(1000*(contact-top)/width);
    const mode=bare?'hook':existing?'existing':pants?'clips':'wood';
    return {left:l,top,width,height,mount:{x,y,span,aspect,mode}};
  }

  function valid(m){
    return m&&['wood','clips','existing','hook'].includes(m.mode)&&
      [m.x,m.y,m.span,m.aspect].every(Number.isInteger)&&m.x>=0&&m.x<=1000&&
      m.aspect>0&&m.aspect<=50000&&m.y>=-50&&m.y<=m.aspect&&m.span>=250&&m.span<=1250;
  }
  let sequence=0;
  function layout(m,shirtSheet='assets/rack/shirts.webp'){
    if(!valid(m))throw Error('Check the hanger position.');
    const {mode,x,y,aspect,span}=m;
    if(mode==='existing')return {width:1000,height:aspect,x:0,y:0,back:'',front:''};
    if(mode==='hook'){
      const scale=1+(span-550)/1100;
      const dy=Math.round(151*scale);
      const back='<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="'+(aspect+dy)+'">'+
        '<defs><linearGradient id="brass" x2="1" y2=".3"><stop stop-color="#60472d"/><stop offset=".48" stop-color="#d7b276"/><stop offset="1" stop-color="#60472d"/></linearGradient></defs>'+
        '<path transform="translate('+x+' '+dy+') scale('+scale+')" d="M-45 -108C-33 -161 44 -149 41 -102C39 -69 0 -77 0 -42V48" fill="none" stroke="url(#brass)" stroke-width="8" stroke-linecap="round"/></svg>';
      return {width:1000,height:aspect+dy,x:0,y:dy,back,front:''};
    }
    const pants=mode==='clips';
    if(!pants){
      // The centre of the original wooden hanger sits inside the collar.
      // Clip the sheet before compositing so no fabric or arms can protrude.
      // Map the full width slider to the narrower part visible at the neck.
      const scale=1.63+(span-610)*.00135;
      const id='hanger-crown-'+(++sequence);
      const left=Math.floor(Math.min(0,x-60*scale)),right=Math.ceil(Math.max(1000,x+60*scale));
      const width=right-left,dy=Math.max(0,Math.round(128*scale-y));
      const outline='M211 65H281V149L257 151V158Q277 159 304 193L308 200L299 231Q274 217 250 206Q226 217 201 231L192 201L197 193Q221 159 243 158V150H211Z';
      const back='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+width+'" height="'+(aspect+dy)+'">'+
        '<defs><clipPath id="'+id+'"><path d="'+outline+'"/></clipPath></defs>'+
        '<g transform="translate('+(x-left)+' '+(dy+y)+') scale('+scale+') translate(-250 -194)">'+
        '<image xlink:href="'+shirtSheet+'" width="1536" height="1024" clip-path="url(#'+id+')" /></g></svg>';
      return {width,height:aspect+dy,x:-left,y:dy,back,front:''};
    }
    const reach=span/2;
    const left=Math.min(0,x-reach),right=Math.max(1000,x+reach);
    const scale=span/500,dy=Math.max(0,Math.round(200*scale-y));
    const transform='translate('+(x-left)+' '+(dy+y)+') scale('+scale+')';
    const defs='<defs>'+
      '<linearGradient id="wood" x2="0" y2="1"><stop stop-color="#50230c"/><stop offset=".13" stop-color="#b8794a"/><stop offset=".45" stop-color="#854323"/><stop offset=".92" stop-color="#603019"/><stop offset="1" stop-color="#351605"/></linearGradient>'+
      '<linearGradient id="metal"><stop stop-color="#54341c"/><stop offset=".23" stop-color="#b49352"/><stop offset=".43" stop-color="#fae2a1"/><stop offset=".72" stop-color="#96703d"/><stop offset="1" stop-color="#52321c"/></linearGradient></defs>';
    const hook='<path d="M-35 -110C-25 -151 38 -141 34 -104C32 -78 0 -80 0 -52V-7" fill="none" stroke="url(#metal)" stroke-width="8" stroke-linecap="round"/>';
    const wood='<rect x="-249" y="-79" width="498" height="47" rx="14" fill="url(#wood)" stroke="#56230a" stroke-width="2"/><path d="M-230 -32V-8H230V-32" fill="none" stroke="url(#metal)" stroke-width="7"/>';
    const clips=[-168,168].map(n=>'<rect x="'+(n-14)+'" y="-33" width="28" height="75" rx="4" fill="url(#metal)" stroke="#553413" stroke-width="2"/>').join('');
    const layer=body=>'<svg xmlns="http://www.w3.org/2000/svg" width="'+(right-left)+'" height="'+(aspect+dy)+'">'+defs+'<g transform="'+transform+'">'+body+'</g></svg>';
    return {width:right-left,height:aspect+dy,x:-left,y:dy,
      back:layer('<g transform="translate(0 -53)">'+hook+'</g>'+wood),
      front:layer(clips)};
  }
  const api={analyse,valid,layout,straighten};
  if(typeof module==='object')module.exports=api;
  else window.hangerMount=api;
})();
