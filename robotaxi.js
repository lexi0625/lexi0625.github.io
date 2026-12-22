(() => {
  const page = document.querySelector('.robotaxi-page');
  const nav = page?.querySelector('.rt-chapter-nav');
  if (!nav) return;
  const timeline = page.querySelector('robotaxi-timeline');
  const caseContent = page.querySelector('.rt-case');

  const row = nav.querySelector('ol');
  const links = [...row.querySelectorAll('a[href^="#"]')];
  const linkById = new Map(links.map(link => [link.hash.slice(1), link]));
  const sections = [...page.querySelectorAll('[data-rt-section]')];
  const subnavs = [...nav.querySelectorAll('[data-rt-subnav]')];
  const mobile = matchMedia('(max-width: 850px)');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  let current = '';
  let timelineFontSize;

  for (const section of sections) section.tabIndex = -1;

  function updateSection() {
    frame = 0;
    const navHeight = mobile.matches ? nav.offsetHeight : 0;
    const readingLine = navHeight + Math.min(100, innerHeight * .15);
    let id = sections[0].id;

    for (const section of sections) {
      if (section.getBoundingClientRect().top <= readingLine) id = section.id;
      else break;
    }
    if (id === current) return;

    current = id;
    const active = linkById.get(id);
    const activeParent = active.closest('[data-rt-subnav]')?.dataset.rtSubnav || id;
    for (const link of links) {
      if (link === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
      link.toggleAttribute('data-current-chapter', link.hash === '#' + activeParent);
    }
    for (const subnav of subnavs) subnav.toggleAttribute('data-active', subnav.dataset.rtSubnav === activeParent);
    if (mobile.matches) {
      const room = row.getBoundingClientRect();
      const rect = active.getBoundingClientRect();
      if (rect.right > room.right) row.scrollLeft += rect.right - room.right;
      if (rect.left < room.left) row.scrollLeft += rect.left - room.left;
    }
  }

  function queueUpdate() {
    if (!frame) frame = requestAnimationFrame(updateSection);
  }

  function fitTimeline() {
    if (!timeline?.configure || !caseContent) return;
    const labelScale = 1.2;
    const fontSize = parseFloat(getComputedStyle(caseContent).fontSize) / labelScale;
    if (timelineFontSize === fontSize) return;
    timelineFontSize = fontSize;
    timeline.configure({
      height: 350, gap: 205, labelOffset: 66, markerSize: 34,
      focusRadius: 225, lensRadius: 190, nodeScale: 1.4, lineSpread: 280,
      stageWidth: 184, labelWidth: 144, labelScale, fontSize
    });
  }

  function measure() {
    const language = document.documentElement.lang === 'zh-CN' ? 'zh' : 'en';
    if (timeline && timeline.lang !== language) timeline.lang = language;
    fitTimeline();
    page.style.setProperty('--rt-mobile-nav', (mobile.matches ? nav.offsetHeight : 0) + 'px');
    queueUpdate();
  }

  function scrollMenu(event) {
    if (!mobile.matches || !event.cancelable || event.ctrlKey || event.shiftKey) return;
    const mode = event.deltaMode;
    if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;

    const unit = mode === 1 ? 16 : mode === 2 ? row.clientWidth : 1;
    const limit = Math.max(0, row.scrollWidth - row.clientWidth);
    const currentLeft = row.scrollLeft;
    const nextLeft = Math.max(0, Math.min(limit, currentLeft + event.deltaY * unit));
    // At either end, give the wheel back to the page.
    if (Math.abs(nextLeft - currentLeft) < .5) return;

    event.preventDefault();
    row.scrollLeft = nextLeft;
  }

  page.classList.add('rt-nav-ready');
  if (timeline) customElements.whenDefined('robotaxi-timeline').then(fitTimeline);
  updateSection();
  measure();
  nav.addEventListener('wheel', scrollMenu, {passive:false});
  addEventListener('scroll', queueUpdate, {passive:true});
  addEventListener('resize', measure);
  addEventListener('hashchange', queueUpdate);
  document.querySelectorAll('[data-language]').forEach(button => button.addEventListener('click', measure));
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
  }

  if (!('IntersectionObserver' in window) || !Element.prototype.animate) return;

  // Animate only the first entry. Without JS or with reduced motion, all content
  // stays visible. Focused sections and direct link targets also appear immediately.
  const reveals = [...page.querySelectorAll('[data-reveal]')];
  const running = new Map();
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const target = entry.target;
      observer.unobserve(target);
      if (reduceMotion.matches || target.matches(':focus-within') || target.closest(':target')) continue;
      const animation = target.animate(
        [{opacity:.12, transform:'translateY(16px)'}, {opacity:1, transform:'translateY(0)'}],
        {duration:380, easing:'cubic-bezier(.22, 1, .36, 1)'}
      );
      running.set(target, animation);
      const clear = () => running.delete(target);
      animation.onfinish = clear;
      animation.oncancel = clear;
    }
  }, {threshold:.08});
  reveals.forEach(element => {
    if (element.getBoundingClientRect().top >= innerHeight) observer.observe(element);
  });
  page.addEventListener('focusin', event => {
    const item = event.target.closest('[data-reveal]');
    if (item) {
      observer.unobserve(item);
      running.get(item)?.cancel();
    }
  });
  reduceMotion.addEventListener('change', () => {
    if (reduceMotion.matches) for (const animation of running.values()) animation.cancel();
  });
})();
