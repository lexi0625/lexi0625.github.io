/* Liquid type adapted from the source supplied by the portfolio owner:
 * Susie S.Y. Li, “Liquid type” (2026-10), susiesyli.com/infinite-play
 * https://openprocessing.org/@susiesyli/3032811
 * After Antonin Waterkeyn's metaball typography, antonin.work (2026-06).
 * Native WebGL adaptation: bilingual DOM introduction, no p5 dependency,
 * one drifting heat point that follows the real pointer on hover.
 */
(() => {
  const intro = document.querySelector('.ink-intro');
  if (!intro) return;
  const canvas = intro.querySelector('canvas');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const forced = matchMedia('(forced-colors: active)');
  const gl = canvas.getContext('webgl', {alpha:true, premultipliedAlpha:true, antialias:false, depth:false, powerPreference:'low-power'});
  if (!gl) return;
  const vertex = `attribute vec2 aPosition; varying vec2 vUv;
    void main(){vUv=vec2(aPosition.x*.5+.5,.5-aPosition.y*.5);gl_Position=vec4(aPosition,0.,1.);}`;
  const fragment = `precision highp float;
    varying vec2 vUv;
    uniform sampler2D uSmall,uBig;
    uniform vec2 uRes;
    uniform vec3 uPoint;
    uniform float uStrength;
    uniform vec3 uColors[3];
    uniform vec2 uGradientAxis;
    uniform float uBleed;
    void main(){
      vec2 px=vUv*uRes;
      vec2 delta=(px-uPoint.xy)/uPoint.z;
      float heat=clamp(uStrength*exp(-dot(delta,delta)),0.,1.);
      float span=dot(uRes,abs(uGradientAxis));
      float progress=clamp(.5+dot(px-uRes*.5,uGradientAxis)/span,0.,1.);
      vec3 color=progress<.5 ? mix(uColors[0],uColors[1],progress*2.) : mix(uColors[1],uColors[2],progress*2.-1.);
      float field=mix(texture2D(uSmall,vUv).r,texture2D(uBig,vUv).r,heat*uBleed);
      float level=mix(1.12,mix(.39,.18,uBleed),heat);
      float melt=smoothstep(level-.024,level+.024,field);
      gl_FragColor=vec4(color*melt,melt);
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
  const uniformNames = ['uRes','uPoint','uStrength','uColors[0]','uGradientAxis','uBleed'];
  const uniforms = Object.fromEntries(uniformNames.map(name=>[name,gl.getUniformLocation(program,name)]));
  const textures = ['uSmall','uBig'].map((name,i)=>{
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
  let pointerInside = false, touchPulse = 0, lastTime = 0, previewUntil = 0;
  let x = 0, y = 0, pointerX = 0, pointerY = 0;
  let textBounds;
  let settings = intro.dataset.inkSettings
    ? JSON.parse(intro.dataset.inkSettings)
    : {enabled:true, strength:.59, radius:99, bleed:.45, palette:'magnilink'};
  const padding=24;
  const palette = [...document.querySelectorAll('.project-sheet')].map(sheet => {
    const swatch = document.createElement('canvas');
    swatch.width = swatch.height = 1;
    const sample = swatch.getContext('2d');
    sample.fillStyle = getComputedStyle(sheet).getPropertyValue('--sheet-ink').trim();
    sample.fillRect(0, 0, 1, 1);
    const [r,g,b] = sample.getImageData(0, 0, 1, 1).data;
    return {id:sheet.id, rgb:[r/255,g/255,b/255]};
  });
  const colors=new Float32Array(9);

  function setPalette() {
    const custom = settings.palette === 'custom';
    if (custom) {
      settings.colors.forEach((hex, index) => {
        const rgb = [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16) / 255);
        colors.set(rgb, index * 3);
      });
    } else {
      const selected = palette.find(swatch => swatch.id === settings.palette);
      palette.forEach((swatch, index) => colors.set((selected ?? swatch).rgb, index * 3));
    }
    const radians = custom ? settings.angle * Math.PI / 180 : Math.PI / 2;
    gl.uniform2f(uniforms.uGradientAxis, Math.sin(radians), -Math.cos(radians));
    gl.uniform1f(uniforms.uBleed, settings.bleed);
    gl.uniform3fv(uniforms['uColors[0]'], colors);
  }

  // Read the browser's actual wrapped lines, including Chinese and mixed-script rows.
  function readLines(bounds) {
    const lines = [];
    const range = document.createRange();
    intro.querySelectorAll('[data-ink-text]').forEach(element => {
      if (!element.getClientRects().length) return;
      const style = getComputedStyle(element);
      const size = parseFloat(style.fontSize);
      const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const spacing = parseFloat(style.letterSpacing) || 0;
      const node = element.firstChild;
      let offset = 0;
      let line;
      for (const character of node.textContent) {
        range.setStart(node, offset);
        offset += character.length;
        range.setEnd(node, offset);
        const box = range.getBoundingClientRect();
        if (!box.width) continue;
        const top = box.top - bounds.top + padding;
        const left = box.left - bounds.left + padding;
        if (!line || Math.abs(top - line.top) > 1) {
          line = {text:'', left, top, width:0, font, size, spacing};
          lines.push(line);
        }
        line.text += character;
        line.width = left + box.width - line.left;
      }
    });
    return lines;
  }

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
    lines.forEach(({text,left,top,width:lineWidth,font,size,spacing})=>{
      ctx.font=font;
      ctx.letterSpacing=`${spacing}px`;
      const metrics=ctx.measureText(text);
      const ascent=metrics.fontBoundingBoxAscent ?? size*.9;
      ctx.save();
      ctx.translate(left, top + ascent);
      ctx.scale(lineWidth / metrics.width, 1);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    });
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
    if(!settings.enabled||reduce.matches||forced.matches||gl.isContextLost()) { intro.classList.remove('ink-ready'); return; }
    cancelAnimationFrame(frame);
    frame=0;
    const rect=intro.getBoundingClientRect();
    width=rect.width+padding*2;height=rect.height+padding*2;
    if(width<50||height<50)return;
    const lines=readLines(rect);
    if(!lines.length)return;
    textBounds = {
      left: Math.min(...lines.map(line => line.left)),
      right: Math.max(...lines.map(line => line.left + line.width)),
      top: Math.min(...lines.map(line => line.top + line.size * .55)),
      bottom: Math.max(...lines.map(line => line.top + line.size * .7)),
    };
    const density=Math.min(devicePixelRatio||1,1.75,1600/width,900/height);
    canvas.width=Math.round(width*density);canvas.height=Math.round(height*density);
    gl.viewport(0,0,canvas.width,canvas.height);
    const size=Math.max(...lines.map(line=>line.size));
    [makeMask(1.25,size*.07,lines),makeMask(1,size*.18,lines)].forEach((mask,i)=>{
      gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,textures[i]);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,mask);
    });
    gl.uniform2f(uniforms.uRes,width,height);
    setPalette();
    x = (textBounds.left + textBounds.right) / 2;
    y = (textBounds.top + textBounds.bottom) / 2;
    lastTime = 0;
    ready=true;
    draw(performance.now());
    intro.classList.add('ink-ready');
  }
  function allowed() {
    return ready&&settings.enabled&&settings.strength>0&&visible&&!document.hidden&&!reduce.matches&&!forced.matches&&!gl.isContextLost()
      &&!document.documentElement.classList.contains('deck-showing-work');
  }
  function draw(now) {
    frame = 0;
    if (!ready || gl.isContextLost()) return;
    if (!allowed()) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      canvas.dataset.state = 'rest';
      return;
    }
    frame = requestAnimationFrame(draw);
    const elapsed = lastTime ? now - lastTime : 33;
    if (!pointerInside && touchPulse < .02 && elapsed < 30) return;
    const dt = Math.max(0, Math.min(50, elapsed));
    lastTime = now;

    // The idle brush travels over the actual line bounds, so it reaches the text at any width.
    const phase = now * .00053;
    const {left, right, top, bottom} = textBounds;
    const driftX = left + (right - left) * (.5 + .41 * Math.sin(phase));
    const driftY = top + (bottom - top) * (.5 + .42 * Math.sin(phase * .81 + .8));
    touchPulse *= Math.exp(-dt / 220);
    if (touchPulse < .01) touchPulse = 0;
    const control = pointerInside ? 1 : touchPulse;
    const follow = 1 - Math.exp(-dt / (pointerInside ? 95 : 210));
    x += (driftX + (pointerX - driftX) * control - x) * follow;
    y += (driftY + (pointerY - driftY) * control - y) * follow;

    const driftStrength = 1.05 + .08 * Math.cos(phase * 1.7);
    const previewBoost = now < previewUntil ? .16 * Math.min(1, (previewUntil - now) / 400) : 0;
    const strength = settings.strength * (driftStrength + (1.23 - driftStrength) * control + previewBoost);
    gl.uniform3f(uniforms.uPoint, x, y, settings.radius);
    gl.uniform1f(uniforms.uStrength, strength);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    const mode = pointerInside ? 'pointer' : touchPulse ? 'touch' : 'drift';
    if (canvas.dataset.state !== mode) {
      canvas.dataset.state = mode;
    }
  }
  function wake() { if(!frame&&ready) { lastTime=0;frame=requestAnimationFrame(draw); } }
  function aim(event) {
    const box=intro.getBoundingClientRect();
    pointerX=event.clientX-box.left+padding;pointerY=event.clientY-box.top+padding;
  }
  function followPointer(event) {
    if(event.pointerType!=='mouse'&&event.pointerType!=='pen')return;
    aim(event);
    pointerInside=true;wake();
  }
  intro.addEventListener('pointerenter', followPointer, {passive:true});
  intro.addEventListener('pointermove', followPointer, {passive:true});
  intro.addEventListener('pointerleave',()=>{pointerInside=false;wake();});
  intro.addEventListener('click', event => {
    if (event.pointerType !== 'touch' || !allowed()) return;
    aim(event);
    x=pointerX;y=pointerY;touchPulse=1;
    wake();
  });
  const queueBuild=()=>{cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(build);};
  function hideInk() {
    cancelAnimationFrame(frame);
    frame=0;
    canvas.dataset.state='rest';
    intro.classList.remove('ink-ready');
  }
  document.addEventListener('appearance:ink',event=>{
    const wasEnabled=settings.enabled;
    settings=event.detail;
    if(!settings.enabled) { hideInk(); return; }
    if(settings.preview) previewUntil=performance.now()+1700;
    if(!wasEnabled) queueBuild();
    else if(!gl.isContextLost()) { setPalette(); wake(); }
  });
  new ResizeObserver(queueBuild).observe(intro);
  new MutationObserver(queueBuild).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  new MutationObserver(wake).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;wake();},{threshold:0}).observe(intro);
  document.addEventListener('visibilitychange',wake);
  [reduce,forced].forEach(query=>query.addEventListener('change',()=>{if(query.matches)hideInk();else queueBuild();}));
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();hideInk();});
  // A lost GPU context falls back to HTML rather than risking a blank title.
  document.fonts.ready.then(queueBuild);
  build();
})();
