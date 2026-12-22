const path=require('node:path');
const categories=require('./rack-catalog.js');


const catalog=new Map();
const sareeSet='Indian saree set. Pleated saree with a matching short-sleeved blouse and shoulder pallu.';
for(const {id,sheets,styles} of categories) {
  styles.forEach(([name,description],index)=>{
    if(id==='sarees'){
      // Use the same dressed silhouette as the local mirror, never the hanger.
      const centre=[280,758,1240][index%3];
      catalog.set('rack-sarees-'+index,{
        file:'try-on/drape-'+Math.floor(index/3)+'.webp',
        crop:{left:centre-228,top:0,width:456,height:1024},
        subcategory:'dresses',description:sareeSet+' '+name+'. '+description
      });
      return;
    }
    const extra=index>=3;
    const [top,bottom,edges]=sheets[extra?1:0];
    const i=extra?index-3:index;
    const subcategory=id==='shirts'?'tops':id==='pants'?'bottoms':'dresses';
    catalog.set('rack-'+id+'-'+index,{
      file:'rack/'+id+(extra?'-more':'')+'.webp',
      crop:{left:edges[i],top,width:edges[i+1]-edges[i],height:bottom-top},
      subcategory,description:name+'. '+description
    });
  });
}
for(const id of ['wedding','kanchi','banarasi','festive','zari','bridal']) {
  catalog.set(id,{file:'collections/'+id+'.webp',subcategory:'dresses',description:'Indian silk saree with matching blouse'});
}
for(const [id,left] of [['green',530],['plum',1012]]) {
  catalog.set(id,{file:'try-on/drape-0.webp',crop:{left,top:0,width:456,height:1024},
    subcategory:'dresses',description:(id==='green'?'Peacock green':'Deep plum')+' silk saree with a gold border'});
}

function publishedCatalog(railItem){
  return {get(id){
    if(!id.startsWith('rack-')&&catalog.has(id))return catalog.get(id);
    const row=railItem(id);
    if(!row)return;
    if(!row.image)return catalog.get(id);
    const details={
      sarees:['dresses',sareeSet],shirts:['tops',row.cut==='short'?'Short-sleeved shirt':'Shirt'],
      pants:['bottoms','Trousers'],kidswear:['dresses',row.cut==='kurta'?'Kidswear kurta and trousers':'Kidswear dress']
    }[row.category];
    if(row.upload&&details){
      return {upload:row.upload,hasHanger:row.hasHanger,kind:row.category,cut:row.cut,mount:row.mount,
        subcategory:details[0],description:details[1]};
    }
  }};
}

async function garmentData(product) {
  const image=product.upload?await uploadImage(product,'reference'):
    require('sharp')(path.join(__dirname,'assets',product.file));
  if(product.crop) image.extract(product.crop);
  const jpeg=await image.flatten({background:'#fff'}).resize({
    width:1200,height:1200,fit:'inside',withoutEnlargement:true
  }).jpeg({quality:94}).toBuffer();
  return {
    garment_image:'data:image/jpeg;base64,'+jpeg.toString('base64'),
    category:'clothing',subcategory:product.subcategory,description:product.description
  };
}

async function uploadImage(product,mode){
  if(product.kind!=='sarees')return require('./rail-outfit.cjs').outfit(product,mode);
  const image=await require('./saree-outfit.cjs').outfit(product);
  return mode==='texture'?image.extend({left:52,right:1028,top:0,bottom:0,background:'#00000000'}):image;
}
module.exports={catalog,garmentData,publishedCatalog,uploadImage};
