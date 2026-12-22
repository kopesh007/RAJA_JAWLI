// Starter content for both the static showroom and the local editor.
(() => {
  const categories=typeof module==='undefined'?window.rackCatalog:require('./rack-catalog.js');
  const silks=[
    ['wedding','Wedding Edit'],
    ['kanchi','Kanchipuram Icons'],
    ['banarasi','Banarasi Heirlooms'],
    ['festive','Festive Radiance'],
    ['zari','Zari Signatures'],
    ['bridal','Bridal Élan']
  ].map(([id,title])=>({id,title,image:'assets/collections/'+id+'.webp',visible:true}));
  // The signature looks start with the archive portraits but are edited independently.
  const drapes=[
    {
      id:'wedding', label:'Wedding', colour:'#a13b46', description:'Deep red silk for the wedding day.',
      drape:'A broad gold border and a long, flowing pallu.',
      pairing:'Temple jewellery and a fitted red blouse.'
    },
    {
      id:'kanchi', label:'Kanchi', colour:'#a14b75', description:'Magenta and green with a border that catches the light.',
      drape:'Gold motifs across the folds and a contrasting green pallu.',
      pairing:'Gold jhumkas and a stack of slim bangles.'
    },
    {
      id:'festive', label:'Festive', colour:'#cf8237', description:'A saffron drape for the warmth of a family celebration.',
      drape:'Bold colour with soft, sweeping pleats.',
      pairing:'A gold blouse and delicate earrings.'
    },
    {
      id:'zari', label:'Zari', colour:'#5a8368', description:'Deep green silk with patterned gold zari.',
      drape:'An ornate border across the shoulder and waist.',
      pairing:'A maroon blouse and layered gold necklaces.'
    }
  ].map(look=>({...silks.find(s=>s.id===look.id),...look,id:'drape-'+look.id}));
  const rack=categories.flatMap(category=>category.styles.map(([title,notes],index)=>({
    id:'rack-'+category.id+'-'+index,category:category.id,title,notes,image:'',hasHanger:true,visible:true
  })));
  const products=[
    ['zari','Emerald Vine','Gold zari',8750],
    ['festive','Marigold','Festive silk',5450],
    ['banarasi','Mulberry Bloom','Banarasi silk',11400],
    ['bridal','Rose Gold','Wedding silk',14900],
    ['plum','Deep Plum','Showroom silk',7250],
    ['green','Peacock Green','Showroom silk',7900],
    ['wedding','Pomegranate Silk','Bridal brocade',12800],
    ['kanchi','Lotus Pink','Kanchipuram silk',9850]
  ].map(([id,title,label,price])=>({
    id,title,label,price,sample:true,visible:true,
    image:['plum','green'].includes(id)?'assets/reels/'+id+'.webp':'assets/collections/'+id+'.webp'
  }));
  const reels=[
    ['green','A flash of green','green','Look',7],
    ['walk','Down the aisle','plum','Look',5],
    ['arrival','Inside Raja','','Advertisement',4],
    ['plum','The plum drape','plum','Look',7],
    ['border','A closer look','plum','Detail',5]
  ].map(([id,title,product,label,duration])=>({
    id,title,product,label,duration,visible:true,video:'assets/reels/'+id+'.mp4',image:'assets/reels/'+id+'.webp'
  }));
  const data={version:0,phone:'',silks,drapes,rack,products,reels};
  if(typeof module!=='undefined') module.exports=data;
  else window.showcaseDefaults=data;
})();
