# Daylight background and project card

[Live example](https://zhongxinle.work/components/) · [MIT license](LICENSE)

Both components work on static sites with plain HTML, CSS, and JavaScript. Put the files in your site’s assets directory and adjust the relative paths in your HTML. The [live example source](index.html) includes all the markup for both components. The source portfolio builds that markup with [optional JavaScript templates](markup.mjs).

## Daylight

Load `daylight.css` and load `daylight.js` with `defer`. Copy the decorative `.daylight` element and its children from the example, then place them inside a section marked `data-daylight-host`. Mark the hero area with `data-daylight-hero` and an optional header directly above it with `data-daylight-header`. Without a hero marker, the effect covers the host.

The effect sits behind your content. Use a pale background on the host to get a result close to the example. It follows the pointer, rests off screen, and stays still when reduced motion is on. To offer a pause toggle, add a button with `data-daylight-toggle`, `aria-pressed="false"`, and `hidden`. The CSS fallback appears without JavaScript.

## Project card

Load `project-card.css`. Copy the `.project-sheet` article from the example and replace its heading, story, and image sources. Give each image alt text. Keep `.gallery-media` for an image that should fit its proportions. Add `.gallery-media-fill` for a photo that should fill the frame. PNG alpha is preserved. Load `card-gallery.js` with `defer` to cycle through multiple images. The gallery pauses off screen, during keyboard focus or hover, and under reduced motion.

Set these custom properties on the card or a containing element to change its appearance.

| Property | Purpose |
| --- | --- |
| `--sheet-start`, `--sheet-middle`, `--sheet-end` | Gradient colors |
| `--sheet-angle`, `--sheet-midpoint` | Gradient direction and middle stop |
| `--card-opacity`, `--card-blur` | Glass tint and background blur |
| `--sheet-radius`, `--sheet-padding` | Card corners and horizontal padding |

The standalone card sits in normal page flow. The showroom’s pinned stack and scroll gestures are part of its homepage layout.

## Add a project to Lexi’s showroom

In the editable portfolio, put the images under `lexi-showroom/src/assets/` and add an entry to `lexi-showroom/project-cards.mjs`. Array order sets display order. This example links to an existing case study.

```js
{
  slug: 'new-project',
  name: 'New Project',
  href: 'https://example.com/new-project',
  theme: 'new-project',
  angle: 135,
  colors: { start: '#bdc9bc', middle: '#d5ddd3', end: '#eeece2' },
  title: { en: 'New Project', zh: '新项目' },
  practice: { en: 'Interaction design', zh: '交互设计' },
  focus: { en: 'Prototyping', zh: '原型设计' },
  question: { en: 'What can we simplify?', zh: '怎样让流程更简单？' },
  summary: { en: 'A short description of the project.', zh: '一句话介绍项目。' },
  subtitle: { en: 'Interaction design', zh: '交互设计' },
  tags: { en: ['Prototyping'], zh: ['原型设计'] },
  slides: [
    { file: 'new-project/cover.png', width: 1200, height: 900, en: 'Product prototype', zh: '产品原型' },
  ],
}
```

Add more `slides` entries for a rotating image deck. Each slide uses the original image dimensions. The optional `fill`, `focus`, and `crop: { left, top, width, height }` fields control how it fits. The MIT license covers the files in this component kit. Portfolio images and case studies have their own rights.

For a portrait slide with a plain backdrop, `extendEdges: 16` stretches the outer 16 image pixels into the side margins. The centered image retains its proportions.

Use `fitFrame: true` to size an individual deck card to the image or its defined crop. Use `backdrop: 'studio'` for a neutral gray background behind a transparent render.
