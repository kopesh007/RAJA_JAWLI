// Shared by the browser rail and the server-side garment cropper.
(() => {
  'use strict';
  // The transparent sheets have different natural margins. Each row describes
  // the hook, hem and column boundaries in the original 1536 × 1024 photo.
  const categories = [
    {
      id:'sarees', label:'Sarees', model:[0,417],
      sheets:[
        [10,1020,[0,504,1024,1536]],
        [179,824,[7,275,517,767,1014,1265,1536]]
      ],
      styles:[
        ['Crimson wedding silk','Crimson folds with a broad antique-gold floral border.'],
        ['Emerald zari saree','Emerald silk, gold florals and a magenta edge.'],
        ['Aubergine silk','Deep plum with scattered gold motifs.'],
        ['Cobalt silk','Royal blue with small woven gold flowers.'],
        ['Ivory brocade','Soft ivory with a luminous gold border.'],
        ['Magenta temple silk','A magenta drape with a deep green and gold hem.'],
        ['Marigold silk','Sunlit yellow with a contrasting red border.'],
        ['Peacock teal','Teal folds edged in intricate gold zari.'],
        ['Coral checks','A fine gold grid over coral pink.']
      ]
    },
    {
      id:'shirts', label:'Shirts', model:[418,778],
      sheets:[
        [72,933,[0,506,1026,1536]],
        [268,704,[8,265,519,770,1020,1272,1536]]
      ],
      styles:[
        ['Ivory button-down','Warm ivory with a subtle woven texture.'],
        ['Bottle-green shirt','Deep green with a soft collar and chest pocket.'],
        ['Wine check shirt','A small wine-and-ivory check.'],
        ['Sky blue Oxford','A pale blue button-down with a single chest pocket.'],
        ['Navy plaid','A bold white check on navy.'],
        ['Mustard shirt','A warm ochre shirt with a textured finish.'],
        ['Blue pinstripe','Fine blue stripes on a crisp white shirt.'],
        ['Terracotta shirt','Earthy rust with tonal buttons.'],
        ['Midnight black','A classic black shirt with a neat button-down collar.']
      ]
    },
    {
      id:'pants', label:'Pants', model:[778,1128],
      sheets:[
        [10,1008,[0,512,1024,1536]],
        [173,854,[12,274,521,768,1013,1270,1536]]
      ],
      styles:[
        ['Navy tailored pants','Straight navy trousers with a pressed crease.'],
        ['Sand chinos','A light beige pair with a clean, straight leg.'],
        ['Charcoal trousers','Dark trousers with a subtle woven pattern.'],
        ['Washed blue jeans','Mid-blue denim with a faded finish.'],
        ['Olive chinos','A straight cut in soft olive green.'],
        ['Black dress pants','Classic black with a sharp front crease.'],
        ['Ivory trousers','A light, relaxed pair in warm ivory.'],
        ['Indigo jeans','Deep indigo with contrasting stitching.'],
        ['Chestnut chinos','A warm brown pair with slanted pockets.']
      ]
    },
    {
      id:'kidswear', label:'Kidswear', model:[1128,1536],
      sheets:[
        [61,940,[0,501,1044,1536]],
        [265,737,[0,270,515,777,1031,1275,1536]]
      ],
      styles:[
        ['Mustard floral dress','A flared skirt with little white flowers.'],
        ['Magenta pavadai set','A festive blouse and skirt finished with gold.'],
        ['Teal kurta set','A teal kurta paired with off-white bottoms.'],
        ['Ruby party dress','Embroidered flowers and a gold bow.'],
        ['Ivory festive dress','Gold motifs and a wide brocade hem.'],
        ['Rose tulle dress','Soft pink tiers with a floral bodice.'],
        ['Emerald silk dress','Puffed sleeves and a gold waistband.'],
        ['Lilac floral dress','A violet floral print with a rosette at the waist.'],
        ['Navy bow dress','Gold flowers on navy with a satin bow.']
      ]
    }
  ];

  if(typeof module!=='undefined' && module.exports) module.exports=categories;
  else window.rackCatalog=categories;
})();
