(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;

  document.querySelectorAll('[data-gallery]').forEach(gallery => {
    const slides = [...gallery.querySelectorAll('.gallery-slide')];
    if (slides.length < 2) return;
    let current = 0;
    let next = 1;
    let visible = false;
    let hovered = false;
    let loading = false;
    let timer = 0;

    function canPlay() {
      const open = !gallery.closest('.project-stack') || !root.classList.contains('deck-ready') || gallery.hasAttribute('data-gallery-open');
      return visible && open && !document.hidden && !reducedMotion.matches && !hovered && !gallery.contains(document.activeElement);
    }

    function schedule() {
      clearTimeout(timer);
      if (!loading && canPlay()) timer = setTimeout(advance, 4600);
    }

    async function advance() {
      if (!canPlay()) return;
      const destination = next;
      const slide = slides[destination];
      const image = slide.querySelector('img');
      loading = true;
      image.loading = 'eager';
      try {
        await image.decode();
        if (canPlay()) {
          slides[current].removeAttribute('data-current');
          slides[current].setAttribute('aria-hidden', 'true');
          slide.setAttribute('data-current', '');
          slide.removeAttribute('aria-hidden');
          current = destination;
          next = (destination + 1) % slides.length;
          slides.forEach((card, index) => {
            const layer = (index - current + slides.length) % slides.length;
            if (layer < 3) card.dataset.layer = layer;
            else card.removeAttribute('data-layer');
          });
        }
      } catch {
        // Skip unreadable files while keeping the current image visible.
        next = (destination + 1) % slides.length;
      } finally {
        loading = false;
        schedule();
      }
    }

    gallery.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse') return;
      hovered = true;
      schedule();
    });
    gallery.addEventListener('pointerleave', () => { hovered = false; schedule(); });
    gallery.addEventListener('focusin', schedule);
    gallery.addEventListener('focusout', () => queueMicrotask(schedule));
    document.addEventListener('visibilitychange', schedule);
    reducedMotion.addEventListener('change', schedule);
    const observer = new MutationObserver(schedule);
    observer.observe(gallery, {attributes:true, attributeFilter:['data-gallery-open']});
    observer.observe(root, {attributes:true, attributeFilter:['class']});
    new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= .55;
      schedule();
    }, {threshold:.55}).observe(gallery);
  });
})();
