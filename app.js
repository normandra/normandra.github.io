import { initBackgroundCats } from './cats.js?v=16';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

document.addEventListener('DOMContentLoaded', () => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  initBackgroundCats($('#cat-stage'));

  const themeBtn = $('#theme-btn');
  const syncThemeBtn = () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    if (themeBtn) {
      themeBtn.textContent = dark ? '☀' : '☾';
      themeBtn.setAttribute('aria-pressed', String(dark));
    }
  };
  syncThemeBtn();
  themeBtn?.addEventListener('click', (e) => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    if (e.isTrusted) localStorage.setItem('nm_theme', next);
    syncThemeBtn();
  });

  if (!reduceMotion && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('is-visible');
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.08 });
    $$('.reveal').forEach((el) => io.observe(el));
  } else {
    $$('.reveal').forEach((el) => el.classList.add('is-visible'));
  }

  const scrollLine = $('#scroll-line');
  const careerTimeline = $('#career-timeline');
  const careerFill = $('#career-line-fill');
  let scrollRaf = 0;
  function updateScroll() {
    scrollRaf = 0;
    const maxY = document.documentElement.scrollHeight - window.innerHeight;
    const p = maxY > 0 ? Math.min(1, Math.max(0, window.scrollY / maxY)) : 0;
    if (scrollLine) scrollLine.style.transform = `scaleX(${p.toFixed(4)})`;
    if (careerTimeline && careerFill) {
      const r = careerTimeline.getBoundingClientRect();
      const start = window.innerHeight * 0.72;
      const fill = Math.min(1, Math.max(0, (start - r.top) / Math.max(1, r.height)));
      careerFill.style.transform = `scaleY(${fill.toFixed(4)})`;
    }
  }
  window.addEventListener('scroll', () => { if (!scrollRaf) scrollRaf = requestAnimationFrame(updateScroll); }, { passive: true });
  updateScroll();

  let copyTimer = 0;
  $$('[data-copy-email]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const email = 'mahendra.norman@gmail.com';
      let ok = false;
      try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(email); ok = true; } } catch { ok = false; }
      if (!ok) {
        const ta = document.createElement('textarea');
        ta.value = email;
        ta.style.cssText = 'position:fixed;opacity:0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        ta.remove();
      }
      const msg = ok ? 'Copied' : email;
      $$('.copy-note').forEach((n) => { n.textContent = msg; });
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => { $$('.copy-note').forEach((n) => { n.textContent = ''; }); }, 2400);
    });
  });
});
