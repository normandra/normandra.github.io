const STATUS_NOTES = [
  'finally updated after ~12 years',
  'formerly "unfinished site / lazy dev"',
  'somewhere over the rainbow (poland)',
  'still no working contact form, sorry',
  'ok you can stop clicking this now',
  'seriously, scroll down',
];

const CAREER_COPY = {
  minimal: {
    google: 'Software Engineer',
    zalando: 'Software Engineer — Payments & Payment Integration',
    erganto: 'Co-Founder & Software Developer — Graph Optimization',
    dcaiti: 'Student Software Engineer — Real-time Computer Vision on Android',
    tuberlin: 'B.Sc. Computer Science',
  },
  honest: {
    google: 'Software Engineer. Mostly still locating the best snacks.',
    zalando: 'Made sure people could pay for shoes without checkout catching fire.',
    erganto: 'Co-founded a startup to do "some graph optimization" (actual quote from my LinkedIn).',
    dcaiti: 'Convinced Android phones to see things in real time while surviving university.',
    tuberlin: 'Learned enough Computer Science to get a degree and eventually build a Pac-Man clone.',
  },
  linkedin: {
    google: 'Humbled & thrilled to announce I am synergizing next-gen scale paradigms. Thoughts? ♻️',
    zalando: 'Spearheaded hyper-resilient European commerce monetization journeys at web-scale.',
    erganto: 'Disrupted legacy graph topologies as a 0→1 visionary founder.',
    dcaiti: 'Pioneered edge-native mobile perception pipelines before AI was even cool.',
    tuberlin: 'Architected foundational algorithmic thinking. Here’s what Mensa coffee taught me about B2B SaaS.',
  },
};

const COPY_NOTES = [
  'Copied',
  'Copied again',
  'Still in your clipboard',
  'Ok you really want to email me',
];

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

document.addEventListener('DOMContentLoaded', () => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Theme Toggle
  const themeBtn = $('#theme-btn');
  const syncThemeBtn = () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    if (themeBtn) {
      themeBtn.textContent = dark ? '☀' : '☾';
      themeBtn.setAttribute('aria-pressed', String(dark));
    }
  };
  syncThemeBtn();
  themeBtn?.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('nm_theme', next);
    syncThemeBtn();
  });

  // Hero status note cycle
  let statusIdx = 0;
  const statusBtn = $('#status-btn');
  statusBtn?.addEventListener('click', () => {
    statusIdx = (statusIdx + 1) % STATUS_NOTES.length;
    statusBtn.textContent = STATUS_NOTES[statusIdx];
  });

  // Career tone switcher
  const toneBtns = $$('.tone-btn');
  toneBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tone = btn.dataset.tone;
      const lines = CAREER_COPY[tone];
      if (!lines) return;
      toneBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      $$('.career-desc[data-role]').forEach((el) => {
        const text = lines[el.dataset.role];
        if (!text) return;
        el.classList.add('is-fading');
        setTimeout(() => {
          el.textContent = text;
          el.classList.remove('is-fading');
        }, reduceMotion ? 0 : 120);
      });
    });
  });

  // Gentle scroll reveal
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

  // Top scroll line + vertical career timeline fill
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

  // FretLab Web Audio gentle Cmaj9 chord pluck (only runs when clicked)
  let audioCtx = null;
  $('#pluck-btn')?.addEventListener('click', () => {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const notes = [130.81, 196.0, 246.94, 293.66, 329.63]; // C3 G3 B3 D4 E4
    const now = audioCtx.currentTime;
    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.0001, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.08, now + i * 0.055 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.055 + 0.9);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.95);
    });
  });

  // Email copy with escalating humor
  let copyCount = 0;
  let copyTimer = 0;
  $$('[data-copy-email]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const email = 'mahendra.norman@gmail.com';
      let ok = false;
      try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(email); ok = true; } } catch { ok = false; }
      if (!ok) {
        const ta = document.createElement('textarea');
        ta.value = email; ta.style.cssText = 'position:fixed;opacity:0';
        document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove();
      }
      const msg = ok ? COPY_NOTES[Math.min(copyCount, COPY_NOTES.length - 1)] : email;
      copyCount += 1;
      $$('.copy-note').forEach((n) => { n.textContent = msg; });
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => { $$('.copy-note').forEach((n) => { n.textContent = ''; }); }, 2400);
    });
  });

  // "do not press" Mochi Shiba + zero-gravity Easter egg
  const dnpBtn = $('#dnp-btn');
  const mochiPeek = $('#mochi-peek');
  const mochiBubble = $('#mochi-bubble');
  let dnpState = 0;
  let hideTimer = 0;

  dnpBtn?.addEventListener('click', () => {
    clearTimeout(hideTimer);
    if (dnpState === 0) {
      dnpState = 1;
      dnpBtn.textContent = 'i said do not press';
      if (mochiBubble) mochiBubble.textContent = 'woof. stop.';
      mochiPeek?.setAttribute('aria-hidden', 'false');
      mochiPeek?.classList.add('is-shown');
    } else if (dnpState === 1) {
      dnpState = 2;
      dnpBtn.textContent = 'fix gravity';
      if (mochiBubble) mochiBubble.textContent = 'happy now?';
      mochiPeek?.setAttribute('aria-hidden', 'false');
      mochiPeek?.classList.add('is-shown');
      document.body.classList.add('zero-g');
    } else {
      dnpState = 0;
      dnpBtn.textContent = 'do not press';
      document.body.classList.remove('zero-g');
      if (mochiBubble) mochiBubble.textContent = 'thank you.';
      hideTimer = setTimeout(() => {
        mochiPeek?.classList.remove('is-shown');
        mochiPeek?.setAttribute('aria-hidden', 'true');
      }, 900);
    }
  });
});
