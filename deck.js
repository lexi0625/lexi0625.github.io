// A native scroll-driven deck. Only click/idle completion owns a short animation;
// any new wheel, touch, key, or pointer input can interrupt it at its live position.
(() => {
  const experience = document.querySelector('.home-experience');
  if (!experience) return;
  const root = document.documentElement;
  const header = document.querySelector('.site-header');
  const stage = experience.querySelector('.home-stage');
  const stack = experience.querySelector('.project-stack');
  const intro = experience.querySelector('.welcome-intro');
  const workCue = experience.querySelector('.welcome-bottom');
  const panel = document.querySelector('.appearance-panel');
  const sheets = [...experience.querySelectorAll('.project-sheet')];
  if (!sheets.length) return;
  const buttons = sheets.map(sheet => sheet.querySelector('.tab-open'));
  const contents = sheets.map(sheet => sheet.querySelector('.sheet-content'));
  const galleries = sheets.map(sheet => sheet.querySelector('[data-gallery]'));
  const springs = sheets.map(() => ({top:0, velocity:0}));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const mouse = matchMedia('(hover: hover) and (pointer: fine)');
  const status = document.createElement('p');
  status.className = 'deck-status';
  status.setAttribute('aria-live', 'polite');
  experience.append(status);
  history.scrollRestoration = 'manual';
  let height = 0, step = 0, travel = 0, dwell = 0, start = 0, flow = false;
  let headroom = 0, footroom = 0;
  let openingOffset = 0;
  let previewTop = 0, previewIndex = -1, nextPreview = 0;
  let previewTimer = 0, previewUntil = 0, lastPaint = 0;
  let previewsEnabled = true, hasPreviewed = false, hoveredSheet = null;
  let paintFrame = 0, motionFrame = 0, idleTimer = 0, resizeFrame = 0;
  let animating = false, pauseUntil = 0, lastY = scrollY, direction = 0;
  let lastAnnouncement = -1, lastStop = -1, touchDown = false;
  let input = 'pointer';
  const hoverTimers = new Map();
  const clamp = value => Math.max(0, Math.min(1, value));
  function progress() {
    const distance = Math.max(0, scrollY - start);
    const segment = travel + dwell;
    const completed = Math.floor(distance / segment);
    return completed + clamp((distance - completed * segment) / travel);
  }
  // Reserve a little native scroll distance at each fully open card, including on touch.
  const positionAt = p => start + p * travel + Math.max(0, Math.ceil(p) - 1) * dwell;
  const clearHovers = () => {
    hoverTimers.forEach(clearTimeout);
    hoverTimers.clear();
    sheets.forEach(sheet => sheet.removeAttribute('data-hover'));
  };

  function requestPaint() {
    if (paintFrame) return;
    paintFrame = requestAnimationFrame(now => {
      paintFrame = 0;
      paint(now);
    });
  }

  function setPreview(index, now) {
    if (previewIndex === index) return;
    previewIndex = index;
    previewUntil = now + 860;
  }

  function syncPreviews(p, now) {
    const atOpening = !flow && p < .005 && !animating && !touchDown && !document.hidden;
    const blocked = !previewsEnabled || reduce.matches || !atOpening ||
      stack.contains(document.activeElement) || workCue.contains(document.activeElement) || panel?.matches(':popover-open');
    if (blocked || hoveredSheet) {
      clearTimeout(previewTimer);
      previewTimer = 0;
      if (blocked) setPreview(-1, now);
      return;
    }
    if (previewTimer) return;
    const delay = previewIndex >= 0 ? 3600 : hasPreviewed ? 980 : 1900;
    previewTimer = setTimeout(() => {
      previewTimer = 0;
      const now = performance.now();
      if (previewIndex >= 0) setPreview(-1, now);
      else {
        setPreview(nextPreview, now);
        nextPreview = (nextPreview + 1) % sheets.length;
        hasPreviewed = true;
      }
      requestPaint();
    }, delay);
  }

  // Solve the damped spring over elapsed time so its feel is independent of refresh rate.
  function springTo(state, target, dt, previewMotion) {
    const decay = previewMotion ? 8.5 : 20;
    const wave = previewMotion ? 6 : 11;
    const offset = state.top - target;
    const sine = Math.sin(wave * dt);
    const cosine = Math.cos(wave * dt);
    const falloff = Math.exp(-decay * dt);
    const phase = (state.velocity + decay * offset) / wave;
    const displacement = offset * cosine + phase * sine;
    state.top = target + falloff * displacement;
    state.velocity = falloff * (wave * (phase * cosine - offset * sine) - decay * displacement);
    if (Math.abs(state.top - target) < .15 && Math.abs(state.velocity) < 2) {
      state.top = target;
      state.velocity = 0;
      return false;
    }
    return true;
  }

  function paint(now = performance.now(), instant = false) {
    if (flow) return;
    const p = progress();
    const dt = Math.max(0, Math.min(now - lastPaint, 32)) / 1000;
    lastPaint = Math.max(lastPaint, now);
    syncPreviews(p, now);
    const previewMotion = now < previewUntil || previewIndex >= 0;
    let moving = false;
    let visiblePeek = false;
    root.classList.toggle('deck-opening', p < .005);
    root.classList.toggle('deck-showing-work', p >= .9);
    root.classList.toggle('deck-finished', p >= sheets.length - .002);
    if (p >= .005) clearHovers();
    sheets.forEach((sheet, i) => {
      const reveal = clamp(p - i);
      // As the first card opens, let the waiting cards settle back to the bottom.
      const rest = height - footroom - (sheets.length - i) * step - openingOffset * (1 - clamp(p));
      const docked = headroom + i * step;
      const peeking = previewIndex === i;
      const top = peeking ? Math.min(rest, previewTop + i * 8) : rest + (docked - rest) * reveal;
      const state = springs[i];
      if (instant || reduce.matches) {
        state.top = top;
        state.velocity = 0;
      } else {
        if (!previewMotion) state.top = Math.max(top - 14, Math.min(top + 14, state.top));
        moving = springTo(state, top, dt, previewMotion) || moving;
      }
      sheet.style.transform = `translate3d(0,${Math.max(docked - 6, state.top).toFixed(3)}px,0)`;
      const covered = i < sheets.length - 1 ? clamp(p - i - 1) : 0;
      const expanded = reveal >= .995 && covered < .005;
      sheet.toggleAttribute('data-expanded', expanded);
      galleries[i]?.toggleAttribute('data-gallery-open', reveal >= .98 && covered < .12);
      sheet.toggleAttribute('data-covered', covered > .97);
      sheet.toggleAttribute('data-resting', reveal < .03);
      const previewVisible = peeking || (p < .005 && state.top < rest - 14);
      sheet.toggleAttribute('data-preview', previewVisible);
      visiblePeek ||= previewVisible;
      if (buttons[i].getAttribute('aria-expanded') !== String(expanded)) buttons[i].setAttribute('aria-expanded', String(expanded));
      contents[i].inert = reveal < .03 || covered > .97;
    });
    root.classList.toggle('deck-preview-active', visiblePeek);
    const full = Math.round(p);
    if (Math.abs(p - full) < .005 && full !== lastAnnouncement) {
      lastAnnouncement = full;
      status.textContent = full > 0 && full <= sheets.length
        ? `${buttons[full - 1].textContent.trim()}, ${full} / ${sheets.length}` : '';
    }
    if (moving) requestPaint();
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
    pauseUntil = reduce.matches ? 0 : performance.now() + (index === sheets.length ? 480 : 340);
  }

  function moveTo(target, {instant = false, boundary = 0} = {}) {
    cancelMotion();
    clearHovers();
    const from = scrollY;
    if (instant || reduce.matches || Math.abs(from - target) < 1) {
      scrollTo({top: target, behavior: 'instant'});
      paint(performance.now(), true);
      if (boundary) settle(boundary);
      return;
    }
    const duration = Math.min(720, Math.max(465, Math.abs(target - from) * .88));
    const began = performance.now();
    animating = true;
    function tick(now) {
      const t = clamp((now - began) / duration);
      const eased = (1 - (1 + 6.5 * t) * Math.exp(-6.5 * t)) / (1 - 7.5 * Math.exp(-6.5));
      scrollTo({top: from + (target - from) * eased, behavior: 'instant'});
      paint(now);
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
      const y = sheets[index].getBoundingClientRect().top + scrollY;
      moveTo(y, {instant});
    } else moveTo(positionAt(index + 1), {instant, boundary: index + 1});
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
    if (!flow && lastStop > 0 && scrollY < positionAt(lastStop) - 40) lastStop = -1;
    lastY = scrollY;
    if (!animating) {
      requestPaint();
      clearTimeout(idleTimer);
      idleTimer = setTimeout(completeReveal, 160);
    }
  }

  function measure() {
    cancelMotion();
    const wasFlow = flow;
    const oldProgress = travel ? progress() : 0;
    const headerHeight = header.getBoundingClientRect().height;
    const compact = innerWidth <= 720;
    height = innerHeight;
    const available = height - headerHeight;
    const tabStep = Math.min(72, Math.max(57, available * .073));
    const extraCardsNeedFlow = sheets.length > 3 && available - (sheets.length - 1) * tabStep < (compact ? 410 : 340);
    flow = available < (compact ? 550 : 460) || extraCardsNeedFlow;
    root.style.setProperty('--deck-header', `${headerHeight}px`);
    root.classList.toggle('deck-flow', flow);
    root.classList.toggle('deck-ready', !flow);
    root.classList.remove('deck-opening', 'deck-preview-active', 'deck-showing-work', 'deck-finished');
    if (flow) {
      syncPreviews(0, performance.now());
      sheets.forEach((sheet, i) => {
        sheet.style.transform = '';
        sheet.removeAttribute('data-covered');
        sheet.removeAttribute('data-resting');
        sheet.removeAttribute('data-preview');
        contents[i].inert = false;
        buttons[i].setAttribute('aria-expanded', 'true');
      });
      return;
    }
    const deckStyle = getComputedStyle(experience);
    headroom = parseFloat(deckStyle.getPropertyValue('--deck-headroom'));
    footroom = parseFloat(deckStyle.getPropertyValue('--deck-footroom'));
    step = tabStep;
    const desiredLift = compact ? Math.min(105, height * .11) : Math.min(218, height * .21);
    const lift = Math.min(desiredLift, Math.max(0, available - footroom - sheets.length * step - (compact ? 252 : 230)));
    openingOffset = headerHeight + lift;
    travel = Math.max(360, height * .82);
    dwell = reduce.matches ? 0 : Math.min(68, Math.max(34, height * .065));
    root.style.setProperty('--opening-offset', `${openingOffset}px`);
    root.style.setProperty('--stage-height', `${height}px`);
    root.style.setProperty('--tab-height', `${step * 2}px`);
    root.style.setProperty('--tab-step', `${step}px`);
    root.style.setProperty('--deck-travel', `${positionAt(sheets.length) - start + height * .14}px`);
    start = experience.getBoundingClientRect().top + scrollY - headerHeight;
    const introBottom = intro.getBoundingClientRect().bottom - stage.getBoundingClientRect().top;
    previewTop = Math.max(introBottom + 26, height * .30 - headerHeight);
    // Keep the open project when a desktop viewport or language changes.
    if (!wasFlow && oldProgress > 0 && oldProgress <= sheets.length) scrollTo({top: positionAt(oldProgress), behavior: 'instant'});
    paint(performance.now(), true);
  }

  sheets.forEach((sheet, i) => {
    sheet.querySelector('.sheet-heading').addEventListener('click', event => {
      if (!event.target.closest('a')) openTab(i, event.detail === 0);
    });
    sheet.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse' || !mouse.matches || !root.classList.contains('deck-opening')) return;
      hoverTimers.set(sheet, setTimeout(() => { sheet.setAttribute('data-hover',''); hoverTimers.delete(sheet); }, 80));
    });
    sheet.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse' || hoveredSheet === sheet) return;
      hoveredSheet = sheet;
      requestPaint();
    }, {passive:true});
    sheet.addEventListener('pointerleave', () => {
      if (hoveredSheet === sheet) {
        hoveredSheet = null;
        requestPaint();
      }
      clearTimeout(hoverTimers.get(sheet));
      hoverTimers.delete(sheet);
      sheet.removeAttribute('data-hover');
    });
  });
  addEventListener('scroll', onScroll, {passive:true});
  addEventListener('wheel', event => {
    if (event.ctrlKey || !event.deltaY || flow || event.target.closest('.appearance-panel')) return;
    input = 'wheel';
    // An explicit new gesture always interrupts a programmed opening.
    if (animating) cancelMotion();
    clearTimeout(idleTimer);
    if (event.deltaY < 0) { pauseUntil = 0; return; }
    if (performance.now() < pauseUntil && event.cancelable) {
      event.preventDefault();
      const current = springs[lastStop - 1];
      if (current) current.velocity = Math.max(-75, current.velocity - Math.min(event.deltaY * .9, 52));
      requestPaint();
      return;
    }
    const next = Math.floor(progress() + .002) + 1;
    const boundary = positionAt(next);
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
    if (event.target.closest('.appearance-panel, input, textarea, select, [contenteditable="true"]')) return;
    if (['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(event.key)) { input = 'keyboard'; cancelMotion(); }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      scrollTo({top:event.key === 'Home' ? 0 : document.documentElement.scrollHeight - innerHeight, behavior:'instant'});
      paint(performance.now(), true);
    }
    // Native keyboard navigation never triggers a delayed automatic scroll.
    direction = 0;
    clearTimeout(idleTimer);
  });
  addEventListener('touchstart', () => { input = 'touch'; touchDown = true; cancelMotion(); requestPaint(); }, {passive:true});
  addEventListener('touchend', () => { touchDown = false; clearTimeout(idleTimer); idleTimer = setTimeout(completeReveal, 160); requestPaint(); }, {passive:true});
  addEventListener('touchcancel', () => { touchDown = false; cancelMotion(); requestPaint(); }, {passive:true});
  addEventListener('pointerdown', () => { input = 'pointer'; if (animating) cancelMotion(); }, {passive:true});
  addEventListener('resize', () => { cancelAnimationFrame(resizeFrame); resizeFrame = requestAnimationFrame(measure); });
  reduce.addEventListener('change', measure);
  panel?.addEventListener('toggle', requestPaint);
  experience.addEventListener('focusin', requestPaint);
  experience.addEventListener('focusout', requestPaint);
  document.addEventListener('visibilitychange', requestPaint);
  document.addEventListener('appearance:previews', event => {
    previewsEnabled = event.detail;
    requestPaint();
  });
  document.querySelectorAll('[data-language]').forEach(button => button.addEventListener('click', measure));
  document.querySelectorAll('a[href]').forEach(link => {
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || !['#work','#about','#main'].includes(url.hash)) return;
    link.addEventListener('click', event => {
      event.preventDefault();
      if (url.hash === '#work') {
        const keyboard = event.detail === 0;
        openTab(0, keyboard);
        if (keyboard) buttons[0].focus({preventScroll:true});
      } else {
        const target = document.querySelector(url.hash);
        const y = url.hash === '#main' ? 0 : target.getBoundingClientRect().top + scrollY;
        moveTo(y, {instant: event.detail === 0});
      }
    });
  });
  measure();
  const initialize = () => {
    measure();
    const projectIndex = location.hash === '#work' ? 0 : sheets.findIndex(sheet => location.hash === `#${sheet.id}`);
    if (projectIndex >= 0) openTab(projectIndex, true);
    else if (!location.hash) { scrollTo({top:0,behavior:'instant'}); paint(performance.now(), true); }
  };
  if (document.readyState === 'complete') initialize();
  else addEventListener('load', initialize, {once:true});
})();
