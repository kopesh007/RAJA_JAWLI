// U²-Net small model, running on the showroom computer only.
const path=require('node:path');
const sharp=require('sharp');
const size=320,area=size*size;
let session;
async function predict(input){
  const ort=require('onnxruntime-node');
  if(!session){
    session=ort.InferenceSession.create(path.join(__dirname,'assets','segmentation','u2netp.onnx'),
      {executionProviders:['cpu'],intraOpNumThreads:3,interOpNumThreads:1}).catch(err=>{session=null;throw err;});
  }
  const model=await session;
  const floats=new Float32Array(3*area),mean=[.485,.456,.406],std=[.229,.224,.225];
  let max=1;
  for(const v of input)max=Math.max(max,v);
  for(let i=0;i<area;i++)for(let c=0;c<3;c++)floats[c*area+i]=(input[3*i+c]/max-mean[c])/std[c];
  const name=model.outputNames[0];
  const output=await model.run({[model.inputNames[0]]:new ort.Tensor('float32',floats,[1,3,size,size])},[name]);
  const mask=output[name].data;
  let lo=1,hi=0;
  for(const v of mask){lo=Math.min(lo,v);hi=Math.max(hi,v);}
  if(hi-lo<.08)throw Error('No clear foreground');
  return Buffer.from(mask.map(v=>Math.round(255*(v-lo)/(hi-lo))));
}

// A second view gives sleeves touching the image border some background
// context. Only combine views on a plain backdrop, where the padding matches.
async function segment(data,raw){
  const {width:w,height:h}=raw;
  const corners=[0,w-1,w*(h-1),w*h-1].map(i=>data.subarray(i*4,i*4+3));
  const bg=[0,1,2].map(c=>Math.round(corners.reduce((s,v)=>s+v[c],0)/4));
  const plain=corners.every(v=>v.every((n,c)=>Math.abs(n-bg[c])<28));
  const input=sharp(data,{raw}).removeAlpha();
  const low=await predict(await input.clone().resize(size,size,{fit:'fill'}).raw().toBuffer());
  if(plain){
    const pad=32,side=size-pad*2;
    const padded=await input.clone().resize(side,side,{fit:'fill'})
      .extend({left:pad,right:pad,top:pad,bottom:pad,background:{r:bg[0],g:bg[1],b:bg[2]}}).raw().toBuffer();
    const second=await predict(padded);
    const full=await sharp(second,{raw:{width:size,height:size,channels:1}})
      .extract({left:pad,top:pad,width:side,height:side}).resize(size,size,{fit:'fill'}).greyscale().raw().toBuffer();
    for(let i=0;i<area;i++)low[i]=Math.max(low[i],full[i]);
  }
  const mask=await sharp(low,{raw:{width:size,height:size,channels:1}})
    .resize(w,h,{fit:'fill'}).greyscale().raw().toBuffer();
  return {mask,plain};
}

// Follow both inseams upwards from a clear gap at the hems. Stop when
// the gap closes or the source stops supporting two distinct fabric edges.
function separateLegs(data,mask,w,h){
  const points=[];
  for(let y=Math.floor(h*.96);y>h*.70;y--){
    let x=Math.floor(w/2);
    if(mask[y*w+x]>64)continue;
    let l=x,r=x;
    while(l>0&&mask[y*w+l]<128)l--;
    while(r<w-1&&mask[y*w+r]<128)r++;
    const margin=Math.round(w*.08);
    if(r-l>w*.44||l<margin||r>=w-margin||mask[y*w+l-margin]<150||mask[y*w+r+margin]<150)continue;
    points.push({l,r,y});
  }
  if(points.length<h*.10)return;
  const median=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)];
  function line(side){
    const half=Math.floor(points.length/2);
    const slope=median(points.slice(0,half).map((p,i)=>(p[side]-points[i+half][side])/(p.y-points[i+half].y)));
    const start=median(points.map(p=>p[side]-p.y*slope));
    return y=>start+slope*y;
  }
  const left=line('l'),right=line('r');
  const radius=Math.max(2,Math.round(w*.006));
  function boundary(y,estimate){
    let best=0,edge;
    for(let x=Math.round(estimate)-radius*2;x<=estimate+radius*2;x++){
      const p=4*(y*w+x-radius),q=p+8*radius;
      const contrast=Math.max(Math.abs(data[p]-data[q]),Math.abs(data[p+1]-data[q+1]),Math.abs(data[p+2]-data[q+2]));
      const score=contrast-3*Math.abs(x-estimate);
      if(score>best){best=score;edge=x;}
    }
    return best>21?edge:undefined;
  }
  let confirmed=points[0].y;
  for(let y=confirmed;y>h*.24;y--){
    const l=left(y),r=right(y);
    if(l<radius*4||r>w-radius*4||r-l<radius||r-l>w*.45)break;
    if(confirmed-y>h*.055)break;
    if(boundary(y,l)==null||boundary(y,r)==null)continue;
    for(let row=y;row<=confirmed;row++){
      const a=left(row),b=right(row);
      for(let x=Math.ceil(a);x<b;x++){
        const p=row*w+x;
        mask[p]=Math.min(mask[p],255*Math.max(0,1-Math.min(x-a,b-x)));
      }
    }
    confirmed=y-1;
  }
}

// Light cuffs can be misread as background between the sleeve and its
// narrow contrasting trim. Bridge only short, bounded gaps near the sides.
function restoreTrim(data,mask,w,h){
  for(let x=0;x<w;x++){
    if(x>w*.18&&x<w*.82)continue;
    let run=0;
    for(let y=0;y<h*.63;y++){
      const i=y*w+x;
      if(mask[i]>170){run++;continue;}
      if(run>h*.06){
        // Find the contrasting stripe in the source, even if the model
        // dropped both the trim and its pale surround.
        let j=i;
        while(j<i+w*h*.05&&data[4*j+1]>120)j+=w;
        if(j-i>w*h*.009&&j<i+w*h*.05&&data[4*(j+w)+1]<120){
          let end=j;
          while(end<j+w*h*.015&&data[4*end+1]<150)end+=w;
          if(end<j+w*h*.015){
            for(let k=i;k<end+w*Math.round((j-i)/w*.32);k+=w)mask[k]=255;
          }
        }
      }
      run=0;
    }
  }
}

// Snap the soft, low-resolution mask to the original photograph. Compare
// nearby confident fabric and background colours on both sides of an edge.
async function refine(data,mask,w,h,kind,plain){
  const radius=Math.max(3,Math.round(Math.max(w,h)/110));
  const offsets=[];
  for(const d of [Math.ceil(radius/2),radius,radius*2]){
    for(const [x,y] of [[0,d],[0,-d],[d,0],[-d,0],[d,d],[d,-d],[-d,d],[-d,-d]])offsets.push([x,y]);
  }
  let matte=new Uint8Array(mask.length);
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    const p=i*4,a=mask[i];
    if(a<4||a>251){matte[i]=a<4?0:255;continue;}
    let inside=Infinity,outside=Infinity;
    for(const [dx,dy] of offsets){
      if(x+dx<0||x+dx>=w||y+dy<0||y+dy>=h)continue;
      const j=i+dy*w+dx,b=mask[j],q=4*j;
      if(b>20&&b<235)continue;
      const distance=(data[p]-data[q])**2+(data[p+1]-data[q+1])**2+(data[p+2]-data[q+2])**2;
      if(b>235)inside=Math.min(inside,distance);
      else outside=Math.min(outside,distance);
    }
    let score=a/255;
    if(Number.isFinite(inside+outside)){
      const confidence=Math.min(plain ? .90 : .38,(inside+outside)/950);
      score+=confidence*((outside+16)/(inside+outside+32)-score);
    }
    matte[i]=Math.min(255,Math.max(0,Math.round((score-.30)*637.5)));
  }
  if(kind==='pants')separateLegs(data,matte,w,h);
  if(plain&&(kind==='shirts'||kind==='kidswear'))restoreTrim(data,matte,w,h);
  matte=await sharp(matte,{raw:{width:w,height:h,channels:1}}).median(Math.max(w,h)>800?5:3).greyscale().raw().toBuffer();
  // Discard detached flecks, keeping the anti-aliased fringe of real pieces.
  const seen=new Uint8Array(matte.length),queue=new Int32Array(matte.length);
  for(let i=0;i<matte.length;i++){
    if(seen[i]||!matte[i])continue;
    let end=1;
    queue[0]=i;seen[i]=1;
    for(let j=0;j<end;j++){
      const id=queue[j],x=id%w;
      for(let k=id-w;k<=id+w;k+=w){
        for(let n=k-(x>0?1:0);n<=k+(x<w-1?1:0);n++){
          if(matte[n]&&!seen[n]){seen[n]=1;queue[end++]=n;}
        }
      }
    }
    if(end<Math.max(10,matte.length*.0003))for(let j=0;j<end;j++)matte[queue[j]]=0;
  }
  for(let i=0;i<matte.length;i++)data[4*i+3]=Math.min(data[4*i+3],matte[i]);
}

async function isolate(bytes,kind){
  const source=sharp(bytes,{limitInputPixels:36000000});
  const metadata=await source.metadata();
  if(!['png','jpeg','webp'].includes(metadata.format))throw Error('Unsupported image');
  const {data,info}=await source.rotate().resize(1400,1800,{fit:'inside',withoutEnlargement:true})
    .toColourspace('srgb').ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const {width,height}=info;
  const raw={width,height,channels:4};
  let transparent=0;
  for(let i=3;i<data.length;i+=4)if(data[i]<40)transparent++;
  if(transparent<width*height*.03){
    const {mask,plain}=await segment(data,raw);
    await refine(data,mask,width,height,kind,plain);
  }
  return {data,width,height};
}
module.exports={isolate};
