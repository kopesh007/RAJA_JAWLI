// The editor is served by the loopback preview. Keep credentials and uploads outside the static allowlist.
const path=require('node:path');
const fs=require('node:fs');
const {randomBytes,randomUUID,scrypt,timingSafeEqual}=require('node:crypto');
const derive=require('node:util').promisify(scrypt);
const defaults=require('./showcase-data.js');
const sections=['silks','drapes','rack','products','reels'];
const photoSet=new Set(sections.flatMap(key=>defaults[key].map(x=>x.image).filter(Boolean)));
const movieSet=new Set(defaults.reels.map(x=>x.video));
const builtIns=new Map(['silks','drapes','rack'].flatMap(key=>
  defaults[key].map(row=>[row.id,{section:key,category:row.category}])
));
const categories=new Set(defaults.rack.map(row=>row.category));
const {cuts}=require('./garment-fit.js');
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const kinds={jpg:'image/jpeg',webp:'image/webp',mp4:'video/mp4',webm:'video/webm'};
const filePattern=/^media\/[a-f0-9-]{36}\.(jpg|webp|mp4|webm)$/;
const requireValid=(ok,msg='Check the highlighted details.',status=400)=>{
  if(!ok) throw Object.assign(Error(msg),{status});
};
async function body(req,max) {
  const chunks=[];
  let size=0;
  for await(const chunk of req){
    size+=chunk.length;
    requireValid(size<=max,'File too large.',413);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
function publicData(data) {
  const visible={version:data.version,phone:data.phone};
  for(const key of sections)visible[key]=data[key].filter(item=>item.visible);
  const productIds=new Set(visible.products.map(item=>item.id));
  visible.reels=visible.reels.map(r=>({...r,product:productIds.has(r.product)?r.product:''}));
  return visible;
}
function createShowcase(dir=path.join(__dirname,'.showroom')) {
  const file=path.join(dir,'content.json'),auth=path.join(dir,'admin.json');
  // Older saves contain only occasion cards and reels. Preserve deliberate empty lists.
  const stored=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{};
  let data={...defaults,...stored};
  const sessions=new Map(),attempts=[];
  const now=()=>Date.now();
  const localFile=src=>path.join(dir,path.basename(src));
  function media(src,movie) {
    if(typeof src==='string' && (movie?movieSet:photoSet).has(src)) return src;
    const match=typeof src==='string' && filePattern.exec(src);
    requireValid(match && kinds[match[1]].startsWith(movie?'video/':'image/') && fs.existsSync(localFile(src)),'Choose a valid media file.');
    return src;
  }
  function validate(next) {
    requireValid(next?.version===data.version,'Another editor saved changes. Reload before editing.',409);
    const phone=String(next.phone||'').replace(/[\s()-]/g,'');
    requireValid(!phone || /^\+?[0-9]{7,15}$/.test(phone),'Use 7 to 15 digits for the showroom number.');
    const clean=(s,max)=>{
      requireValid(typeof s==='string' && s.trim().length && s.trim().length<=max,'Check title and label lengths.');
      return s.trim();
    };
    const note=(s='')=>{
      requireValid(typeof s==='string'&&s.trim().length<=200,'Use up to 200 characters per note.');
      return s.trim();
    };
    // Only archive, drape and hanger items share a wishlist namespace.
    const catalogueIds=new Set();
    function list(section){
      const shared=['silks','drapes','rack'].includes(section);
      const items=shared&&next[section]===undefined?data[section]:next[section];
      requireValid(Array.isArray(items)&&items.length<=100,'Use up to 100 entries per section.');
      const seen=shared?catalogueIds:new Set();
      return items.map(item=>{
        requireValid(item && typeof item.id==='string' && /^[a-z0-9-]{1,48}$/.test(item.id) && !seen.has(item.id),'Invalid or duplicate item.');
        seen.add(item.id);
        const original=builtIns.get(item.id);
        if(shared)requireValid(original?.section===section||uuid.test(item.id),'Invalid catalogue item.');
        const row={id:item.id,title:clean(item.title,56),visible:item.visible===true};
        if(section==='rack'){
          requireValid(categories.has(item.category)&&(!original||original.category===item.category),'Choose the correct hanger category.');
          const sprite=original&&item.image==='';
          if(!sprite)requireValid(typeof item.image==='string'&&item.image.startsWith('media/'),'Upload a garment photo.');
          requireValid(typeof item.hasHanger==='boolean','Choose whether this photo includes a hanger.');
          if(item.cut){
            requireValid(!sprite&&item.hasHanger&&cuts[item.cut]?.kind===item.category,'Select a matching hanger style.');
            row.cut=item.cut;
          }
          if(item.mount){
            requireValid(row.cut&&require('./hanger-mount.js').valid(item.mount),'Check the hanger position.');
            const {x,y,span,aspect,mode}=item.mount;
            row.mount={x,y,span,aspect,mode};
          }
          return {...row,category:item.category,notes:note(item.notes),image:sprite?'':media(item.image,false),hasHanger:!!sprite||item.hasHanger};
        }
        row.image=media(item.image,false);
        if(section!=='reels'&&item.fitKind&&row.image.startsWith('media/')){
          requireValid(categories.has(item.fitKind),'Unknown try-on category.');
          row.fitKind=item.fitKind;
        }
        if(section==='silks')return row;
        if(section==='drapes'){
          requireValid(typeof item.colour==='string'&&/^#[0-9a-f]{6}$/i.test(item.colour),'Choose a swatch colour.');
          return {...row,label:clean(item.label,20),colour:item.colour,description:note(item.description),drape:note(item.drape),pairing:note(item.pairing)};
        }
        row.label=clean(item.label,32);
        if(section==='reels'){
          requireValid(!item.product || products.some(p=>p.id===item.product),'Choose an existing product.');
          requireValid(Number.isFinite(item.duration)&&item.duration>0&&item.duration<=120,'Videos must be up to two minutes.');
          return {...row,product:item.product||'',duration:item.duration,video:media(item.video,true)};
        }
        requireValid(Number.isSafeInteger(item.price)&&item.price>=1&&item.price<=99999999,'Enter a whole rupee price.');
        return {...row,price:item.price,sample:item.sample===true};
      });
    }
    const products=list('products');
    return {version:data.version+1,phone,silks:list('silks'),drapes:list('drapes'),rack:list('rack'),products,reels:list('reels')};
  }
  async function upload(req) {
    const type=req.headers['content-type'];
    const video=['video/mp4','video/webm'].includes(type);
    requireValid(video||['image/jpeg','image/png','image/webp'].includes(type),'Choose a JPG, PNG, WebP, MP4 or WebM file.',415);
    let bytes=await body(req,(video?80:10)*1024*1024);
    let ext='webp';
    if(video) {
      ext=type==='video/mp4'?'mp4':'webm';
      requireValid(bytes.length>64 && (ext==='mp4'?bytes.toString('ascii',4,8)==='ftyp':bytes.readUInt32BE(0)===0x1a45dfa3),'Invalid video file.');
    } else {
      const image=require('sharp')(bytes,{limitInputPixels:36000000});
      const meta=await image.metadata().catch(()=>null);
      requireValid(['png','jpeg','webp'].includes(meta?.format),'Invalid image file.');
      bytes=await image.rotate().resize(1500,2000,{fit:'inside',withoutEnlargement:true}).webp({quality:90}).toBuffer();
    }
    const src='media/'+randomUUID()+'.'+ext;
    await fs.promises.writeFile(localFile(src),bytes,{flag:'wx'});
    return {src};
  }
  async function handle(req,res,name,serveFile){
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    const send=(value,status=200)=>res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify(value));
    try{
      const token=/(?:^|; *)rj_admin=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1];
      const signed=sessions.get(token)>now();
      const setup=!fs.existsSync(auth);
      if(req.method==='GET'&&name==='api/showcase')return send(publicData(data));
      if(req.method==='GET'&&name==='api/admin/session')return send({setup,signed,...(signed?{data}:{})});
      if(name.startsWith('media/')){
        const match=filePattern.exec(name);
        requireValid(match&&['GET','HEAD'].includes(req.method),'Not found',404);
        requireValid(signed || sections.some(key=>data[key].some(x=>x.visible&&(x.image===name||x.video===name))),'Not found',404);
        return serveFile(localFile(name),kinds[match[1]]);
      }
      requireValid(req.method==='POST' && req.headers.origin==='http://'+req.headers.host && req.headers['x-showroom']==='admin','Request denied.',403);
      const login=name==='api/admin/login'||name==='api/admin/setup';
      requireValid(login||signed,'Sign in again to continue.',401);
      if(name==='api/admin/cutout'){
        const bytes=await body(req,10*1024*1024);
        const {data,width,height}=await require('./garment-cutout.cjs').isolate(bytes,req.headers['x-garment']);
        const png=await require('sharp')(data,{raw:{width,height,channels:4}}).png().toBuffer();
        return res.writeHead(200,{'Content-Type':'image/png'}).end(png);
      }
      if(name==='api/admin/upload')return send(await upload(req));
      if(name==='api/admin/logout'){
        sessions.delete(token);
        res.setHeader('Set-Cookie','rj_admin=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');
        return send({});
      }
      let input;
      const raw=await body(req,login?2048:1024*1024);
      try{input=JSON.parse(raw.toString())}catch{requireValid(false,'Invalid form data.')}
      if(login){
        requireValid(setup===(name==='api/admin/setup'),'Reload the admin page.',409);
        while(attempts.length && now()-attempts[0]>60000)attempts.shift();
        requireValid(attempts.length<8,'Wait a minute before trying again.',429);
        attempts.push(now());
        const password=input?.password;
        requireValid(typeof password==='string'&&password.length>=10&&password.length<=128,'Use 10 to 128 characters.');
        const user=setup?{salt:randomBytes(16).toString('hex')}:JSON.parse(fs.readFileSync(auth,'utf8'));
        const hash=await derive(password,user.salt,64);
        if(setup){
          fs.mkdirSync(dir,{recursive:true});
          fs.writeFileSync(auth,JSON.stringify({...user,hash:hash.toString('hex')}),{flag:'wx',mode:0o600});
        }else requireValid(timingSafeEqual(hash,Buffer.from(user.hash,'hex')),'Incorrect password.',401);
        attempts.length=0;
        const id=randomBytes(32).toString('hex');
        for(const [k,t] of sessions)if(t<=now())sessions.delete(k);
        sessions.set(id,now()+8*3600000);
        res.setHeader('Set-Cookie','rj_admin='+id+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800');
        return send({data});
      }
      if(name==='api/admin/save'){
        const next=validate(input);
        fs.writeFileSync(file+'.tmp',JSON.stringify(next,null,2));
        fs.renameSync(file+'.tmp',file);
        data=next;
        return send({data});
      }
      send({error:'Not found'},404);
    }catch(e){if(!res.destroyed) send({error:e.status?e.message:'Unable to save. Check storage and file format.'},e.status||500);}
  }
  // Read the current publication on every request, including after an admin save.
  handle.railItem=id=>{
    const photo=/^photo-(silks|drapes|products)-([a-z0-9-]+)$/.exec(id);
    const row=photo?data[photo[1]].find(item=>item.id===photo[2]&&item.visible):
      data.rack.find(item=>item.id===id&&item.visible);
    if(!row)return;
    if(!photo&&!uuid.test(id)&&builtIns.get(id)?.section!=='rack')return;
    if(!row.image&&!photo)return row;
    if(!/^media\/[a-f0-9-]{36}\.(jpg|webp)$/.test(row.image))return;
    return {...row,category:photo?(row.fitKind||'sarees'):row.category,upload:localFile(row.image)};
  };
  return handle;
}
module.exports={createShowcase};
