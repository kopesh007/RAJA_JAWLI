const path=require('node:path');
const {readFile}=require('node:fs/promises');
const sharp=require('sharp');
const fit=require('./garment-fit.js');

const templates=new Map();
async function template(name){
  if(!templates.has(name)){
    const cut=fit.cuts[name];
    const file=path.join(__dirname,'assets','rack',cut.kind+'.webp');
    const data=await sharp(file).extract({left:cut.x,top:cut.y,width:cut.width,height:cut.height})
      .ensureAlpha().raw().toBuffer();
    templates.set(name,fit.shape(name,{data}));
  }
  return templates.get(name);
}

// Only older uploads without a saved cutout need inference at display time.
// Coalesce requests for the same immutable image from the shelf and rail.
const recent=new Map();
async function isolated(product){
  if(product.mount){
    const {data,info}=await sharp(await readFile(product.upload)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    return {data,width:info.width,height:info.height,mount:product.mount};
  }
  const key=product.upload+':'+product.kind;
  if(!recent.has(key)){
    const pending=readFile(product.upload).then(bytes=>require('./garment-cutout.cjs').isolate(bytes,product.kind))
      .then(async source=>{
        const hanger=require('./hanger-mount.js');
        const angle=hanger.straighten(source,product.kind);
        if(angle){
          const raw={width:source.width,height:source.height,channels:4};
          const {data,info}=await sharp(source.data,{raw}).rotate(angle,{background:'#00000000'}).raw().toBuffer({resolveWithObject:true});
          source={data,width:info.width,height:info.height};
        }
        const {data,width,height}=source;
        const {mount,...bounds}=hanger.analyse(source,product.kind);
        const trimmed=await sharp(data,{raw:{width,height,channels:4}}).extract(bounds).raw().toBuffer();
        return {data:trimmed,width:bounds.width,height:bounds.height,mount};
      }).catch(error=>{recent.delete(key);throw error;});
    recent.set(key,pending);
    if(recent.size>4)recent.delete(recent.keys().next().value);
  }
  return recent.get(key);
}
let hangerSheet;
async function mounted(photo){
  const {data,width,height,mount}=photo;
  const garment=sharp(data,{raw:{width,height,channels:4}});
  if(mount.mode==='existing')return garment;
  if(mount.mode==='wood'&&!hangerSheet){
    const sheet=await sharp(path.join(__dirname,'assets/rack/shirts.webp')).png().toBuffer();
    hangerSheet='data:image/png;base64,'+sheet.toString('base64');
  }
  const layout=require('./hanger-mount.js').layout(mount,hangerSheet);
  const layers=[];
  if(layout.back)layers.push({input:Buffer.from(layout.back),left:0,top:0});
  layers.push({input:await garment.resize(1000,mount.aspect,{fit:'fill'}).png().toBuffer(),left:Math.round(layout.x),top:layout.y});
  if(layout.front)layers.push({input:Buffer.from(layout.front),left:0,top:0});
  return sharp({create:{width:Math.ceil(layout.width),height:layout.height,channels:4,background:'#00000000'}}).composite(layers);
}

// An original photograph may include wood inside the neckline even after
// cropping the hook. Remove connected pixels of that colour within the neck.
function removeWood(photo,top){
  const {width:w,height:h,mount}=photo;
  if(top<6)return photo.data;
  const data=Buffer.from(photo.data),cx=Math.min(w-1,Math.round(w*mount.x/1000));
  const seed=4*((top-3)*w+cx);
  if(data[seed+3]<140||data[seed]-data[seed+2]<30)return data;
  const end=Math.min(h,top+Math.ceil(w*.14));
  const stack=[top*w+cx],radius=Math.floor(.155*w);
  while(stack.length){
    const index=stack.pop(),x=index%w,y=Math.floor(index/w),p=index*4;
    if(y<top||y>=end||Math.abs(x-cx)>radius||data[p+3]<70)continue;
    if(data[p]-data[p+2]<18||Math.abs(data[p]-data[seed])>82||
      Math.abs(data[p+1]-data[seed+1])>65||Math.abs(data[p+2]-data[seed+2])>48)continue;
    data[p+3]=0;
    stack.push(index-1,index+1,index-w,index+w);
  }
  return data;
}

// The shop and cloud use the original photographed proportions. Only the
// articulated local renderer needs the fixed geometry of the camera atlas.
async function outfit(product,mode){
  const name=product.cut||fit.defaults[product.kind];
  const model=await template(name);
  const {width,height,cut}=model;
  let pixels;
  if(product.cut&&!product.mount){
    // Compatibility with previously baked hanger photos.
    pixels=await sharp(await readFile(product.upload)).ensureAlpha().resize(width,height,{fit:'fill'}).raw().toBuffer();
  }else{
    const photo=await isolated(product);
    if(mode==='hanger')return mounted(photo);
    const top=['existing','hook'].includes(photo.mount.mode)?Math.min(photo.height-1,Math.round(photo.width*photo.mount.y/1000)):0;
    const pixelsOnly=product.kind!=='pants'&&top?removeWood(photo,top):photo.data;
    const clean=sharp(pixelsOnly,{raw:{width:photo.width,height:photo.height,channels:4}})
      .extract({left:0,top,width:photo.width,height:photo.height-top});
    if(mode==='reference')return clean;
    const {data,info}=await clean.resize(1152,1440,{fit:'inside',withoutEnlargement:true}).raw().toBuffer({resolveWithObject:true});
    const flat={data,width:info.width,height:info.height};
    pixels=fit.render(model,flat,[[0,0],[1,0],[1,1],[0,1]]);
  }
  const raw={width,height,channels:4};
  if(mode==='hanger')return sharp(pixels,{raw});
  const cloth=Buffer.alloc(width*height*4);
  for(const line of model.rows)for(const p of line){
    cloth[p]=pixels[p];cloth[p+1]=pixels[p+1];cloth[p+2]=pixels[p+2];cloth[p+3]=model.base[p+3];
  }
  const result=sharp(cloth,{raw});
  if(mode==='texture'){
    return result.extend({left:cut.x,top:cut.y,right:1536-cut.x-width,bottom:1024-cut.y-height,background:'#00000000'});
  }
  return result.extract({left:0,top:cut.start-cut.y,width,height:cut.end-cut.start+1});
}

module.exports={outfit};
