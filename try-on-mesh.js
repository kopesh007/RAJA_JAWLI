(() => {
  'use strict';

  // Coordinates are in pixels of the original, unmirrored camera image.
  // MediaPipe supplies z relative to the hips, with smaller z facing the lens.
  const clamp = (x,low,high) => Math.min(high,Math.max(low,x));
  const mix = (a,b,t) => a + (b-a)*t;
  const between = (a,b,t=.5) => ({
    x:mix(a.x,b.x,t), y:mix(a.y,b.y,t), z:mix(a.z,b.z,t)
  });
  const offset = (p,x,y) => ({x:p.x+x,y:p.y+y,z:p.z});
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const angle = (a,b) => Math.atan2(b.y-a.y,b.x-a.x);
  const lateral = (p,span,r) => offset(p,span*Math.cos(r),span*Math.sin(r));
  const vertical = (p,span,r) => offset(p,-span*Math.sin(r),span*Math.cos(r));

  // Archive portraits use the drape closest to the silk in the photograph.
  const archive = {wedding:0,kanchi:5,banarasi:2,festive:9,zari:10,bridal:11,plum:2,green:1};
  function pattern(piece) {
    const kind = piece.category?.id || piece.fitKind || 'sarees';
    const index = piece.index ?? archive[piece.id];
    if(piece.image&&(piece.category||piece.id.startsWith('photo-'))){
      const file='api/try-on/texture/'+encodeURIComponent(piece.id);
      if(kind==='sarees')return {kind,file,cx:280};
      const fit=window.garmentFit;
      const cut=fit.cuts[piece.cut||fit.defaults[kind]];
      return {kind,file,index:piece.cut==='kurta'?2:0,short:piece.cut==='short',
        cx:cut.cx,left:cut.x,right:cut.x+cut.width};
    }
    if (kind === 'sarees') {
      return {kind,index,file:'assets/try-on/drape-'+Math.floor(index/3)+'.webp',cx:[280,758,1240][index%3]};
    }
    const extra = index>=3;
    const bounds = piece.category.sheets[extra ? 1 : 0][2];
    const i = extra ? index-3 : index;
    const centers = {
      shirts: [250,770,1286,138,393,645,896,1148,1401],
      pants: [282,773,1260,149,398,649,895,1143,1393],
      kidswear: [256,768,1282,142,393,650,900,1154,1402]
    };
    return {kind,index,extra,cx:centers[kind][index],left:bounds[i],right:bounds[i+1],
      file:'assets/rack/'+kind+(extra?'-more':'')+'.webp'};
  }

  // Sample the segmented silhouette in several horizontal slices. Bound
  // shoulder and hip estimates so raised arms cannot inflate the whole body.
  function crossSection(mask,centre,w,h,limit) {
    if (!mask) return null;
    const x = Math.round(centre.x*mask.width/w);
    const y = Math.round(centre.y*mask.height/h);
    if (x<0 || x>=mask.width || y<0 || y>=mask.height) return null;
    const inside = i => mask.pixels[y*mask.width+i]>114;
    const radius = Math.ceil(limit*mask.width/w);
    let l=x,r=x;
    while (l>0 && x-l<radius && inside(l)) l--;
    while (r<mask.width && r-x<radius && inside(r)) r++;
    if (!inside(x)) return null;
    return {left:(x-l)*w/mask.width,right:(r-x)*w/mask.width};
  }

  class Tailor {
    constructor(style) {
      this.style=style;
      this.vertices=new Float32Array(24000);
    }
    measure(points,mask,width,height,time) {
      const visible = i => points && points[i].visibility>.52 && points[i].x>0 && points[i].x<1
        && points[i].y>0 && points[i].y<1;
      const pants = this.style.kind==='pants';
      const front = visible(11) && visible(12) && points[11].x>points[12].x;
      if (!front || (pants && !(visible(23) && visible(24) && visible(25) && visible(26)))) {
        this.pose=null;
        return false;
      }
      const dt = clamp(time-(this.time||0),10,200);
      this.time=time;
      const last = this.pose;
      const p = points.map((v,i) => {
        const q={x:v.x*width,y:v.y*height,z:v.z*width};
        if (!last || dt>160) return q;
        const movement=distance(q,last[i])/width;
        const amount=1-Math.exp(-dt/(movement>.015 ? 10 : 36));
        return between(last[i],q,amount);
      });
      const shoulders=between(p[12],p[11]);
      const hips=between(p[24],p[23]);
      const torso=distance(shoulders,hips);
      const span=distance(p[11],p[12]);
      if (span<width*.05 || hips.y<=shoulders.y || span<torso*.34 || span>torso*1.45) {
        this.pose=null;
        return false;
      }
      const W=clamp(span,.53*torso,.89*torso);
      const breadth=centre=>{
        const section=crossSection(mask,centre,width,height,.74*W);
        return section ? 2*Math.min(section.left,section.right) : 0;
      };
      const waist=breadth(between(shoulders,hips,.63));
      const hip=breadth(hips);
      const smooth=(prior,value)=>last?mix(prior,value,1-Math.exp(-dt/95)):value;
      this.chest=smooth(this.chest,clamp(waist||W,.96*W,1.2*W));
      this.hip=smooth(this.hip,clamp(hip||W*1.12,1.04*W,1.33*W));
      this.shoulders=shoulders;
      this.hips=hips;
      this.slice=point=>crossSection(mask,point,width,height,1.25*W);
      this.span=W;
      this.torso=torso;
      this.shoulderAngle=angle(p[12],p[11]);
      this.hipAngle=clamp(angle(p[24],p[23]),-.46,.46);
      this.turn=clamp((p[11].z-p[12].z)/W,-.65,.65);
      this.pose=p;
      this.confidence=points.map(v=>v.visibility);
      // A low-pass hem anchor gives the pleats a little inertia on side steps.
      this.hemX=smooth(this.hemX,hips.x);
      return true;
    }

    // Sweep cross-sections around the tracked skeleton. Each section has a
    // garment-space seam (u0, u1, v), a 3D centre and its own width and tilt.
    // Curve the surface toward the lens and vary the light around each fold.
    panel(rows, round=.16) {
      const steps=12;
      for(let i=0;i<rows.length;i++) {
        const [v,u0,u1,c,half,r=0] = rows[i];
        const line=[];
        for(let j=0;j<=steps;j++) {
          const s=j/steps*2-1;
          const arc=Math.sqrt(1-s*s);
          const turn=this.turn*round;
          const x=half*(s+turn*(1-s*s));
          const z=c.z-arc*half*round;
          const perspective=clamp(1-(z-c.z)/this.span*.13,.92,1.08);
          const pt=lateral(c,x*perspective,r);
          const u=mix(u0,u1,j/steps);
          const light=.84+.16*arc-.08*s-.09*this.turn*s;
          line.push([pt.x,pt.y,this.style.cx+u,v,light]);
        }
        if (i) {
          for(let j=0;j<steps;j++) {
            for(const vert of [this.prev[j],this.prev[j+1],line[j],line[j],this.prev[j+1],line[j+1]]) {
              this.vertices.set(vert,this.count);
              this.count+=5;
            }
          }
        }
        this.prev=line;
      }
    }

    // Sleeve strips articulate at the elbow. Their inner and outer atlas
    // edges reverse sides for the right arm.
    sleeve(side, start, mid, end, seam, cuff, length, width) {
      const p=this.pose, k=side===1 ? 0:1;
      const joint=p[11+k], W=this.span;
      const elbow=this.confidence[13+k]>.42 ? p[13+k] : offset(joint,side*.11*W,.81*W);
      const wrist=this.confidence[15+k]>.42 ? p[15+k] : offset(elbow,0,.75*W);
      const upper=angle(joint,elbow)-Math.PI/2;
      const lower=angle(elbow,wrist)-Math.PI/2;
      const bend=upper+Math.atan2(Math.sin(lower-upper),Math.cos(lower-upper))*.5;
      const row=(v,uv,point,half,r) => [v,...(side===1 ? uv : [-uv[1],-uv[0]]),point,half*W*width,r];
      const first=lateral(joint,side*.045*W,this.shoulderAngle);
      const long=this.style.kind==='shirts';
      const cap=between(first,elbow,.235);
      // Use the outer contour of each upper arm, independently of the
      // torso. Asymmetric poses can have very different projected widths.
      const edge=this.slice(cap);
      const reach=edge && (side===1 ? edge.right : edge.left);
      const radius=clamp((reach||.18*W)/W+.025,.19,.245);
      const crown=long ? [seam[0],seam[1]*.85] : seam;
      const rows=[row(start,crown,vertical(first,-.135*W,upper),.118,upper),
        row(mix(start,mid,.21),seam,between(first,elbow,.025),radius,upper),
        row(mix(start,mid,.4),seam,lateral(cap,side*.026*W,upper),radius,upper)];
      if (end) {
        // Round a bent sleeve across the joint instead of pinching the plaid
        // into a single sharp corner.
        const before=between(first,elbow,.76),after=between(elbow,wrist,.22*length);
        if(long) rows.push(row(mix(start,mid,.78),seam,before,.204,upper));
        rows.push(row(mid,seam,long?between(elbow,between(before,after),.42):elbow,long ? .19 : .15,bend));
        if(long) rows.push(row(mix(mid,end,.22),seam,after,.176,lower));
        rows.push(
          row(mix(mid,end,.78),cuff,between(elbow,wrist,.78*length),.14,lower),
          row(end,cuff,between(elbow,wrist,length),.116,lower));
      } else rows.push(row(mid,cuff,between(first,elbow,length),.158,upper));
      this.panel(rows,.27);
    }

    shirt(width,length) {
      const {extra}=this.style, S=this.shoulders, H=this.hips, W=this.span;
      const a=this.shoulderAngle,b=this.hipAngle;
      const top=extra ? 333 : 194;
      const shoulder=extra ? 389 : 300;
      const bottom=extra ? 701 : 931;
      const half=extra ? 85 : 169;
      const edge=extra ? 100 : 200;
      this.panel([
        [top,-edge,edge,vertical(S,-.36*W,a),.625*W*width,a],
        [shoulder,-edge,edge,vertical(S,-.105*W,a),.606*W*width,a],
        [mix(shoulder,bottom,.21),-half,half,between(S,H,.21),this.chest*.532*width,a*.68],
        [mix(shoulder,bottom,.68),-half,half,between(S,H,.77*length),this.chest*.52*width,b*.6],
        [bottom,-half,half,between(S,H,1.23*length),this.hip*.53*width,b]
      ]);
      for(const side of [-1,1]) {
        if(this.style.short) this.sleeve(side,288,504,0,[158,248],[169,230],.82*length,width);
        else if(extra) this.sleeve(side,382,523,687,[80,124],[83,124],length,width);
        else this.sleeve(side,288,572,882,[158,248],[169,243],length,width);
      }
    }

    pants(width,length) {
      const {extra}=this.style, H=this.hips, p=this.pose, a=this.hipAngle;
      const W=this.hip*width;
      const top=extra?301:175, split=extra?462:378, bottom=extra?850:1006;
      const half=extra?115:187;
      const waist=between(this.shoulders,H,.745);
      const crotch=between(H,between(p[25],p[26]),.22);
      this.panel([
        [top,-half,half,waist,.52*W,a],
        [mix(top,split,.64),-half,half,H,.54*W,a],
        [split,-half,half,crotch,.53*W,a]
      ]);
      for (const side of [-1,1]) {
        const k=side===1?0:1, knee=p[25+k];
        const foot=this.confidence[27+k]>.46?p[27+k]:between(p[23+k],knee,1.92);
        const ankle=between(H,foot,length);
        const direction=angle(knee,ankle)-Math.PI/2;
        const left=side===1?0:-half,right=side===1?half:0;
        this.panel([
          [split,left,right,lateral(crotch,side*.264*W,a),.267*W,a],
          [mix(split,bottom,.23),left,right,between(p[23+k],knee,.56),.257*W,a*.45],
          [mix(split,bottom,.47),left,right,knee,.236*W,direction*.55],
          [bottom,left,right,ankle,.216*W,direction]
        ],.26);
      }
    }

    drape(width,length) {
      const S=this.shoulders, H=this.hips, W=this.span, a=this.shoulderAngle,b=this.hipAngle;
      const {kind,index,extra}=this.style;
      const saree=kind==='sarees', kurta=kind==='kidswear' && index===2;
      const p=this.pose, knees=between(p[25],p[26]);
      const ankles=between(p[27],p[28]);
      const lowerVisible=this.confidence[27]>.4 && this.confidence[28]>.4;
      const kneeVisible=this.confidence[25]>.4 && this.confidence[26]>.4;
      const knee=kneeVisible?knees:offset(H,0,.86*this.torso);
      const foot=lowerVisible?ankles:offset(H,0,Math.max(1.7*this.torso,2.47*W));
      const hem=between(S,foot,length);
      hem.x=mix(hem.x,H.x,.32)+clamp(this.hemX-H.x,-W*.19,W*.19);
      const spread=lowerVisible?Math.max(0,distance(p[27],p[28])-.62*W):0;
      if(saree) {
        // A drape follows the outside of both legs. Let each fabric ring
        // expand around existing clothing, without widening to a stray arm.
        const pleats=(v,edge,centre,half,r,minimum)=>{
          const scan=this.slice(centre);
          if(scan) {
            const shift=clamp((scan.right-scan.left)*.5,-.15*W,.15*W);
            centre=offset(centre,shift,0);
            const measured=Math.max(scan.left+shift,scan.right-shift);
            half=clamp(measured*1.1,half,half*1.29);
          }
          return [v,-edge,edge,centre,Math.max(half,minimum)*width,r];
        };
        const kneeRing=pleats(658,114,between(H,knee,.92),.607*this.hip+spread*.26,b*.32,0);
        const shinRing=pleats(870,147,between(knee,hem,.63),.69*this.hip+spread*.37,b*.13,kneeRing[4]/width);
        const lower=this.slice(between(knee,hem,.9));
        const reach=lower ? mix(.22,.535,clamp((lower.left+lower.right)/W-.62,0,1)) : .22;
        const floor=offset(hem,0,reach*W);
        floor.x=mix(floor.x,shinRing[3].x,.55);
        this.panel([
          [24,-120,120,vertical(S,-W*.22,a),.535*W*width,a],
          [93,-102,102,between(S,H,.15),.52*this.chest*width,a*.8],
          [173,-97,97,between(S,H,.43),.505*this.chest*width,a*.55],
          [226,-85,85,between(S,H,.66),.48*this.chest*width,b*.55],
          [365,-134,134,H,.6*this.hip*width,b],
          kneeRing,shinRing,
          [1014,-184,184,floor,Math.max(.855*this.hip*width+spread*.5,shinRing[4]*1.22),0]
        ]);
        for(const side of [-1,1]) this.sleeve(side,40,174,0,[88,156],[95,158],.49,width);
        return;
      }

      const long=kurta || index===1;
      const skirt=long ? hem : between(S,knee,length*1.07);
      const bottom=extra?736:index===0?898:940;
      const edge=extra?119:242;
      const shoulder=extra?344:kurta?200:216;
      const waist=extra?480:kurta?553:index===1?488:432;
      const torsoWidth=extra?60:kurta?149:122;
      const flare=kurta ? .74 : long ? 1.07 : .99;
      const skirtEdge=kurta ? 152 : edge;
      const mid=between(S,H,.70);
      const rows=[
        [shoulder,-torsoWidth,torsoWidth,vertical(S,-W*.14,a),W*.52*width,a],
        [mix(shoulder,waist,.45),-torsoWidth,torsoWidth,between(S,H,.23),this.chest*.51*width,a*.68],
        [waist,-torsoWidth,torsoWidth,mid,this.chest*.49*width,b],
        [mix(waist,bottom,.34),-skirtEdge*.72,skirtEdge*.72,between(mid,skirt,.34),this.hip*.67*width,b*.65],
        [bottom,-skirtEdge,skirtEdge,skirt,this.hip*flare*width+spread*.2,0]
      ];
      this.panel(rows);
      for(const side of [-1,1]) {
        if(kurta) this.sleeve(side,235,395,554,[115,203],[148,241],.96,width);
        else if(!extra) this.sleeve(side,224,375,0,[109,205],[109,200],.43,width);
        else if(index!==8) this.sleeve(side,347,430,0,[50,106],[54,105],.4,width);
      }
    }

    build(width,length) {
      this.count=0;
      const kind=this.style.kind;
      if(kind==='shirts') this.shirt(width,length);
      else if(kind==='pants') this.pants(width,length);
      else this.drape(width,length);
      return this.vertices.subarray(0,this.count);
    }
  }

  // One synchronized render of the camera frame and the fitted fabric.
  // Forearms and hands closer than the torso occlude the cloth, constrained
  // by the person's silhouette so background never cuts holes in a sleeve.
  const vertex = `#version 300 es
    in vec2 point;
    in vec2 texel;
    in float shade;
    uniform vec2 frameSize;
    out vec2 screen, uv;
    out float lighting;
    void main() {
      screen=point/frameSize;
      gl_Position=vec4(screen*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
      uv=texel/vec2(1536.,1024.);
      lighting=shade;
    }`;
  const fragment = `#version 300 es
    precision highp float;
    uniform sampler2D camera, cloth, mask, parts;
    uniform bool background;
    uniform vec4 shoulders, waist, shirt;
    uniform vec3 registration;
    uniform vec2 frameSize, edges;
    uniform vec4 collar;
    uniform vec4 arms[4];
    uniform vec4 radius;
    in vec2 screen, uv;
    in float lighting;
    out vec4 color;
    float capsule(vec2 p,vec4 segment,float r) {
      vec2 d=segment.zw-segment.xy;
      float t=clamp(dot(p-segment.xy,d)/max(dot(d,d),1.),0.,1.);
      return 1.-smoothstep(r*.76,r+1.,length(p-segment.xy-t*d));
    }
    float luma(vec3 rgb) {return dot(rgb,vec3(.25,.6,.15));}
    // Estimate folds from local contrast rather than tinting the new fabric
    // with the colour of the old outfit. Suppress printed patterns and noise.
    float relief(vec2 at,float amount) {
      float lod=max(0.,log2(max(1.,shoulders.z*.012)));
      float crease=luma(textureLod(camera,at,lod).rgb);
      float broad=luma(textureLod(camera,at,lod+2.75).rgb);
      float contrast=clamp((crease-broad)/(.22+broad),-.4,.23);
      return 1.+amount*(.52*contrast+.08*(broad-.46));
    }
    void main() {
      vec2 pos=screen*frameSize;
      vec4 region=texture(parts,screen+registration.xy)*registration.z;
      float garment=smoothstep(.26,.86,region.b);
      vec2 across=vec2(cos(shoulders.w),sin(shoulders.w));
      vec2 down=vec2(-across.y,across.x);
      float height=dot(pos-shoulders.xy,down)/max(waist.z,1.);
      float side=dot(pos-mix(shoulders.xy,waist.xy,clamp(height,0.,1.)),across)/max(1.,shoulders.z);
      if(background){
        color=texture(camera,screen);
        // Replace exposed edges of the original top, e.g. a loose T-shirt
        // beyond a fitted sleeve. Only change pixels identified as clothes.
        if(shirt.y>0. && garment>.01 && height>-.34 && height<1.1 && abs(side)<.94) {
          float edge=smoothstep(-.34,-.16,height)*(1.-smoothstep(.86,1.02,height));
          edge*=1.-smoothstep(.76,.94,abs(side));
          float u=sign(side)*(.8-abs(.8-abs(side)*1.55));
          vec2 st=vec2(shirt.x+shirt.y*u,mix(shirt.z,shirt.w,clamp(height*.72+.16,0.,1.)));
          vec3 under=textureLod(cloth,st/vec2(1536.,1024.),1.).rgb;
          color.rgb=mix(color.rgb,under*.86*relief(screen,1.),garment*edge);
        }
        return;
      }
      vec2 pixel=uv*vec2(1536.,1024.);
      if(pixel.x<edges.x || pixel.x>edges.y) discard;
      // Remove the hanger through the open collar.
      if(collar.w>0. && pixel.y<collar.z) {
        float depth=(collar.z-pixel.y)/(collar.z-collar.y);
        float opening=shirt.y>0. ? pow(depth,.67) : depth;
        if(abs(pixel.x-collar.x)<collar.w*opening) discard;
      }
      vec4 silk=texture(cloth,uv);
      if(silk.a<.02) discard;
      float front=0., hand=0.;
      for(int i=0;i<4;i++) if(radius[i]>0.) {
        float area=capsule(pos,arms[i],radius[i]);
        front=max(front,area);
        hand=max(hand,capsule(pos,arms[i],radius[i]*1.65));
      }
      float person=smoothstep(.2,.65,texture(mask,screen).r);
      float skin=smoothstep(.22,.77,region.g);
      float hair=smoothstep(.17,.79,region.r);
      float neck=(1.-smoothstep(-.08,.085,height))*(1.-smoothstep(.12,.27,abs(side)));
      float covered=max(hair,max(neck,hand)*skin);
      covered=max(covered,hand*smoothstep(.24,.78,region.a));
      // Use joints as the fallback while the detail model warms up.
      covered=max(covered,front*person*(1.-garment));
      float folds=shirt.y>0. ? 1.-.78*smoothstep(.38,.76,height) : 1.;
      float light=lighting*relief(screen,garment*folds);
      float contact=1.-.14*max(hand,hair)*(1.-covered);
      color=vec4(silk.rgb*light*contact,silk.a*(1.-covered));
    }`;

  class Mirror {
    constructor(canvas,style,image) {
      const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,depth:false});
      if (!gl) throw Error('WebGL 2 is required for live fitting.');
      this.gl=gl;
      const program=gl.createProgram();
      for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
        const shader=gl.createShader(type);
        gl.shaderSource(shader,source);
        gl.compileShader(shader);
        if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program,shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      this.program=program;
      gl.useProgram(program);
      this.loc=name=>gl.getUniformLocation(program,name);
      this.buffer=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
      for(const [name,size,offset] of [['point',2,0],['texel',2,8],['shade',1,16]]) {
        const attr=gl.getAttribLocation(program,name);
        gl.enableVertexAttribArray(attr);
        gl.vertexAttribPointer(attr,size,gl.FLOAT,false,20,offset);
      }
      this.textures=['camera','cloth','mask','parts'].map((name,i)=>{
        const texture=gl.createTexture();
        gl.activeTexture(gl.TEXTURE0+i);
        gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        gl.uniform1i(this.loc(name),i);
        return texture;
      });
      gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
      gl.activeTexture(gl.TEXTURE2);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,1,1,0,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array([255]));
      this.setGarment(style,image);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    }

    setGarment(style,image) {
      const gl=this.gl;
      if(this.tailor) this.tailor.style=style;
      else this.tailor=new Tailor(style);
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      const {cx,kind,extra,index}=style;
      const neck=kind==='shirts' ? (extra?[333,387,32]:[194,298,61])
        :kind==='kidswear' ? (extra?[340,383,45]:index===2?[190,258,63]:[212,293,88]) : [0,0,0];
      gl.uniform4f(this.loc('collar'),cx,...neck);
      gl.uniform2f(this.loc('edges'),style.left??0,style.right??1536);
      this.shirt=kind==='shirts' ? [cx,extra?85:169,extra?389:300,extra?701:931] : [0,0,0,0];
    }

    // Compensate for the delay of the independent semantic pass. Fade it
    // out across rapid turns and scene changes instead of leaving a ghost.
    register(parts,time,width,height) {
      const t=this.tailor,gl=this.gl;
      gl.uniform4f(this.loc('shoulders'),t.shoulders.x,t.shoulders.y,t.span,t.shoulderAngle);
      gl.uniform4f(this.loc('waist'),t.hips.x,t.hips.y,t.torso,0);
      if(!parts?.pose || time-parts.time>650) {
        gl.uniform3f(this.loc('registration'),0,0,0);
        return;
      }
      const anchor=between(parts.pose[11],parts.pose[12]);
      const dx=anchor.x-t.shoulders.x/width,dy=anchor.y-t.shoulders.y/height;
      const drift=Math.hypot(dx*width,dy*height)/t.span;
      const weight=clamp(1.6-drift*3,0,1)*clamp((650-time+parts.time)/200,0,1);
      gl.uniform3f(this.loc('registration'),dx,dy,weight);
      if(this.partsTime!==parts.time) {
        gl.activeTexture(gl.TEXTURE3);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,parts.width,parts.height,0,gl.RGBA,
          gl.UNSIGNED_BYTE,new Uint8Array(parts.pixels.buffer));
        this.partsTime=parts.time;
      }
    }

    occlusion() {
      const t=this.tailor, radius=[], arms=[];
      for (const i of [0,1]) {
        const elbow=t.pose[13+i], wrist=t.pose[15+i], finger=t.pose[19+i];
        const near=t.confidence[15+i]>.43 && wrist.z<t.hips.z+.08*t.span;
        const exposed=t.style.kind!=='shirts' && !(t.style.kind==='kidswear' && t.style.index===2);
        // A foreshortened or hidden hand must not punch a large hole in
        // the fabric. Taper its contribution as finger confidence drops.
        const hand=between(wrist,finger,clamp(t.confidence[19+i],.28,1));
        const scale=clamp(distance(wrist,hand)/t.span,.08,.24);
        arms.push(elbow.x,elbow.y,wrist.x,wrist.y,wrist.x,wrist.y,hand.x,hand.y);
        radius.push(near && exposed ? t.span*.112 : 0,near ? t.span*(.038+scale*.29) : 0);
      }
      this.gl.uniform4fv(this.loc('arms[0]'),arms);
      this.gl.uniform4fv(this.loc('radius'),radius);
    }

    render(frame,result,time,adjust) {
      const gl=this.gl;
      if(gl.isContextLost()) throw Error('Graphics unavailable');
      const w=frame.width,h=frame.height;
      if (!this.frameQuad || gl.canvas.width!==w || gl.canvas.height!==h) {
        gl.canvas.width=w;gl.canvas.height=h;
        this.tailor.pose=null;
        gl.viewport(0,0,w,h);
        gl.uniform2f(this.loc('frameSize'),w,h);
        this.frameQuad=new Float32Array([0,0,0,0,1,w,0,0,0,1,0,h,0,0,1,w,h,0,0,1]);
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,frame);
      const {points,mask,parts}=result;
      const visible=this.tailor.measure(points,mask,w,h,time);
      if(visible) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        this.register(parts,time,w,h);
      } else {
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      }
      gl.uniform4fv(this.loc('shirt'),visible?this.shirt:[0,0,0,0]);
      gl.uniform1i(this.loc('background'),1);
      gl.bufferData(gl.ARRAY_BUFFER,this.frameQuad,gl.STREAM_DRAW);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      if(!visible) return false;
      if(mask) {
        gl.activeTexture(gl.TEXTURE2);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,mask.width,mask.height,0,gl.RED,gl.UNSIGNED_BYTE,
          new Uint8Array(mask.pixels.buffer));
      }
      this.occlusion();
      const data=this.tailor.build(adjust.width,adjust.length);
      gl.uniform1i(this.loc('background'),0);
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.STREAM_DRAW);
      gl.drawArrays(gl.TRIANGLES,0,data.length/5);
      return true;
    }

    dispose() {
      const gl=this.gl;
      for(const texture of this.textures) gl.deleteTexture(texture);
      gl.deleteBuffer(this.buffer);
      gl.useProgram(null);
      gl.deleteProgram(this.program);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  }

  window.fittingMesh={pattern,Mirror};
})();
