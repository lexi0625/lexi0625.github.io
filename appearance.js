(() => {
  const storageKey = 'lexi-appearance';
  const settingsVersion = 2;
  function load(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }
  function store(key, settings) {
    try { localStorage.setItem(key, JSON.stringify(settings)); } catch {}
  }

  const panel = document.querySelector('.appearance-panel');
  if (!panel) return;
  const form = panel.querySelector('form');
  const ranges = [...form.querySelectorAll('input[type="range"]')];
  const colorStops = [...form.querySelectorAll('input[type="color"]')];
  const fields = [...form.elements].filter(field => field.name);
  const get = name => form.elements.namedItem(name);
  const saved = load(storageKey);
  function restore(settings) {
    if (!settings) return;
    fields.forEach(field => {
      const value = settings[field.name];
      if (field.type === 'checkbox' && typeof value === 'boolean') field.checked = value;
      if (field.type === 'range' && typeof value === 'string' && /^\d+$/.test(value)) field.value = value;
      if (field.type === 'color' && typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) field.value = value;
      if (field.tagName === 'SELECT' && [...field.options].some(option => option.value === value)) field.value = value;
    });
  }

  function updateRanges() {
    ranges.forEach(range => {
      const value = `${range.value}${range.dataset.unit}`;
      form.querySelector(`[data-value="${range.name}"]`).textContent = value;
      range.setAttribute('aria-valuetext', value);
    });
  }

  const reader = document.querySelector('.pdf-reader[data-project]');
  if (reader) {
    const project = reader.dataset.project;
    const key = `lexi-gradient-${project}`;
    const angle = get('gradient-angle');
    const opacity = get('gradient-opacity');
    if (saved?.version === settingsVersion) {
      const cardAngle = saved[`angle-${project}`];
      const cardOpacity = saved['card-opacity'];
      if (typeof cardAngle === 'string' && /^\d+$/.test(cardAngle)) angle.defaultValue = cardAngle;
      if (typeof cardOpacity === 'string' && /^\d+$/.test(cardOpacity)) opacity.defaultValue = cardOpacity;
      // Use the browser-clamped values as the reset defaults.
      angle.defaultValue = angle.value;
      opacity.defaultValue = opacity.value;
    }

    // The color inputs use hex values while the card palette uses OKLCH.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d', {willReadFrequently: true});
    const style = getComputedStyle(document.body);
    colorStops.forEach(field => {
      if (!context) {
        field.defaultValue = field.value;
        return;
      }
      context.fillStyle = style.getPropertyValue(`--${field.name}`).trim();
      context.fillRect(0,0,1,1);
      const rgb = context.getImageData(0,0,1,1).data.slice(0,3);
      field.defaultValue = `#${Array.from(rgb, value => value.toString(16).padStart(2,'0')).join('')}`;
    });
    restore(load(key));

    function applyGradient() {
      updateRanges();
      const bodyStyle = document.body.style;
      bodyStyle.setProperty('--sheet-angle', `${angle.value}deg`);
      bodyStyle.setProperty('--card-opacity', `${opacity.value}%`);
      colorStops.forEach(field => {
        const property = `--${field.name}`;
        if (field.value === field.defaultValue) bodyStyle.removeProperty(property);
        else bodyStyle.setProperty(property, field.value);
      });
    }
    function saveGradient() {
      const overrides = fields.filter(field => field.value !== field.defaultValue);
      store(key, Object.fromEntries(overrides.map(field => [field.name, field.value])));
    }
    form.addEventListener('input', applyGradient);
    form.addEventListener('change', saveGradient);
    form.addEventListener('reset', () => requestAnimationFrame(() => { applyGradient(); saveGradient(); }));
    applyGradient();
    return;
  }

  const sheets = [...document.querySelectorAll('.project-sheet')];
  const paletteSelect = get('ink-palette');
  const previewButton = form.querySelector('.ink-preview');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const updateLabels = () => {
    const zh = document.documentElement.lang === 'zh-CN';
    paletteSelect.querySelector('[value="all"]').textContent = zh ? '全部卡片配色' : 'All card colors';
    paletteSelect.querySelector('[value="custom"]').textContent = zh ? '自定义渐变' : 'Custom gradient';
  };

  function apply(preview = false) {
    updateRanges();
    document.body.style.setProperty('--card-opacity', `${get('card-opacity').value}%`);
    document.body.style.setProperty('--card-blur', `${get('card-blur').value}px`);
    sheets.forEach(sheet => sheet.style.setProperty('--sheet-angle', `${get(`angle-${sheet.id}`).value}deg`));
    document.dispatchEvent(new CustomEvent('appearance:previews', {detail:get('card-previews').checked}));
    const colors = colorStops.map(stop => stop.value);
    const angle = get('ink-angle').valueAsNumber;
    previewButton.disabled = !get('ink-enabled').checked || !get('ink-strength').valueAsNumber || reducedMotion.matches;
    panel.style.setProperty('--preview-gradient', `linear-gradient(${angle}deg, ${colors.join(', ')})`);
    document.dispatchEvent(new CustomEvent('appearance:ink', {detail: {
      enabled: get('ink-enabled').checked,
      strength: get('ink-strength').valueAsNumber / 100,
      radius: get('ink-radius').valueAsNumber,
      bleed: get('ink-bleed').valueAsNumber / 100,
      palette: paletteSelect.value,
      colors,
      angle,
      preview,
    }}));
  }

  function save() {
    const settings = Object.fromEntries(fields.map(field => [field.name, field.type === 'checkbox' ? field.checked : field.value]));
    store(storageKey, {...settings, version:settingsVersion});
  }

  if (saved?.version === settingsVersion) restore(saved);

  form.addEventListener('input', event => {
    if (colorStops.includes(event.target) || event.target.name === 'ink-angle') paletteSelect.value = 'custom';
    apply(event.target.name.startsWith('ink-'));
  });
  form.addEventListener('change', save);
  form.addEventListener('reset', () => {
    // The form restores its defaults after the reset event returns.
    requestAnimationFrame(() => { apply(true); save(); });
  });
  previewButton.addEventListener('click', () => {
    if (matchMedia('(max-width: 800px)').matches) panel.hidePopover();
    if (scrollY > 0) scrollTo({top:0, behavior:'instant'});
    apply(true);
  });
  reducedMotion.addEventListener('change', () => apply());
  new MutationObserver(updateLabels).observe(document.documentElement, {attributes:true, attributeFilter:['lang']});
  updateLabels();
  apply();
  if (saved?.version !== settingsVersion) save();
})();
