import { createStage3D } from './stage3d.js';

const SCENES = {
  hero: { label: '3D STAGE · GEODESIC ORBIT', accent1: '#4f8cff', accent2: '#22d3ee' },
  google: { label: '3D STAGE · AGENT SEARCH VECTOR FIELD', accent1: '#4285f4', accent2: '#34a853' },
  zalando: { label: '3D STAGE · DISTRIBUTED PAYMENTS MESH', accent1: '#ff6900', accent2: '#fbbf24' },
  erganto: { label: '3D STAGE · GRAPH OPTIMIZATION TOPOLOGY', accent1: '#a78bfa', accent2: '#f472b6' },
  dcaiti: { label: '3D STAGE · VISION PROJECTION FRUSTUM', accent1: '#10b981', accent2: '#06b6d4' },
  tuberlin: { label: '3D STAGE · 4D HYPERCUBE PROJECTION', accent1: '#f43f5e', accent2: '#38bdf8' },
  projects: { label: '3D STAGE · ARCHITECTURAL PRISM', accent1: '#22d3ee', accent2: '#fb7185' },
};

const FRET_VOICINGS = {
  Cm7: { title: 'ii · Cm7 Drop 2 (pos 8)', notes: [[92, 38, '5'], [146, 54, 'R', 1], [92, 70, 'b7'], [146, 86, 'b3']] },
  F7: { title: 'V · F7 Shell + 9 (pos 7)', notes: [[146, 38, 'R', 1], [92, 54, '3'], [146, 70, 'b7'], [200, 86, '9']] },
  Bbmaj7: { title: 'I · Bbmaj7 Drop 2 (pos 6)', notes: [[92, 38, 'R', 1], [146, 54, '5'], [92, 70, '7'], [146, 86, '3']] },
};

const CHAPTERS = [
  { id: 'overview', hud: '01 / OVERVIEW', scene: 'hero' },
  { id: 'career', hud: '02 / CAREER', scene: 'google' },
  { id: 'live-projects', hud: '03 / LIVE PAGES', scene: 'projects' },
  { id: 'github-lab', hud: '04 / GITHUB LAB', scene: 'erganto' },
  { id: 'connect', hud: '05 / CONNECT', scene: 'hero' },
];

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

document.addEventListener('DOMContentLoaded', () => {
  const stage3d = createStage3D($('#stage3d'));
  const hudChapter = $('#hud-chapter');
  const hudStageLabel = $('#hud-stage-label');
  const panelStageLabel = $('#panel-stage-label');
  const progressFill = $('#progress-fill');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let activeSceneKey = 'hero';
  let activeChapterId = 'overview';
  let activeCareerId = 'google';
  let careerOrder = 'desc';

  function applyScene(sceneKey, a1 = null, a2 = null) {
    const cfg = SCENES[sceneKey] || SCENES.hero;
    activeSceneKey = sceneKey;
    const c1 = a1 || cfg.accent1, c2 = a2 || cfg.accent2;
    document.documentElement.style.setProperty('--accent', c1);
    document.documentElement.style.setProperty('--accent-2', c2);
    stage3d.setScene(sceneKey);
    stage3d.setAccent(c1, c2);
    if (hudStageLabel) hudStageLabel.textContent = cfg.label;
    if (panelStageLabel) panelStageLabel.textContent = cfg.label;
    $$('.scene-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.scene === sceneKey));
  }

  $$('.scene-btn').forEach((b) => b.addEventListener('click', () => applyScene(b.dataset.scene)));

  // Act 0 ("The Last Boring Slide" 2014 Template Shatter)
  const overlay = $('#act0-overlay');
  let introActive = false, autoTimer = 0, cleanupTimer = 0;

  function dismissIntro(shatter = true) {
    if (!overlay || !introActive) return;
    introActive = false;
    clearTimeout(autoTimer);
    clearTimeout(cleanupTimer);
    sessionStorage.setItem('nm_intro_seen', '1');
    if (shatter && !reduceMotion) {
      stage3d.triggerShatter();
      overlay.classList.add('is-shattering');
      cleanupTimer = setTimeout(() => {
        overlay.classList.add('is-hidden');
        overlay.classList.remove('is-shattering');
        overlay.setAttribute('aria-hidden', 'true');
      }, 480);
    } else {
      overlay.classList.add('is-hidden');
      overlay.classList.remove('is-shattering');
      overlay.setAttribute('aria-hidden', 'true');
    }
  }

  function startIntro(force = false) {
    if (!overlay) return;
    const skip = sessionStorage.getItem('nm_intro_seen') === '1' || reduceMotion || (window.location.hash && window.location.hash.length > 1);
    if (!force && skip) {
      overlay.classList.add('is-hidden');
      overlay.setAttribute('aria-hidden', 'true');
      return;
    }
    clearTimeout(autoTimer);
    clearTimeout(cleanupTimer);
    introActive = true;
    overlay.classList.remove('is-hidden', 'is-shattering');
    overlay.setAttribute('aria-hidden', 'false');
    const barFill = overlay.querySelector('.act0-slide-bar-fill');
    if (barFill) { barFill.style.animation = 'none'; void barFill.offsetWidth; barFill.style.animation = ''; }
    autoTimer = setTimeout(() => dismissIntro(true), 1050);
  }

  if (overlay) {
    $('#act0-skip')?.addEventListener('click', (e) => { e.stopPropagation(); dismissIntro(true); });
    overlay.addEventListener('click', () => dismissIntro(true));
    overlay.addEventListener('wheel', () => dismissIntro(true), { passive: true });
    overlay.addEventListener('touchstart', () => dismissIntro(true), { passive: true });
  }
  ['#replay-intro-btn', '#footer-replay-btn'].forEach((id) => {
    $(id)?.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      applyScene('hero');
      startIntro(true);
    });
  });
  startIntro(false);

  // Career Progression Controls
  const ribbon = $('#trajectory-ribbon');
  const careerList = $('#career-list');
  const orderBtn = $('#career-order-btn');

  function activateCareer(id, syncStage = true) {
    activeCareerId = id;
    $$('.career-card').forEach((c) => c.classList.toggle('is-active', c.dataset.careerId === id));
    $$('.ribbon-stop').forEach((s) => s.classList.toggle('is-active', s.dataset.careerId === id));
    if (syncStage && SCENES[id]) applyScene(id);
  }

  $$('.ribbon-stop', ribbon || document).forEach((stop) => {
    stop.addEventListener('click', () => {
      const id = stop.dataset.careerId;
      activateCareer(id, true);
      careerList?.querySelector(`.career-card[data-career-id="${id}"]`)?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    });
  });

  $$('.career-card', careerList || document).forEach((card) => {
    card.addEventListener('mouseenter', () => activateCareer(card.dataset.careerId, activeChapterId === 'career'));
    card.addEventListener('click', () => activateCareer(card.dataset.careerId, true));
  });

  orderBtn?.addEventListener('click', () => {
    if (!careerList || !ribbon) return;
    careerOrder = careerOrder === 'desc' ? 'asc' : 'desc';
    const cmp = (a, b) => (careerOrder === 'desc' ? Number(a.dataset.order) - Number(b.dataset.order) : Number(b.dataset.order) - Number(a.dataset.order));
    $$('.career-card', careerList).sort(cmp).forEach((c) => careerList.appendChild(c));
    $$('.ribbon-stop', ribbon).sort(cmp).forEach((s) => ribbon.appendChild(s));
    orderBtn.textContent = careerOrder === 'desc' ? 'Order: Latest First ⇅' : 'Order: 2016 → Present ⇅';
    orderBtn.setAttribute('aria-pressed', String(careerOrder === 'asc'));
  });

  // Scroll & Chapter Sync
  function setActiveChapter(id) {
    if (activeChapterId === id) return;
    activeChapterId = id;
    const ch = CHAPTERS.find((c) => c.id === id);
    if (!ch) return;
    if (hudChapter) hudChapter.textContent = ch.hud;
    $$('.hud-link').forEach((el) => el.classList.toggle('is-active', el.dataset.chapter === id));
    $$('.rail-pip').forEach((el) => el.classList.toggle('is-active', el.dataset.chapter === id));
    applyScene(id === 'career' ? activeCareerId || 'google' : ch.scene);
  }

  function jumpToChapter(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    setActiveChapter(id);
  }

  $$('.rail-pip').forEach((p) => p.addEventListener('click', () => jumpToChapter(p.dataset.chapter)));

  let lastY = window.scrollY, scrollRaf = 0;
  function updateOnScroll() {
    scrollRaf = 0;
    const maxY = document.documentElement.scrollHeight - window.innerHeight;
    if (progressFill) progressFill.style.width = `${(maxY > 0 ? Math.min(100, Math.max(0, (window.scrollY / maxY) * 100)) : 0).toFixed(2)}%`;
    stage3d.setScrollVelocity(window.scrollY - lastY);
    lastY = window.scrollY;

    const anchorY = window.innerHeight * 0.38;
    const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 48;
    let matched = atBottom ? CHAPTERS[CHAPTERS.length - 1].id : CHAPTERS[0].id;
    if (!atBottom) {
      for (const ch of CHAPTERS) {
        const el = document.getElementById(ch.id);
        if (el && el.getBoundingClientRect().top <= anchorY) matched = ch.id;
      }
    }
    setActiveChapter(matched);

    if (matched === 'career' && careerList) {
      let bestId = activeCareerId, bestDist = Infinity;
      $$('.career-card', careerList).forEach((card) => {
        const r = card.getBoundingClientRect();
        const d = Math.abs(r.top + r.height * 0.5 - window.innerHeight * 0.45);
        if (d < bestDist) { bestDist = d; bestId = card.dataset.careerId; }
      });
      if (bestId !== activeCareerId) activateCareer(bestId, true);
    }
  }

  window.addEventListener('scroll', () => { if (!scrollRaf) scrollRaf = requestAnimationFrame(updateOnScroll); }, { passive: true });
  updateOnScroll();

  document.addEventListener('keydown', (e) => {
    if (introActive && (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); dismissIntro(true); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = e.target?.tagName;
    if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(tag) || e.target?.isContentEditable) return;
    const idx = CHAPTERS.findIndex((c) => c.id === activeChapterId);
    if (e.key === 'j' || e.key === 'J') jumpToChapter(CHAPTERS[Math.min(CHAPTERS.length - 1, Math.max(0, idx + 1))].id);
    else if (e.key === 'k' || e.key === 'K') jumpToChapter(CHAPTERS[Math.max(0, idx - 1)].id);
    else if (e.key >= '1' && e.key <= '5') jumpToChapter(CHAPTERS[Number(e.key) - 1].id);
  });

  // Project Hover Accent + Interactive FretLab Chord Voicing Switcher
  $$('.project-card[data-accent1]').forEach((card) => {
    card.addEventListener('mouseenter', () => stage3d.setAccent(card.dataset.accent1, card.dataset.accent2));
    card.addEventListener('mouseleave', () => {
      const base = SCENES[activeSceneKey] || SCENES.hero;
      stage3d.setAccent(base.accent1, base.accent2);
    });
  });

  const fretDots = $('#fret-voicing-dots'), fretLabel = $('#fret-chord-label');
  $$('.fret-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      const chord = FRET_VOICINGS[pill.dataset.chord];
      if (!chord || !fretDots) return;
      if (fretLabel) fretLabel.textContent = chord.title;
      const ns = 'http://www.w3.org/2000/svg';
      fretDots.replaceChildren(...chord.notes.map(([cx, cy, role, isRoot]) => {
        const g = document.createElementNS(ns, 'g');
        const c = document.createElementNS(ns, 'circle');
        c.setAttribute('cx', cx); c.setAttribute('cy', cy); c.setAttribute('r', '9');
        c.setAttribute('fill', isRoot ? '#d94826' : '#22d3ee');
        c.setAttribute('stroke', '#07090f'); c.setAttribute('stroke-width', '1.8');
        const t = document.createElementNS(ns, 'text');
        t.setAttribute('x', cx); t.setAttribute('y', cy + 3.2); t.setAttribute('text-anchor', 'middle');
        t.setAttribute('fill', isRoot ? '#ffffff' : '#050811'); t.setAttribute('font-size', '8.5');
        t.setAttribute('font-family', 'JetBrains Mono, monospace'); t.setAttribute('font-weight', '700');
        t.textContent = role;
        g.append(c, t);
        return g;
      }));
      $$('.fret-pill').forEach((p) => p.classList.toggle('is-active', p === pill));
    });
  });

  // GitHub Lab Filter
  const filterPills = $$('.filter-pill');
  filterPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      const f = pill.dataset.filter;
      filterPills.forEach((p) => { p.classList.toggle('is-active', p === pill); p.setAttribute('aria-pressed', String(p === pill)); });
      $$('.lab-card[data-category]').forEach((c) => c.classList.toggle('is-hidden', f !== 'all' && c.dataset.category !== f));
    });
  });

  // Copy Email + Performance Telemetry
  const copyFeedback = $('#copy-feedback');
  let copyTimer = 0;
  $('#copy-email-btn')?.addEventListener('click', async () => {
    const email = 'mahendra.norman@gmail.com';
    let ok = false;
    try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(email); ok = true; } } catch { ok = false; }
    if (!ok) {
      const ta = document.createElement('textarea');
      ta.value = email; ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove();
    }
    if (copyFeedback) {
      copyFeedback.textContent = ok ? 'Copied!' : email;
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => { copyFeedback.textContent = ''; }, 2200);
    }
  });

  const perfEl = $('#perf-telemetry');
  const reportPerf = () => {
    if (!perfEl) return;
    const nav = performance.getEntriesByType?.('navigation')?.[0];
    const ms = nav && nav.domContentLoadedEventEnd > 0 ? Math.round(nav.domContentLoadedEventEnd) : Math.round(performance.now());
    perfEl.textContent = `DOM ready in ${Math.max(1, ms)}ms · 0 frameworks · vanilla ES + Canvas 3D`;
  };
  document.readyState === 'complete' ? reportPerf() : window.addEventListener('load', () => setTimeout(reportPerf, 0), { once: true });
});
