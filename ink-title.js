/* Liquid type adapted from the source supplied by the portfolio owner:
 * Susie S.Y. Li, “Liquid type” (2026-10), susiesyli.com/infinite-play
 * https://openprocessing.org/@susiesyli/3032811
 * After Antonin Waterkeyn's metaball typography, antonin.work (2026-06).
 * Native WebGL adaptation: bilingual DOM title, no p5 dependency, restrained ink,
 * a <5s introduction, then pointer-driven heat. Static HTML is always available.
 */
(() => {
  const title = document.querySelector('.ink-title');
  if (!title) return;
  const canvas = title.querySelector('canvas');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const forced = matchMedia('(forced-colors: active)');
  const gl = canvas.getContext('webgl', {alpha:false, antialias:false, depth:false, powerPreference:'low-power'});
  if (!gl) return;
  const vertex = `attribute vec2 aPosition; varying vec2 vUv;
    void main(){vUv=vec2(aPosition.x*.5+.5,.5-aPosition.y*.5);gl_Position=vec4(aPosition,0.,1.);}`;
  const fragment = `precision highp float;
    varying vec2 vUv;
    uniform sampler2D uThin,uSmall,uBig;
    uniform vec2 uRes;
    uniform vec3 uPts[4];
    uniform float uStrength[4];
    uniform vec3 uColors[4];
    void main(){
      vec2 px=vUv*uRes;
      float heat=0.;vec3 color=vec3(0.);
      for(int i=0;i<4;i++){
        vec2 d=(px-uPts[i].xy)/uPts[i].z;
        float k=uStrength[i]*exp(-dot(d,d));
        heat+=k;color+=uColors[i]*k;
      }
      color/=max(heat,.0001);heat=clamp(heat,0.,1.);
      float field=mix(texture2D(uSmall,vUv).r,texture2D(uBig,vUv).r,heat*.45);
      float level=mix(1.15,.29,heat);
      float melt=smoothstep(level-.024,level+.024,field);
      vec3 paper=mix(vec3(1.),vec3(.114,.145,.125),texture2D(uThin,vUv).r);
      gl_FragColor=vec4(mix(paper,color,melt),1.);
    }`;
  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { gl.deleteShader(shader); return null; }
    return shader;
  }
  const vs = compile(gl.VERTEX_SHADER, vertex), fs = compile(gl.FRAGMENT_SHADER, fragment);
  if (!vs || !fs) return;
  const program = gl.createProgram();
  gl.attachShader(program, vs); gl.attachShader(program, fs); gl.linkProgram(program);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'aPosition');
  gl.enableVertexAttribArray(position); gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  const uniforms = Object.fromEntries(['uRes','uPts[0]','uStrength[0]','uColors[0]'].map(name=>[name,gl.getUniformLocation(program,name)]));
  const textures = ['uThin','uSmall','uBig'].map((name,i)=>{
    const texture=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program,name),i);
    return texture;
  });
  let width=0,height=0,frame=0,resizeFrame=0,visible=true,ready=false;
  let pointerInside=false,presence=0,x=0,y=0,targetX=0,targetY=0,lastTime=0;
  const began=performance.now();
  const padding=24;
  const colors=new Float32Array([.18,.34,.25, .24,.34,.48, .51,.38,.19, .18,.34,.25]);
  const points=new Float32Array(12), strengths=new Float32Array(4);

  // Running-sum box blurs retain floating-point gradients before normalisation,
  // following the original sketch, avoiding threshold banding in the liquid edge.
  function blur(src, len, lines, radius, step, stride) {
    const out=new Float32Array(src.length), span=radius*2+1;
    for(let line=0;line<lines;line++){
      const base=line*stride;
      let sum=0;
      for(let i=-radius;i<=radius;i++)sum+=src[base+Math.min(Math.max(i,0),len-1)*step];
      for(let i=0;i<len;i++){
        out[base+i*step]=sum/span;
        sum+=src[base+Math.min(i+radius+1,len-1)*step]-src[base+Math.max(i-radius,0)*step];
      }
    }
    return out;
  }
  function makeMask(scale, sigma, lines) {
    const mask=document.createElement('canvas');
    mask.width=Math.ceil(width*scale);mask.height=Math.ceil(height*scale);
    const ctx=mask.getContext('2d',{willReadFrequently:true});
    ctx.fillStyle='black';ctx.fillRect(0,0,mask.width,mask.height);
    ctx.scale(scale,scale);ctx.fillStyle='white';ctx.textBaseline='alphabetic';
    lines.forEach(({text,left,top,font,size,leading,spacing})=>{
      ctx.font=font;
      ctx.letterSpacing=`${spacing}px`;
      const metrics=ctx.measureText(text);
      const ascent=metrics.fontBoundingBoxAscent ?? size*.9;
      const descent=metrics.fontBoundingBoxDescent ?? size*.2;
      ctx.fillText(text,left,top+(leading-ascent-descent)/2+ascent);
    });
    if(!sigma)return mask;
    const pixels=ctx.getImageData(0,0,mask.width,mask.height);
    let field=new Float32Array(mask.width*mask.height);
    for(let i=0;i<field.length;i++)field[i]=pixels.data[i*4];
    const radius=Math.max(1,Math.round(Math.sqrt(4*(sigma*scale)**2+1)/2));
    for(let pass=0;pass<3;pass++){
      field=blur(field,mask.width,mask.height,radius,1,mask.width);
      field=blur(field,mask.height,mask.width,radius,mask.width,1);
    }
    let peak=.000001;
    for(const v of field)peak=Math.max(peak,v);
    for(let i=0;i<field.length;i++){
      const v=field[i]/peak*255;
      pixels.data[i*4]=pixels.data[i*4+1]=pixels.data[i*4+2]=v;
    }
    ctx.putImageData(pixels,0,0);
    return mask;
  }
  function build() {
    resizeFrame=0;
    if(reduce.matches||forced.matches||gl.isContextLost()) { title.classList.remove('ink-ready'); return; }
    title.classList.remove('ink-ready');
    const rect=title.getBoundingClientRect();
    width=rect.width+padding*2;height=rect.height+padding*2;
    if(width<50||height<50)return;
    const lines=[...title.querySelectorAll('.ink-line')].filter(line=>line.getClientRects().length).map(line=>{
      const box=line.getBoundingClientRect(),style=getComputedStyle(line);
      return {text:line.textContent,left:box.left-rect.left+padding,top:box.top-rect.top+padding,
        font:`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`,size:parseFloat(style.fontSize),
        leading:parseFloat(style.lineHeight),spacing:parseFloat(style.letterSpacing)||0};
    });
    if(!lines.length)return;
    const density=Math.min(devicePixelRatio||1,1.75,1600/width,900/height);
    canvas.width=Math.round(width*density);canvas.height=Math.round(height*density);
    gl.viewport(0,0,canvas.width,canvas.height);
    const size=lines[0].size;
    [makeMask(density,0,lines),makeMask(.6,size*.055,lines),makeMask(.3,size*.22,lines)].forEach((mask,i)=>{
      gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,textures[i]);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,mask);
    });
    gl.uniform2f(uniforms.uRes,width,height);
    gl.uniform3fv(uniforms['uColors[0]'],colors);
    x=targetX=width*.55;y=targetY=height*.5;
    ready=true;
    draw(performance.now());
    title.classList.add('ink-ready');
  }
  function allowed() {
    return ready&&visible&&!document.hidden&&!reduce.matches&&!forced.matches&&!gl.isContextLost()
      &&(!document.documentElement.classList.contains('deck-ready')||document.documentElement.classList.contains('deck-opening'));
  }
  function draw(now) {
    frame=0;
    if(!ready||gl.isContextLost())return;
    const active=allowed();
    const dt=Math.min(40,lastTime?now-lastTime:16.67);lastTime=now;
    const follow=1-Math.pow(.88,dt/16.67),fade=1-Math.pow(.92,dt/16.67);
    presence+=((pointerInside&&active?1:0)-presence)*fade;
    x+=(targetX-x)*follow;y+=(targetY-y)*follow;
    const age=(now-began)/1000;
    const intro=active?Math.max(0,Math.min(age/.7,(4.6-age)/.9,1)):0;
    const time=now*.0003;
    for(let i=0;i<3;i++){
      points[i*3]=width*(.23+.52*(.5+.5*Math.sin(time*(.8+i*.17)+i*2.6)));
      points[i*3+1]=height*(.32+.4*(.5+.5*Math.cos(time*(1+i*.11)+i*1.9)));
      points[i*3+2]=Math.max(36,width*(.105+i*.009));
      strengths[i]=active?(.56*intro+.18*presence)*(.7+.3*Math.sin(time*1.2+i)):0;
    }
    points.set([x,y,Math.max(44,width*.15)],9);
    strengths[3]=active?presence*1.15:0;
    gl.uniform3fv(uniforms['uPts[0]'],points);
    gl.uniform1fv(uniforms['uStrength[0]'],strengths);
    gl.drawArrays(gl.TRIANGLES,0,6);
    if(active&&(intro>0||age<.7||pointerInside||presence>.002))frame=requestAnimationFrame(draw);
    canvas.dataset.state=active&&(intro>0||pointerInside||presence>.002)?'live':'rest';
  }
  function wake() { if(!frame&&ready) { lastTime=0;frame=requestAnimationFrame(draw); } }
  title.addEventListener('pointermove',event=>{
    if(event.pointerType!=='mouse'&&event.pointerType!=='pen')return;
    const box=title.getBoundingClientRect();
    targetX=event.clientX-box.left+padding;targetY=event.clientY-box.top+padding;
    pointerInside=true;wake();
  },{passive:true});
  title.addEventListener('pointerleave',()=>{pointerInside=false;wake();});
  const queueBuild=()=>{cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(build);};
  new ResizeObserver(queueBuild).observe(title);
  new MutationObserver(queueBuild).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  new MutationObserver(wake).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;wake();},{threshold:0}).observe(title);
  document.addEventListener('visibilitychange',wake);
  [reduce,forced].forEach(query=>query.addEventListener('change',()=>{if(query.matches){cancelAnimationFrame(frame);frame=0;title.classList.remove('ink-ready');}else queueBuild();}));
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();cancelAnimationFrame(frame);frame=0;title.classList.remove('ink-ready');});
  // A lost GPU context falls back to HTML rather than risking a blank title.
  document.fonts.ready.then(queueBuild);
  build();
})();
