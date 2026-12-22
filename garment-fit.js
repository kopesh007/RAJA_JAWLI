// Shared by the browser photo editor and Node fitting service. Coordinates
// are measured in the original 1536 x 1024 rail sheets.
(() => {
  'use strict';
  const cuts={
    shirt:{kind:'shirts',x:0,y:68,width:506,height:868,start:194,end:929,cx:250},
    short:{kind:'shirts',x:0,y:68,width:506,height:868,start:194,end:929,cx:250},
    pants:{kind:'pants',x:0,y:6,width:512,height:1006,start:145,end:1007,cx:282},
    dress:{kind:'kidswear',x:0,y:56,width:500,height:846,start:213,end:897,cx:256},
    kurta:{kind:'kidswear',x:1044,y:56,width:492,height:890,start:186,end:941,cx:1282}
  };
  const defaults={shirts:'shirt',pants:'pants',kidswear:'dress'};
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const mix=(a,b,t)=>a+(b-a)*t;
  function foreground({data,width:w,height:h}){
    const at=(x,y)=>(Math.round((h-1)*y)*w+Math.round((w-1)*x))*4;
    const corners=[at(.01,.01),at(.99,.01),at(.99,.99),at(.01,.99)];
    const bg=[0,1,2].map(c=>corners.reduce((n,i)=>n+data[i+c],0)/4);
    const distance=i=>Math.max(Math.abs(data[i]-bg[0]),Math.abs(data[i+1]-bg[1]),Math.abs(data[i+2]-bg[2]));
    const noise=Math.max(...corners.map(distance));
    const plain=noise<45&&corners.every(i=>data[i+3]>190);
    const threshold=Math.max(27,noise*1.6);
    return i=>data[i+3]>110&&(!plain||distance(i)>threshold);
  }

  // Estimate the whole garment box. Unlike a rectangular silk panel, the
  // neckline, sleeve gaps and space between trouser legs can expose the table.
  function detect(photo,kind){
    const keep=foreground(photo),{width:w,height:h}=photo;
    const rows=new Uint16Array(240),cols=new Uint16Array(240);
    for(let y=0;y<240;y++)for(let x=0;x<240;x++){
      if(keep(4*(Math.floor(h*y/240)*w+Math.floor(w*x/240)))){rows[y]++;cols[x]++;}
    }
    const left=cols.findIndex(n=>n>6),right=cols.findLastIndex(n=>n>6);
    const threshold=Math.max(6,Math.max(...rows)*(kind==='pants' ? .54 : .235));
    // Ignore narrow hooks. A short horizontal bar above trousers is followed
    // by a gap, unlike the solid waistband below it.
    const top=rows.findIndex((n,i)=>n>=threshold&&(kind!=='pants'||rows.slice(i,i+18).every(m=>m>=threshold)));
    const bottom=rows.findLastIndex(n=>n>6);
    if(top<0)return null;
    if(right-left<32||bottom-top<45)return null;
    const l=left/240,r=Math.min(1,(right+1)/240),t=top/240,b=Math.min(1,(bottom+1)/240);
    return [[l,t],[r,t],[r,b],[l,b]];
  }

  // Retain only the hook, wood and hardware. The trouser clips overlap
  // the waistband, whereas shirt and dress shoulders cover the hanger.
  function hardware(cut,x,y){
    if(y<cut.start)return true;
    const d=Math.abs(x-cut.cx);
    if(cut.kind==='pants')return y<174&&Math.abs(d-114)<10;
    if(cut.kind==='shirts')return d<60&&y<208+d*.46;
    if(cut===cuts.dress)return d<77&&y<201+d*.55;
    return d<54&&y<196+d*.47;
  }

  function shape(name,sprite){
    const cut=cuts[name],{width:w,height:h}=cut;
    const base=new Uint8ClampedArray(sprite.data),rows=[];
    for(let y=0;y<h;y++){
      const line=[],sy=y+cut.y;
      for(let x=0;x<w;x++){
        const p=(y*w+x)*4,sx=x+cut.x;
        if(base[p+3]<60){base[p+3]=0;continue;}
        const collar=cut.kind==='shirts'&&sy>=cut.start&&base[p+1]>150;
        if(hardware(cut,sx,sy)&&!collar)continue;
        if((name==='short'&&sy>506&&Math.abs(sx-cut.cx)>168)||
           (name==='dress'&&sy>834&&x>484)){
          base[p+3]=0;continue;
        }
        line.push(p);
      }
      rows.push(line);
    }
    return {cut,base,rows,width:w,height:h};
  }

  function render(model,photo,points){
    const {cut,base,rows}=model,{width:w,height:h,data}=photo;
    const [tl,tr,br,bl]=points,keep=foreground(photo);
    const output=new Uint8ClampedArray(base);
    const positions=new Int32Array(720),all=new Int32Array(720);
    for(let y=0;y<rows.length;y++){
      const line=rows[y];
      if(!line.length)continue;
      const v=clamp((y+cut.y-cut.start)/(cut.end-cut.start),.012,.988);
      const ax=mix(tl[0],bl[0],v),ay=mix(tl[1],bl[1],v);
      const bx=mix(tr[0],br[0],v),by=mix(tr[1],br[1],v);
      let count=0;
      for(let k=0;k<720;k++){
        const u=k/719;
        const q=4*(Math.round(mix(ay,by,u)*(h-1))*w+Math.round(mix(ax,bx,u)*(w-1)));
        all[k]=q;
        if(keep(q))positions[count++]=q;
      }
      const samples=count>20?positions:all,n=count>20?count:720;
      for(let k=0;k<line.length;k++){
        const p=line[k],u=(k+.5)/line.length;
        const q=samples[Math.floor((.012+.976*u)*n)];
        const d=Math.abs((p/4)%cut.width+cut.x-cut.cx);
        let light;
        if(cut.kind==='shirts'){
          light=clamp((base[p]+base[p+1]) / 461,.49,1.09);
          if(d>159&&d<175&&v>.22)light*=.88;
        }else if(cut.kind==='pants'){
          light=clamp(.64+base[p+1]/88,.64,1.12);
        }else{
          const fold=Math.sin(44*u+v*1.8);
          light=.98+.08*fold-.20*Math.max(0,-fold)**5;
          if(v<.34)light=.96+.055*Math.sin(u*14);
        }
        if(y+cut.y<cut.start+14)light*=.83+.17*clamp((y+cut.y-cut.start)/14,0,1);
        for(let c=0;c<3;c++)output[p+c]=data[q+c]*light;
      }
    }
    return output;
  }
  const api={cuts,defaults,detect,shape,render,hardware};
  if(typeof module==='object')module.exports=api;
  else window.garmentFit=api;
})();
