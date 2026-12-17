// A short rolling cache keeps seeking off the scroll path. Each ten-frame
// segment starts at a keyframe and can be decoded in either browsing order.
(() => {
  'use strict';
  const data = window.rajaTimeline;
  if (!data || !window.VideoDecoder || !window.EncodedVideoChunk || !window.createImageBitmap) return;

  function from64(text) {
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text);
    const raw = atob(text);
    const bytes = new Uint8Array(raw.length);
    for (let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
    return bytes;
  }
  function buildSurface(canvas) {
    const gl = canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false});
    if (!gl) {
      const context=canvas.getContext('2d',{alpha:false});
      if (!context) throw Error('Canvas unavailable');
      return (a,b,t) => {
        context.drawImage(a,0,0);
        if (t>0) {
          context.globalAlpha=t;
          context.drawImage(b,0,0);
          context.globalAlpha=1;
        }
      };
    }
    const program=gl.createProgram();
    function shader(type,src) {
      const item=gl.createShader(type);
      gl.shaderSource(item,src);
      gl.compileShader(item);
      if (!gl.getShaderParameter(item,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(item));
      gl.attachShader(program,item);
      gl.deleteShader(item);
    }
    shader(gl.VERTEX_SHADER,`#version 300 es
      out vec2 uv;
      void main() {
        vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
        gl_Position=vec4(p*2.-1.,0.,1.);
        uv=vec2(p.x,1.-p.y);
      }`);
    shader(gl.FRAGMENT_SHADER,`#version 300 es
      precision highp float;
      in vec2 uv;
      out vec4 colour;
      uniform sampler2D beforeImage, afterImage, motionMap;
      uniform float amount;
      uniform vec2 units;
      vec2 flow(vec2 p) {
        return (texture(motionMap,p).rg*255.-128.)*units;
      }
      void main() {
        // Vectors are measured halfway between the two original images.
        vec2 v=flow(uv);
        v=flow(uv+(.5-amount)*v);
        vec3 a=texture(beforeImage,uv-amount*v).rgb;
        vec3 b=texture(afterImage,uv+(1.-amount)*v).rgb;
        colour=vec4(mix(a,b,smoothstep(.1,.9,amount)),1.);
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const uniform=name=>gl.getUniformLocation(program,name);
    const amount=uniform('amount'), units=uniform('units');
    const textures=['beforeImage','afterImage','motionMap'].map((name,i)=>{
      const texture=gl.createTexture();
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D,texture);
      for (const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
      for (const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
      gl.uniform1i(uniform(name),i);
      return texture;
    });
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    const [gw,gh]=data.grid, [fw,fh]=data.flowSize;
    const slots=[null,null];
    let prevMap;
    return (a,b,t,map,scale) => {
      // Reuse the last uploaded image on forward and reverse scroll.
      if (slots[1]===a || slots[0]===b) {
        slots.reverse();
        [textures[0],textures[1]]=[textures[1],textures[0]];
      }
      for (let i=0;i<2;i++) {
        const img=i===0 ? a : b;
        gl.activeTexture(gl.TEXTURE0+i);
        gl.bindTexture(gl.TEXTURE_2D,textures[i]);
        if (slots[i]!==img) {
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
          slots[i]=img;
        }
      }
      if (map!==prevMap) {
        gl.activeTexture(gl.TEXTURE2);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,gw,gh,0,gl.RG,gl.UNSIGNED_BYTE,map);
        prevMap=map;
      }
      gl.uniform1f(amount,t);
      gl.uniform2f(units,scale/(127*fw),scale/(127*fh));
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.drawArrays(gl.TRIANGLES,0,3);
    };
  }

  window.createWalkPlayer = function(canvas,small,notify,fail) {
    const version=small?'small':'large';
    const {block,first,count,times}=data;
    const last=first+count-1, total=count/block;
    const encoded=new Map(), pending=new Set(), images=new Map();
    const flowLength=data.grid[0]*data.grid[1]*2;
    const render=buildSurface(canvas);
    let sequence=[],wanted=first,active=-1,dir=1,decoder,dead=false,decoding=false;
    let lastPaint=NaN, scheduled=0;
    function invalidate() {
      if (!scheduled) scheduled=requestAnimationFrame(()=>{scheduled=0;if (!dead) notify();});
    }
    function close() {
      if (dead) return;
      dead=true;
      if (decoder && decoder.state!=='closed') decoder.close();
      for (const bit of images.values()) bit.close();
      images.clear();
      encoded.clear();
      fail();
    }
    canvas.addEventListener('webglcontextlost',close);
    const waiting=[];
    decoder=new VideoDecoder({
      output(frame) {
        const n=Math.round(frame.timestamp/33333);
        const bitmap=createImageBitmap(frame).then(img=>{
          if (dead || !sequence.includes(group(n))) img.close();
          else {
            images.get(n)?.close();
            images.set(n,img);
            if (Math.abs(n-wanted)<2) invalidate();
          }
        }).catch(close).finally(()=>frame.close());
        waiting.push(bitmap);
      },
      error:close
    });
    decoder.configure({codec:data.codecs[version],optimizeForLatency:true});
    function group(n) { return Math.floor((n-first)/block); }
    const populated=new Set();
    async function decodeNext() {
      if (dead || decoding) return;
      const k=sequence.find(k=>!populated.has(k) && encoded.has(k));
      if (k===undefined) return;
      decoding=true;
      try {
        const {sizes,bytes}=encoded.get(k);
        let off=0;
        waiting.length=0;
        for (let i=0;i<block;i++) {
          const n=first+k*block+i;
          decoder.decode(new EncodedVideoChunk({
            type:i===0?'key':'delta',timestamp:33333*n,
            data:bytes.subarray(off,off+sizes[i])
          }));
          off+=sizes[i];
        }
        await decoder.flush();
        await Promise.all(waiting);
        // A direction change can evict part of a packet during its decode.
        // Only mark it complete if all ten frames are still resident.
        if (sequence.includes(k) && sizes.every((_,i)=>images.has(first+k*block+i))) populated.add(k);
        invalidate();
      } catch { close(); }
      decoding=false;
      decodeNext();
    }
    // These local script packets also work when index.html is opened directly.
    window.rajaClip=([type,k,sizes,payload,vectors])=>{
      if (dead || type!==version) return;
      const bytes=from64(payload), vectorData=from64(vectors);
      const maps=sizes.map((_,i)=>vectorData.subarray(i*flowLength,(i+1)*flowLength));
      encoded.set(k,{bytes,sizes,maps});
      decodeNext();
    };
    function request(k,priority) {
      if (k<0 || k>=total || encoded.has(k) || pending.has(k)) return;
      const script=document.createElement('script');
      pending.add(k);
      script.src='assets/walk/'+version+'-'+k+'.js';
      script.async=true;
      script.fetchPriority=priority;
      script.onload=script.onerror=()=>{
        script.remove();
        pending.delete(k);
        if (!encoded.has(k) && sequence.includes(k)) close();
      };
      document.head.appendChild(script);
    }
    function prepare(n) {
      if (dead) return;
      const k=group(n);
      const direction=n<wanted ? -1 : n>wanted ? 1 : dir;
      wanted=n;
      if (k===active && direction===dir) return;
      active=k;
      dir=direction;
      sequence=[k,k+dir,k-dir].filter(j=>j>=0&&j<total);
      for (const [id,bitmap] of images) {
        if (!sequence.includes(group(id))) {
          bitmap.close();
          images.delete(id);
          populated.delete(group(id));
        }
      }
      for (const j of sequence) request(j,j===k?'high':'auto');
      // Prefetch compressed packets without growing the decoded bitmap cache.
      for (let ahead=2;ahead<=4;ahead++) request(k+ahead*dir,'low');
      decodeNext();
    }
    function interval(n) {
      let index=Math.min(count-2,Math.max(0,Math.floor(n)-first));
      // Source intervals vary. Give larger movements more time and skip duplicates.
      while (index>0 && times[index]>n) index--;
      while (index<count-2 && times[index+1]<=n) index++;
      return index;
    }
    function ready(n) {
      if (dead) return false;
      const lo=first+interval(n);
      prepare(lo);
      return images.has(lo) && images.has(lo+1);
    }
    function draw(value) {
      if (dead) return false;
      const n=Math.min(last,Math.max(first,value));
      const index=interval(n), lo=first+index;
      prepare(lo);
      const a=images.get(lo),b=images.get(lo+1);
      if (!a || !b) return false;
      if (n===lastPaint) return true;
      const t=(n-times[index])/(times[index+1]-times[index] || 1);
      try {
        if (canvas.width!==a.width || canvas.height!==a.height) {
          canvas.width=a.width; canvas.height=a.height;
        }
        const map=encoded.get(active).maps[index%block];
        render(a,b,t,map,data.scales[index]);
        lastPaint=n;
        return true;
      } catch { close(); return false; }
    }
    return {draw,prepare,ready,close};
  };
})();
