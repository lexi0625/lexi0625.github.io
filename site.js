const languageButtons = document.querySelectorAll('[data-language]');
function setLanguage(language) {
  const lang = language === 'zh' ? 'zh' : 'en';
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  languageButtons.forEach(button => button.setAttribute('aria-pressed',String(button.dataset.language === lang)));
  document.querySelectorAll('[data-alt-en]').forEach(image => image.alt = image.dataset[lang === 'zh' ? 'altZh' : 'altEn']);
  document.querySelectorAll('[data-label-en]').forEach(link => link.setAttribute('aria-label',link.dataset[lang === 'zh' ? 'labelZh' : 'labelEn']));
  document.querySelectorAll('a[href]').forEach(link => {
    const raw = link.getAttribute('href');
    if (!raw.includes('.html') || raw.startsWith('mailto:')) return;
    const url = new URL(raw,location.href);
    if (url.origin !== location.origin) return;
    url.searchParams.set('lang',lang);
    link.href = url.href;
  });
  const title = document.title.split(' · ')[0];
  if (title === 'Selected work' || title === '精选项目') document.title = `${lang === 'zh' ? '精选项目' : 'Selected work'} · lexi's showroom`;
  if (title === 'All Projects' || title === '全部项目') document.title = `${lang === 'zh' ? '全部项目' : 'All Projects'} · lexi's showroom`;
  try { localStorage.setItem('lexi-language',lang); } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('view');
    url.searchParams.set('lang',lang);
    history.replaceState(null,'',url);
  }
}
setLanguage(document.documentElement.lang === 'zh-CN' ? 'zh' : 'en');
languageButtons.forEach(button => button.addEventListener('click',()=>setLanguage(button.dataset.language)));

const qualitiesMap = document.querySelector('.qualities-map');
if (qualitiesMap && 'IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => {
    qualitiesMap.toggleAttribute('data-in-view', entry.isIntersecting);
  }).observe(qualitiesMap);
}

