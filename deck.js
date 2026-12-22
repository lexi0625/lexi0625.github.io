// A native scroll-driven deck. Only click/idle completion owns a short animation;
// any new wheel, touch, key, or pointer input can interrupt it at its live position.
(() => {
  const experience = document.querySelector('.home-experience');
  if (!experience) return;
  const root = document.documentElement;
  const sheets = [...experience.querySelectorAll('.project-sheet')];
  const buttons = sheets.map(sheet => sheet.querySelector('.tab-open'));
  const contents = sheets.map(sheet => sheet.querySelector('.sheet-content'));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const mouse = matchMedia('(hover: hover) and (pointer: fine)');
  const status = document.createElement('p');
  status.className = 'deck-status';
  status.setAttribute('aria-live', 'polite');
  experience.append(status);
  history.scrollRestoration = 'manual';
  let height = 0, step = 0, travel = 0, start = 0, flow = false;
  let paintFrame = 0, motionFrame = 0, idleTimer = 0, resizeFrame = 0;
  let animating = false, pauseUntil = 0, lastY = scrollY, direction = 0;
  let lastAnnouncement = -1, lastStop = -1, touchDown = false;
  let input = 'pointer';
  const hoverTimers = new Map();
  const clamp = value => Math.max(0, Math.min(1, value));
  const progress = () => Math.max(0, (scrollY - start) / travel);
  const clearHovers = () => {
    hoverTimers.forEach(clearTimeout);
    hoverTimers.clear();
    sheets.forEach(sheet => sheet.removeAttribute('data-hover'));
  };

  function paint() {
    paintFrame = 0;
    if (flow) return;
    const p = progress();
    root.classList.toggle('deck-opening', p < .005);
    root.classList.toggle('deck-finished', p >= sheets.length - .002);
    if (p >= .005) clearHovers();
    sheets.forEach((sheet, i) => {
      const reveal = clamp(p - i);
      const rest = height - (sheets.length - i) * step;
      const top = rest + (i * step - rest) * reveal;
      sheet.style.transform = `translate3d(0,${top.toFixed(3)}px,0)`;
      const covered = i < sheets.length - 1 ? clamp(p - i - 1) : 0;
      const expanded = reveal >= .995 && covered < .005;
      sheet.toggleAttribute('data-expanded', expanded);
      if (buttons[i].getAttribute('aria-expanded') !== String(expanded)) buttons[i].setAttribute('aria-expanded', String(expanded));
      contents[i].inert = reveal < .03 || covered > .97;
    });
    const full = Math.round(p);
    if (Math.abs(p - full) < .005 && full !== lastAnnouncement) {
      lastAnnouncement = full;
      status.textContent = full > 0 && full <= sheets.length
        ? `${buttons[full - 1].textContent.trim()}, ${full} / ${sheets.length}` : '';
    }
  }

  function cancelMotion() {
    cancelAnimationFrame(motionFrame);
    motionFrame = 0;
    animating = false;
    clearTimeout(idleTimer);
    pauseUntil = 0;
  }

  function settle(index) {
    lastStop = index;
    pauseUntil = performance.now() + (index === sheets.length ? 240 : 160);
  }

  function moveTo(target, {instant = false, boundary = 0} = {}) {
    cancelMotion();
    clearHovers();
    const from = scrollY;
    if (instant || reduce.matches || Math.abs(from - target) < 1) {
      scrollTo({top: target, behavior: 'instant'});
      paint();
      if (boundary) settle(boundary);
      return;
    }
    const duration = Math.min(400, Math.max(240, Math.abs(target - from) * .5));
    const began = performance.now();
    animating = true;
    function tick(now) {
      const t = clamp((now - began) / duration);
      const eased = 1 - (1 - t) ** 4;
      scrollTo({top: from + (target - from) * eased, behavior: 'instant'});
      paint();
      if (t < 1) motionFrame = requestAnimationFrame(tick);
      else {
        motionFrame = 0;
        animating = false;
        clearTimeout(idleTimer);
        if (boundary) settle(boundary);
      }
    }
    motionFrame = requestAnimationFrame(tick);
  }

  function openTab(index, instant = false) {
    if (flow) {
      const y = sheets[index].getBoundingClientRect().top + scrollY - document.querySelector('.site-header').offsetHeight;
      moveTo(y, {instant});
    } else moveTo(start + (index + 1) * travel, {instant, boundary: index + 1});
  }

  function completeReveal() {
    if (flow || animating || touchDown || input === 'keyboard' || direction <= 0 || performance.now() < pauseUntil) return;
    const p = progress(), index = Math.floor(p), fraction = p - index;
    // Two thirds must already be visible, and input must have stopped.
    if (index < sheets.length && fraction > 2 / 3 && fraction < .995) openTab(index);
  }

  function onScroll() {
    const delta = scrollY - lastY;
    if (Math.abs(delta) > .5) direction = Math.sign(delta);
    if (delta < -.5) pauseUntil = 0;
    if (!flow && scrollY < start + lastStop * travel - 40) lastStop = -1;
    lastY = scrollY;
    if (!animating) {
      if (!paintFrame) paintFrame = requestAnimationFrame(paint);
      clearTimeout(idleTimer);
      idleTimer = setTimeout(completeReveal, 160);
    }
  }

  function measure() {
    cancelMotion();
    const wasFlow = flow;
    const oldProgress = travel ? progress() : 0;
    const header = document.querySelector('.site-header').getBoundingClientRect().height;
    height = innerHeight - header;
    flow = height < 460 || (innerWidth <= 720 && height < 550);
    root.classList.toggle('deck-flow', flow);
    root.classList.toggle('deck-ready', !flow);
    root.classList.remove('deck-opening', 'deck-finished');
    if (flow) {
      sheets.forEach((sheet, i) => { sheet.style.transform = ''; contents[i].inert = false; buttons[i].setAttribute('aria-expanded','true'); });
      return;
    }
    step = Math.min(72, Math.max(44, height * .073));
    travel = Math.max(360, height * .82);
    root.style.setProperty('--deck-header', `${header}px`);
    root.style.setProperty('--stage-height', `${height}px`);
    root.style.setProperty('--tab-height', `${step * 2}px`);
    root.style.setProperty('--tab-step', `${step}px`);
    root.style.setProperty('--deck-travel', `${sheets.length * travel + height * .14}px`);
    start = experience.getBoundingClientRect().top + scrollY - header;
    // Keep the open project when a desktop viewport or language changes.
    if (!wasFlow && oldProgress > 0 && oldProgress <= sheets.length) scrollTo({top: start + oldProgress * travel, behavior: 'instant'});
    paint();
  }

  sheets.forEach((sheet, i) => {
    sheet.querySelector('.sheet-heading').addEventListener('click', event => {
      if (!event.target.closest('a')) openTab(i, event.detail === 0);
    });
    sheet.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse' || !mouse.matches || !root.classList.contains('deck-opening')) return;
      hoverTimers.set(sheet, setTimeout(() => { sheet.setAttribute('data-hover',''); hoverTimers.delete(sheet); }, 80));
    });
    sheet.addEventListener('pointerleave', () => {
      clearTimeout(hoverTimers.get(sheet));
      hoverTimers.delete(sheet);
      sheet.removeAttribute('data-hover');
    });
  });
  addEventListener('scroll', onScroll, {passive:true});
  addEventListener('wheel', event => {
    if (event.ctrlKey || !event.deltaY || flow) return;
    input = 'wheel';
    // An explicit new gesture always interrupts a programmed opening.
    if (animating) cancelMotion();
    clearTimeout(idleTimer);
    if (event.deltaY < 0) { pauseUntil = 0; return; }
    if (performance.now() < pauseUntil && event.cancelable) { event.preventDefault(); return; }
    const next = Math.floor(progress() + .002) + 1;
    const boundary = start + next * travel;
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
    // Absorb crossing momentum before the browser scrolls; never yank the page back.
    if (next <= sheets.length && next !== lastStop && scrollY < boundary && scrollY + delta >= boundary && event.cancelable) {
      event.preventDefault();
      scrollTo({top: boundary, behavior: 'instant'});
      settle(next);
      paint();
    }
  }, {passive:false});
  addEventListener('keydown', event => {
    if (event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(event.key)) { input = 'keyboard'; cancelMotion(); }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      scrollTo({top:event.key === 'Home' ? 0 : document.documentElement.scrollHeight - innerHeight, behavior:'instant'});
      paint();
    }
    // Native keyboard navigation never triggers a delayed automatic scroll.
    direction = 0;
    clearTimeout(idleTimer);
  });
  addEventListener('touchstart', () => { input = 'touch'; touchDown = true; cancelMotion(); }, {passive:true});
  addEventListener('touchend', () => { touchDown = false; clearTimeout(idleTimer); idleTimer = setTimeout(completeReveal, 160); }, {passive:true});
  addEventListener('touchcancel', () => { touchDown = false; cancelMotion(); }, {passive:true});
  addEventListener('pointerdown', () => { input = 'pointer'; if (animating) cancelMotion(); }, {passive:true});
  addEventListener('resize', () => { cancelAnimationFrame(resizeFrame); resizeFrame = requestAnimationFrame(measure); });
  reduce.addEventListener('change', cancelMotion);
  document.querySelectorAll('[data-language]').forEach(button => button.addEventListener('click', measure));
  document.querySelectorAll('a[href]').forEach(link => {
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || !['#work','#about','#main'].includes(url.hash)) return;
    link.addEventListener('click', event => {
      event.preventDefault();
      if (url.hash === '#work') openTab(0, event.detail === 0);
      else {
        const target = document.querySelector(url.hash);
        const y = url.hash === '#main' ? 0 : target.getBoundingClientRect().top + scrollY - document.querySelector('.site-header').offsetHeight;
        moveTo(y, {instant: event.detail === 0});
      }
    });
  });
  measure();
  const initialize = () => {
    measure();
    if (location.hash === '#work') openTab(0, true);
    else if (!location.hash) { scrollTo({top:0,behavior:'instant'}); paint(); }
  };
  if (document.readyState === 'complete') initialize();
  else addEventListener('load', initialize, {once:true});
})();
