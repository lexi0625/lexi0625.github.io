document.querySelectorAll('[data-daylight-host]').forEach(host => {
  const hero = host.querySelector('[data-daylight-hero]') ?? host;
  const header = host.querySelector('[data-daylight-header]');
  const lighting = host.querySelector('.daylight');
  if (!lighting) return;
  const canvas = lighting.querySelector('.daylight-canvas');
  const toggle = host.querySelector('[data-daylight-toggle], .daylight-toggle');
  const followsDeck = host.hasAttribute('data-daylight-deck');
  const page = document.documentElement;
  let workShowing = followsDeck && page.classList.contains('deck-showing-work');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const forcedColors = matchMedia('(forced-colors: active)');
  const output = canvas.getContext('2d');
  const lightMap = document.createElement('canvas');
  const field = lightMap.getContext('2d', { willReadFrequently: true });

  if (!output || !field) return;

  const defaults = Object.freeze({
    riseSpeed: 1,
    patchSpeed: 0.6,
    stripSpeed: 0.9,
    dotSpeed: 1.1,
    irregularity: 0.4,
    blend: 67,
    brightness: 100,
    pointerLength: 341,
    pointerStrength: 21,
  });
  const settings = { ...defaults };

  const angle = 36 * Math.PI / 180;
  const tangent = { x: Math.cos(angle), y: Math.sin(angle) };
  const normal = { x: tangent.y, y: -tangent.x };
  const passSeconds = 40;
  const passDistance = .43;

  // Each group starts at a hero-relative anchor. Its lights sit along the same diagonal.
  // Light values are type, offset, length radius, width radius, strength, phase, rate, highlight.
  const lights = [
    [.10, .20, [
      ['strip', -.12, .40, .105, .41, 1.92, .97],
      ['dot', .32, .091, .059, .35, 3.48, .85],
    ]],
    [.215, .18, [
      ['strip', -.08, .37, .146, .37, .46, .95],
      ['strip', .46, .20, .049, .38, 2.63, 1.15],
    ]],
    [.17, .69, [
      ['dot', -.64, .19, .102, .40, 4.10, .85],
      ['patch', 0, .63, .30, .70, 2.86, .84, true],
      ['strip', .62, .34, .068, .40, 5.20, 1.04],
    ]],
    [.29, .15, [
      ['patch', 0, .51, .185, .60, .30, .76, true],
      ['strip', .46, .29, .060, .39, 1.30, .88],
      ['dot', .76, .135, .081, .36, 3.78, 1.06],
    ]],
    [.40, .57, [
      ['strip', -.32, .34, .071, .45, 3.76, 1.13],
      ['dot', .10, .145, .094, .43, 2.38, 1.21],
      ['dot', .33, .096, .064, .36, .81, .92],
    ]],
    [.57, .80, [
      ['strip', -.16, .39, .116, .43, .69, .96],
      ['strip', .41, .22, .049, .38, 4.66, 1.09],
    ]],
    [.65, .37, [
      ['dot', -.39, .15, .081, .35, .72, .99],
      ['strip', .03, .32, .126, .34, 5.44, 1.26],
      ['patch', .59, .41, .22, .34, 4.77, 1.04],
    ]],
    [.88, .20, [
      ['dot', -.12, .18, .11, .38, 5.55, .87],
      ['strip', .26, .32, .093, .36, 2.09, 1.17],
      ['dot', .54, .11, .07, .35, 3.17, 1.14],
    ]],
    [.77, .79, [
      ['strip', -.28, .25, .064, .34, 1.80, .95],
      ['dot', .01, .12, .082, .38, 4.03, 1.11],
    ]],
  ].flatMap(([x, y, group]) => group.map(([type, offset, length, width, intensity, phase, rate, highlight = false]) => (
    { type, x, y, offset, length, width, intensity, phase, rate, highlight, sprite: null }
  )));
  const clock = { rise: 0, patch: 0, strip: 0, dot: 0 };
  const cursor = { x: .5, y: .5, targetX: .5, targetY: .5, power: 0, targetPower: 0 };
  const scale = { x: 1, y: 1, heroTop: 0, heroHeight: 1, radius: 1, patchLength: 1 };
  const opacity = new Uint8Array(256);
  const secondaryExposure = Uint8Array.from({ length: 256 }, (_, value) => Math.round(103 * (1 - Math.exp(-2.3 * value / 255))));
  let previousIrregularity = -1;
  let updateExposure = true;
  let paused = false;
  let visible = false;
  let frame = 0;
  let previousFrame = 0;
  let touchReset;

  const smoothstep = (start, end, value) => {
    const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
    return t * t * (3 - 2 * t);
  };

  function createSprite(type, phase, irregularity, channel) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 96;
    const context = sprite.getContext('2d');
    const image = context.createImageData(sprite.width, sprite.height);
    const core = type === 'patch' ? .19 : .32;
    for (let y = 0; y < sprite.height; y++) {
      const v = (y + .5) / sprite.height * 2.6 - 1.3;
      for (let x = 0; x < sprite.width; x++) {
        const u = (x + .5) / sprite.width * 2.6 - 1.3;
        const theta = Math.atan2(v, u);
        const edge = 1 + irregularity * (.049 * Math.cos(theta * 3 + phase) + .027 * Math.sin(theta * 5 - phase));
        const distance = Math.hypot(u, v);
        const base = (y * sprite.width + x) * 4;
        image.data[base + channel] = 255;
        image.data[base + 3] = Math.round(255 * (1 - smoothstep(core, 1.04, distance / edge)));
      }
    }
    context.putImageData(image, 0, 0);
    return sprite;
  }

  function updateSprites() {
    if (previousIrregularity === settings.irregularity) return;
    previousIrregularity = settings.irregularity;
    for (const light of lights) {
      light.sprite = createSprite(light.type, light.phase, settings.irregularity, light.highlight ? 1 : 0);
    }
  }

  function updateToneCurve() {
    const merge = settings.blend / 100;
    const brightness = settings.brightness / 100;
    for (let i = 0; i < opacity.length; i++) {
      const exposure = i / 255;
      const pool = smoothstep(.24 - merge * .21, .78 - merge * .40, exposure);
      opacity[i] = Math.min(255, Math.round(255 * brightness * (pool * .76 + exposure * .24)));
    }
  }

  function drawSprite(sprite, x, y, rx, ry, intensity) {
    field.setTransform(tangent.x, tangent.y, -tangent.y, tangent.x, x, y);
    field.globalAlpha = intensity;
    field.drawImage(sprite, -1.3 * rx, -1.3 * ry, 2.6 * rx, 2.6 * ry);
  }

  const cursorSprite = createSprite('strip', .4, .16, 2);

  function drawPass(lift, weight) {
    for (const light of lights) {
      const { type, phase, rate } = light;
      const time = clock[type] * rate;
      const ripple = Math.sin(time * .78 + phase) - Math.sin(phase);
      const breath = Math.sin(time * .57 + phase * 1.3) - Math.sin(phase * 1.3);
      const along = (light.offset + ripple * .018) * scale.radius;
      const x = light.x * lightMap.width + tangent.x * along + normal.x * lift;
      const y = scale.heroTop + light.y * scale.heroHeight + tangent.y * along + normal.y * lift;
      const length = light.length * scale.radius * (type === 'patch' ? scale.patchLength : 1) * (1 + .075 * breath);
      const width = light.width * scale.radius * (1 + .10 * ripple);
      const intensity = light.intensity * (1 + .068 * breath) * weight;
      drawSprite(light.sprite, x, y, length, width, intensity);
    }
  }

  function draw() {
    updateSprites();
    if (updateExposure) updateToneCurve();
    updateExposure = false;
    field.resetTransform();
    field.globalAlpha = 1;
    field.globalCompositeOperation = 'source-over';
    field.fillStyle = 'black';
    field.fillRect(0, 0, lightMap.width, lightMap.height);
    field.globalCompositeOperation = 'lighter';

    // Both passes travel up the normal. A short dissolve recycles the pattern without reversing it.
    const pass = clock.rise / passSeconds;
    const lift = (pass * passDistance - .045) * scale.radius;
    const returning = smoothstep(.68, 1, pass);
    drawPass(lift, 1 - returning);
    if (returning > 0) drawPass(lift - passDistance * scale.radius, returning);

    if (cursor.power > .002 && settings.pointerStrength > 0) {
      const radius = settings.pointerLength / 2;
      drawSprite(cursorSprite, cursor.x * lightMap.width, cursor.y * lightMap.height,
        radius * scale.x, radius * scale.y * .40, cursor.power * settings.pointerStrength / 100 * .55);
    }

    // The red channel holds secondary lights, green the two highlights, and blue the pointer.
    // Give secondary overlap a soft ceiling before adding the highlights and pointer.
    const image = field.getImageData(0, 0, lightMap.width, lightMap.height);
    const pixels = image.data;
    for (let i = 0; i < pixels.length; i += 4) {
      const energy = secondaryExposure[pixels[i]] + pixels[i + 1] + pixels[i + 2];
      pixels[i] = pixels[i + 1] = pixels[i + 2] = 255;
      pixels[i + 3] = opacity[Math.min(255, energy)];
    }
    output.putImageData(image, 0, 0);
  }

  function isVisible() {
    return visible && !document.hidden && !forcedColors.matches && !workShowing;
  }

  function requestDraw() {
    if (!frame && isVisible() && canvas.width > 1) frame = requestAnimationFrame(render);
  }

  function render(now) {
    frame = 0;
    if (!isVisible()) return;
    const moving = !paused && !reducedMotion.matches;
    const drifting = settings.riseSpeed > 0 || settings.patchSpeed > 0 || settings.stripSpeed > 0 || settings.dotSpeed > 0;
    const pointerChanging = Math.abs(cursor.targetPower - cursor.power) > .002 || (cursor.targetPower > 0 && (
      Math.abs(cursor.targetX - cursor.x) > .001 || Math.abs(cursor.targetY - cursor.y) > .001));
    const keepDrawing = moving && (drifting || pointerChanging);
    if (keepDrawing && previousFrame && now - previousFrame < 28) {
      requestDraw();
      return;
    }
    const dt = previousFrame ? Math.min(.12, (now - previousFrame) / 1000) : .033;
    previousFrame = keepDrawing ? now : 0;
    if (moving) {
      clock.rise = (clock.rise + dt * settings.riseSpeed) % passSeconds;
      clock.patch += dt * settings.patchSpeed;
      clock.strip += dt * settings.stripSpeed;
      clock.dot += dt * settings.dotSpeed;
      const follow = 1 - Math.exp(-dt / .095);
      cursor.x += (cursor.targetX - cursor.x) * follow;
      cursor.y += (cursor.targetY - cursor.y) * follow;
      cursor.power += (cursor.targetPower - cursor.power) * follow;
    }
    draw();
    if (keepDrawing) requestDraw();
  }

  function resize() {
    const { width, top } = lighting.getBoundingClientRect();
    const { top: heroTop, height: heroHeight } = hero.getBoundingClientRect();
    const heroOffset = Math.max(0, heroTop - top);
    const height = heroOffset + heroHeight;
    if (width < 1 || heroHeight < 1) return;
    lighting.style.setProperty('--daylight-height', `${height}px`);
    const resolution = Math.min(1, 700 / width, 445 / height);
    const pixelsWide = Math.round(width * resolution);
    const pixelsHigh = Math.round(height * resolution);
    if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh || lightMap.width !== pixelsWide || lightMap.height !== pixelsHigh) {
      canvas.width = lightMap.width = pixelsWide;
      canvas.height = lightMap.height = pixelsHigh;
    }
    scale.x = canvas.width / width;
    scale.y = canvas.height / height;
    scale.heroTop = heroOffset * scale.y;
    scale.heroHeight = heroHeight * scale.y;
    scale.radius = Math.min(heroHeight, width * 1.12) * resolution;
    scale.patchLength = .65 + .35 * smoothstep(.75, 1.9, width / heroHeight);
    requestDraw();
  }

  function aimLight(event) {
    const bounds = lighting.getBoundingClientRect();
    cursor.targetX = (event.clientX - bounds.left) / bounds.width;
    cursor.targetY = (event.clientY - bounds.top) / bounds.height;
    if (cursor.power < .01 && cursor.targetPower === 0) {
      cursor.x = cursor.targetX;
      cursor.y = cursor.targetY;
    }
    cursor.targetPower = 1;
    requestDraw();
  }

  function clearPointer() {
    clearTimeout(touchReset);
    cursor.targetPower = 0;
    requestDraw();
  }

  function followPointer(event) {
    if (paused || reducedMotion.matches || event.pointerType === 'touch') return;
    if (event.target.closest('a, button, [data-daylight-controls]')) clearPointer();
    else aimLight(event);
  }

  function releasePointer(event) {
    if (event.pointerType !== 'touch') clearPointer();
  }

  function touchLight(event) {
    if (paused || reducedMotion.matches || event.pointerType !== 'touch' || event.target.closest('a, button, [data-daylight-controls]')) return;
    clearTimeout(touchReset);
    aimLight(event);
    touchReset = setTimeout(clearPointer, 950);
  }

  for (const region of header ? [header, hero] : [hero]) {
    region.addEventListener('pointermove', followPointer, { passive: true });
    region.addEventListener('pointerleave', releasePointer);
    region.addEventListener('click', touchLight);
  }

  toggle?.addEventListener('click', () => {
    paused = !paused;
    toggle.dataset.paused = String(paused);
    toggle.setAttribute('aria-pressed', String(paused));
    if (paused) clearPointer();
    syncVisibility();
  });

  function syncVisibility() {
    const shown = isVisible();
    lighting.toggleAttribute('data-still', paused || !shown);
    previousFrame = 0;
    if (!shown) {
      cancelAnimationFrame(frame);
      frame = 0;
      cursor.targetPower = cursor.power = 0;
    } else {
      requestDraw();
    }
  }

  reducedMotion.addEventListener('change', () => {
    cursor.targetPower = cursor.power = 0;
    syncVisibility();
  });
  forcedColors.addEventListener('change', syncVisibility);
  document.addEventListener('visibilitychange', syncVisibility);
  const sizeObserver = new ResizeObserver(resize);
  if (host !== hero) sizeObserver.observe(host);
  if (header) sizeObserver.observe(header);
  sizeObserver.observe(hero);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncVisibility();
  }).observe(lighting);
  if (followsDeck) {
    new MutationObserver(() => {
      const showing = page.classList.contains('deck-showing-work');
      if (showing === workShowing) return;
      workShowing = showing;
      syncVisibility();
    }).observe(page, { attributes: true, attributeFilter: ['class'] });
  }

  lighting.toggleAttribute('data-ready', true);
  if (toggle) toggle.hidden = false;
  resize();
  syncVisibility();

});
