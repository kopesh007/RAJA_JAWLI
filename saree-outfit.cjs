// Server-side fitting reference for a published rail photo. Derive a coordinated
// blouse, cuff and pallu from visible fabric. The hanger photo stays untouched.
const path=require('node:path');
const {readFile}=require('node:fs/promises');
const sharp=require('sharp');

const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const width=456,height=1024,offset=52;
const template=path.join(__dirname,'assets','try-on','drape-0.webp');

// Reverse the fold coordinates used by the Admin editor. This keeps hanger
// shadows from being printed across the blouse and shoulder border a second time.
let coordinates;
async function flatPanel(fabric){
  if(!coordinates){
    const data=await sharp(path.join(__dirname,'assets','rack','sarees.webp'))
      .extract({left:0,top:0,width:504,height}).ensureAlpha().raw().toBuffer();
    coordinates=require('./saree-drape.js').makeMap({data,width:504,height}).map;
  }
  const w=320,h=720;
  const panel=Buffer.alloc(w*h*4);
  for(let p=0;p<fabric.length/4;p++){
    const light=coordinates[p*3+2];
    if(light<.12||fabric[p*4+3]<200)continue;
    const x=Math.round(coordinates[p*3]*(w-1));
    const y=Math.round(coordinates[p*3+1]*(h-1));
    const i=(y*w+x)*4;
    for(let c=0;c<3;c++){
      const value=(fabric[p*4+c]-Math.max(0,light-1)*26)/light;
      panel[i+c]=clamp(Math.round(value),0,255);
    }
    panel[i+3]=255;
  }
  // Narrow pleats can cover fewer pixels than the unwrapped fabric.
  for(let y=0;y<h;y++){
    let last=-1;
    for(let x=0;x<w;x++){
      const i=(y*w+x)*4;
      if(!panel[i+3])continue;
      for(let j=last+1;j<x;j++){
        const t=last<0?1:(j-last)/(x-last);
        for(let c=0;c<3;c++){
          const left=last<0?0:panel[(y*w+last)*4+c];
          panel[(y*w+j)*4+c]=Math.round(left+(panel[i+c]-left)*t);
        }
      }
      last=x;
    }
  }
  return (u,v)=>panel.subarray((Math.round(clamp(v,.02,.99)*(h-1))*w+Math.round(clamp(u,.04,.95)*(w-1)))*4);
}

async function outfit({upload,hasHanger}){
  const [shape,source]=await Promise.all([
    sharp(template).extract({left:offset,top:0,width,height}).ensureAlpha().raw().toBuffer(),
    readFile(upload).then(bytes=>sharp(bytes).rotate().resize(504,height,{fit:'fill'}).toColourspace('srgb').ensureAlpha().raw().toBuffer())
  ]);
  const fabric=source;
  // WebP compression can leave nearly transparent pixels around the cutout.
  const fitted=hasHanger&&fabric[3]<30&&fabric[(100*504+250)*4+3]>170
    &&fabric[(255*504+70)*4+3]<30&&fabric[(255*504+150)*4+3]>170;
  const flat=fitted?await flatPanel(fabric):null;
  // Follow the changing width of the pleated photo and skip transparent edges.
  const spans=[];
  for(let y=0;y<height;y++){
    const alpha=x=>fabric[(y*504+x)*4+3];
    let left=0,right=503;
    while(left<right&&alpha(left)<160)left++;
    while(right>left&&alpha(right)<160)right--;
    if(right-left>26)spans.push({y,left,size:right-left});
  }
  if(!spans.length)throw Error('No visible fabric');
  const first=hasHanger ? .21 : .025;
  function sample(u,v){
    const row=spans[Math.round((spans.length-1)*(first+(.965-first)*clamp(v,0,1)))];
    const x=row.left+Math.round(row.size*clamp(u,.04,.96));
    return (row.y*504+x)*4;
  }

  for(let y=0;y<height;y++){
    for(let i=0;i<width;i++){
      const p=(y*width+i)*4;
      if(!shape[p+3])continue;
      const x=i+offset;
      // Sample relative to the shoulder and front pleat fan in the first drape.
      const edge=425-.395*y;
      const band=clamp((edge-x)/83,0,1);
      const pallu=y<645&&x<=edge&&x>=edge-83;
      const sleeve=(x<184||x>376)&&y<178;
      const cuff=sleeve&&y>119;
      const hem=y>880-.00095*(x-280)**2;
      let u,v;
      if(cuff||hem){
        u=sleeve?(x<184?(x-126)/62:(x-376)/62):(x-117)/328;
        v=.839+.142*clamp(sleeve?(y-119)/55:(y-879+.00095*(x-280)**2)/135,0,1);
      }else if(pallu){
        // Wrap the photographed hem over the shoulder, matching the sleeve trim.
        u=.05+.64*Math.abs(((y+90)/224)%2-1);
        v=.98-.145*band;
      }else if(sleeve){
        u=.08+.54*(x-120)/323;
        v=.09+.36*y/178;
      }else{
        const flare=clamp((y-370)/500,0,1);
        u=.05+.70*((x-280)/(248+flare*55)+.5);
        v=.045+.74*y/875;
      }
      const pixel=flat?flat(u,v):fabric.subarray(sample(u,v));
      // Retain fold lighting, without blending the red template into the fabric.
      let light=clamp(shape[p]/174,.19,1.26);
      if(pallu)light=.95+.065*Math.sin(6*band)-.23*Math.exp(-28*band);
      if(hem||cuff)light=clamp((shape[p]-.22*shape[p+1])/160,.24,1.16);
      for(let c=0;c<3;c++)shape[p+c]=clamp(Math.round(pixel[c]*light),0,255);
    }
  }
  return sharp(shape,{raw:{width,height,channels:4}});
}

module.exports={outfit};
