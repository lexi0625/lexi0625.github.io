(() => {
  const map = document.querySelector('.project-directory .qualities-map');
  if (!map) return;

  const choices = [...map.querySelectorAll('.qualities-option')];
  const pause = map.querySelector('.qualities-pause');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const observesVisibility = 'IntersectionObserver' in window;
  let activeIndex = 0;
  let activeProject;
  let nextSelection;

  function selectQuality(index) {
    const choice = choices[index];
    choice.checked = true;
    activeIndex = index;

    const project = document.getElementById(choice.getAttribute('aria-controls'));
    if (project === activeProject) return;
    activeProject?.removeAttribute('aria-current');
    project?.setAttribute('aria-current', 'true');
    activeProject = project;
  }

  function scheduleNext() {
    clearTimeout(nextSelection);
    if (pause.checked || reducedMotion.matches || document.hidden || map.matches(':has(:focus-visible)')) return;
    if (observesVisibility && !map.hasAttribute('data-in-view')) return;

    nextSelection = setTimeout(() => {
      selectQuality((activeIndex + 1) % choices.length);
      scheduleNext();
    }, 8000);
  }

  function handleSelection(event) {
    const index = choices.indexOf(event.target);
    if (index === -1) return;

    map.setAttribute('data-show-evidence', '');
    selectQuality(index);
    scheduleNext();
  }

  map.setAttribute('data-cycle-ready', '');
  selectQuality(0);
  scheduleNext();

  map.addEventListener('click', handleSelection);
  map.addEventListener('change', handleSelection);
  map.addEventListener('focusin', scheduleNext);
  map.addEventListener('focusout', () => queueMicrotask(scheduleNext));
  pause.addEventListener('change', scheduleNext);
  document.addEventListener('visibilitychange', scheduleNext);
  reducedMotion.addEventListener('change', scheduleNext);
  new MutationObserver(scheduleNext).observe(map, { attributeFilter: ['data-in-view'] });
})();
