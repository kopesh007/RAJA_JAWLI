// Shared by the storefront, wishlist and studio. Sheet coordinates belong to the
// asset ID, never to the current sort order or position in a filtered list.
(() => {
  'use strict';
  const ns='http://www.w3.org/2000/svg';
  const svg=(tag,attrs)=>{
    const node=document.createElementNS(ns,tag);
    for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
    return node;
  };
  function draw(row,element) {
    const category=typeof row.category==='string'
      ? window.rackCatalog.find(c=>c.id===row.category) : row.category;
    const picture=svg('svg',{'aria-hidden':'true',focusable:'false'});
    const photo=svg('image',{});
    let width,height;
    if(row.mount){
      const mount=window.hangerMount.layout(row.mount);
      width=mount.width;height=mount.height;
      // These layers contain only fixed SVG paths and validated numeric transforms.
      const layer=xml=>{
        if(xml)picture.append(new DOMParser().parseFromString(xml,'image/svg+xml').documentElement);
      };
      layer(mount.back);
      for(const [key,value] of Object.entries({href:row.image,x:mount.x,y:mount.y,width:1000,height:row.mount.aspect})){
        photo.setAttribute(key,value);
      }
      picture.append(photo);
      layer(mount.front);
    }else if(!row.image){
      const index=Number(row.id.split('-').pop());
      const extra=index>=3,i=extra?index-3:index;
      const [top,bottom,bounds]=category.sheets[extra?1:0];
      width=bounds[i+1]-bounds[i];
      height=bottom-top+3;
      // Keep adjacent garments outside the viewport even in a square thumbnail.
      const clip=svg('svg',{width,height,overflow:'hidden'});
      photo.setAttribute('href','assets/rack/'+category.id+(extra?'-more':'')+'.webp');
      photo.setAttribute('width',1536);
      photo.setAttribute('height',1024);
      photo.setAttribute('x',-bounds[i]);
      photo.setAttribute('y',3-top);
      clip.append(photo);
      picture.append(clip);
    }else if(category.id!=='sarees' && (row.cut||(!row.hasHanger&&row.visible&&row.image.startsWith('media/')))){
      const fit=window.garmentFit;
      const cut=fit.cuts[row.cut||fit.defaults[category.id]];
      width=cut.width;height=cut.height;
      const href=row.cut?row.image:'api/try-on/hanger/'+encodeURIComponent(row.id);
      photo.setAttribute('href',href);
      photo.setAttribute('width',width);
      photo.setAttribute('height',height);
      picture.append(photo);
    }else{
      height=1000;
      width=({sarees:500,shirts:680,pants:510,kidswear:610})[category.id];
      const top=row.hasHanger?0:128;
      if(top){
        picture.append(svg('image',{href:'assets/rack/hanger.svg',x:(width-460)/2,y:0,width:460,height:208}));
      }
      for(const [name,value] of Object.entries({href:row.image,y:top,width,height:height-top,preserveAspectRatio:'xMidYMin meet'})){
        photo.setAttribute(name,value);
      }
      picture.append(photo);
    }
    photo.addEventListener('error',()=>{
      if(element.contains(picture))element.classList.add('missing');
    });
    picture.setAttribute('viewBox','0 0 '+width+' '+height);
    element.classList.add('garment-image');
    element.classList.remove('missing');
    element.style.aspectRatio=width+' / '+height;
    element.replaceChildren(picture);
    return element;
  }
  window.rackArt={draw};
})();
