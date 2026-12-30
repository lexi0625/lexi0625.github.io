const escape = value => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');

export function renderDaylight() {
  return `<div class="daylight" aria-hidden="true">
    <div class="daylight-field">
      <div class="daylight-projection">
        <div class="daylight-patches"></div>
        <div class="daylight-strips"><span></span><span></span><span></span></div>
        <div class="daylight-dapples"><span></span><span></span><span></span><span></span></div>
      </div>
    </div>
    <canvas class="daylight-canvas"></canvas>
  </div>`;
}

export function renderProjectCard({ id, className = '', style = '', heading, story, media, footer = '' }) {
  return `<article class="project-sheet${className ? ` ${escape(className)}` : ''}" id="${escape(id)}"${style ? ` style="${escape(style)}"` : ''}>
    <div class="sheet-surface">
      <div class="sheet-heading">${heading}</div>
      <div class="sheet-content" id="project-body-${escape(id)}">
        <div class="sheet-story">${story}</div>
        ${media}
      </div>
      ${footer}
    </div>
  </article>`;
}

function renderImage({ src, alt, altZh, width, height }, eager) {
  const size = width && height ? ` width="${width}" height="${height}"` : '';
  const labels = altZh ? ` data-alt-en="${escape(alt)}" data-alt-zh="${escape(altZh)}"` : '';
  return `<img src="${escape(src)}" alt="${escape(alt)}"${size}${labels} decoding="async" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'}>`;
}

function renderMedia(slide, className, eager) {
  const frame = slide.crop ?? slide;
  const shape = [className];
  const styles = [`--media-ratio:${frame.width / frame.height}`];
  if (slide.fill) shape.push('gallery-media-fill');
  if (slide.focus) styles.push(`--media-focus:${slide.focus}`);
  const edge = slide.extendEdges;
  if (className === 'gallery-media' && !slide.fill && !slide.crop &&
      Number.isInteger(edge) && edge > 0 && edge * 2 < slide.width) {
    shape.push('gallery-media-extended');
    styles.push(
      `border-image-source:url(${JSON.stringify(slide.src)})`,
      `--media-edge-slice:${edge}`,
      `--media-center-ratio:${(slide.width - edge * 2) / slide.height}`,
    );
  }
  if (slide.crop) {
    const { left, top, width, height } = slide.crop;
    shape.push('gallery-media-cropped');
    styles.push(
      `--source-width:${100 * slide.width / width}%`,
      `--source-height:${100 * slide.height / height}%`,
      `--source-left:${-100 * left / width}%`,
      `--source-top:${-100 * top / height}%`,
    );
  }
  return `<div class="${shape.join(' ')}" style="${escape(styles.join('; '))}">${renderImage(slide, eager)}</div>`;
}

function renderSlide(slide, index, eager) {
  const layer = index < 3 ? ` data-layer="${index}"` : '';
  const backdrop = slide.backdrop === 'studio' ? ' gallery-backdrop-studio' : '';
  const fitted = slide.fitFrame ? ' gallery-slide-fitted' : '';
  const frame = slide.crop ?? slide;
  const size = slide.fitFrame ? ` style="--slide-ratio:${frame.width / frame.height}"` : '';
  return `<div class="gallery-slide${backdrop}${fitted}"${size}${layer}${index ? ' aria-hidden="true"' : ' data-current'}>
    ${renderMedia(slide, 'gallery-media', eager && index === 0)}
  </div>`;
}

export function renderProjectGallery(slides, { href, label = '', labelZh, eager = false } = {}) {
  if (!slides.length) return '';
  const first = slides[0];
  const single = slides.length === 1;
  const artwork = single
    ? renderMedia(first, 'single-card-image', eager)
    : `<div class="gallery-frame">${slides.map((slide, index) => renderSlide(slide, index, eager)).join('')}</div>`;
  const media = `<div class="project-art gallery-art">${artwork}</div>`;
  const labels = labelZh ? ` data-label-en="${escape(label)}" data-label-zh="${escape(labelZh)}"` : '';
  const cover = href
    ? `<a class="cover-link" href="${escape(href)}" aria-label="${escape(label || first.alt)}"${labels}>${media}</a>`
    : `<div class="cover-link">${media}</div>`;
  return `<div class="card-gallery"${single ? '' : ' data-gallery'}>${cover}</div>`;
}
