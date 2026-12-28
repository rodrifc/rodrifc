import { initShell, bindContactForm } from './shell.js';
import { getEffectiveTheme } from './theme.js';

const LAYER_TAGS = [
  'R 1801 INICIO',
  'R 2710 PERFIL',
  'F 2706 PUBS',
  'C 2409 LAB'
];

function initDotMatrix(canvas, reducedMotion) {
  if (!canvas) return { pulse() {}, setPointer() {} };
  const ctx = canvas.getContext('2d');

  let w = 0;
  let h = 0;
  let dpr = 1;
  let ptrX = 0;
  let ptrY = 0;
  let smoothPtrX = 0;
  let smoothPtrY = 0;

  // Smooth continuous space-cruise speed along Z (serene solo drift)
  const BASE_SPEED = 0.022;
  let currentSpeed = BASE_SPEED;
  let targetSpeed = BASE_SPEED;

  // 3D dot field distributed in normalized space [-1.35..1.35] x [-1.35..1.35] x [0.05..1.0]
  const DOT_COUNT = 260;
  const dots = [];

  function spawnDot(randomZ = false) {
    // Bias slightly away from dead center so peripheral edges feel rich and crisp
    let x = (Math.random() * 2 - 1) * 1.45;
    let y = (Math.random() * 2 - 1) * 1.35;
    if (Math.hypot(x, y) < 0.22) {
      x += x >= 0 ? 0.28 : -0.28;
      y += y >= 0 ? 0.22 : -0.22;
    }
    return {
      x,
      y,
      z: randomZ ? Math.random() * 0.95 + 0.05 : 1.0,
      sizeBias: 0.75 + Math.random() * 0.7,
      accent: Math.random() > 0.62
    };
  }

  for (let i = 0; i < DOT_COUNT; i++) {
    dots.push(spawnDot(true));
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth || window.innerWidth;
    h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize();
  window.addEventListener('resize', resize);

  let lastTs = 0;

  function render(ts) {
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;

    const isDark = getEffectiveTheme() === 'dark';

    // Gently ease speed back to calm constant cruise
    currentSpeed += (targetSpeed - currentSpeed) * 0.05;
    targetSpeed += (BASE_SPEED - targetSpeed) * 0.025;

    smoothPtrX += (ptrX - smoothPtrX) * 0.035;
    smoothPtrY += (ptrY - smoothPtrY) * 0.035;

    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const focal = Math.min(w, h) * 0.62;
    const maxR = Math.hypot(cx, cy);

    const baseRgb = isDark ? '205, 205, 212' : '22, 46, 72';
    const accentRgb = isDark ? '117, 182, 210' : '27, 94, 126';

    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];

      if (!reducedMotion) {
        d.z -= currentSpeed * dt;
        if (d.z <= 0.04) {
          const fresh = spawnDot(false);
          d.x = fresh.x;
          d.y = fresh.y;
          d.z = 1.0;
          d.sizeBias = fresh.sizeBias;
          d.accent = fresh.accent;
        } else if (d.z > 1.02) {
          d.z = 0.06;
        }
      }

      // 3D perspective projection
      const proj = 1 / d.z;
      const sx = cx + (d.x + smoothPtrX * 0.12) * focal * proj * 0.65;
      const sy = cy + (d.y + smoothPtrY * 0.12) * focal * proj * 0.65;

      if (sx < -12 || sx > w + 12 || sy < -12 || sy > h + 12) continue;

      // Peripheral visibility curve: invisible/soft near center, crisp & vivid toward edges
      const distNorm = Math.hypot(sx - cx, sy - cy) / maxR; // 0 at center -> 1 at corners
      const edgeWeight = Math.min(1, Math.max(0, (distNorm - 0.18) / 0.52));
      const smoothEdge = edgeWeight * edgeWeight * (3 - 2 * edgeWeight); // smoothstep

      if (smoothEdge <= 0.01) continue;

      // Depth fade-in from far horizon (z near 1) and gentle growth as approaching camera
      const depthFade = Math.min(1, (1 - d.z) * 2.4);
      const radius = (0.95 + (1 - d.z) * 1.95) * d.sizeBias;
      const alpha = smoothEdge * depthFade * (isDark ? 0.68 : 0.56);

      ctx.fillStyle = `rgba(${d.accent ? accentRgb : baseRgb}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!reducedMotion) {
      requestAnimationFrame(render);
    }
  }

  requestAnimationFrame(render);

  if (reducedMotion) {
    const observer = new MutationObserver(() => requestAnimationFrame(render));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  return {
    pulse(direction) {
      if (reducedMotion) return;
      // Whisper-smooth cruise breeze on layer transition (never abrupt)
      targetSpeed = direction > 0 ? BASE_SPEED * 3.0 : -BASE_SPEED * 1.8;
    },
    setPointer(nx, ny) {
      ptrX = nx;
      ptrY = ny;
    }
  };
}

async function bootstrap() {
  await initShell({ basePath: '', activePage: 'home', hideFooter: true });

  const yearEl = document.getElementById('tm-year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  const arena = document.getElementById('tm-arena');
  const corridor = document.getElementById('tm-corridor');
  const windows = Array.from(document.querySelectorAll('.tm-window[data-layer]'));
  const contactWin = document.getElementById('tm-contact-window');
  const railBtns = Array.from(document.querySelectorAll('[data-layer-btn]'));
  const hudLayer = document.getElementById('tm-hud-layer');
  const prevBtn = document.getElementById('tm-prev');
  const nextBtn = document.getElementById('tm-next');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dotMatrix = initDotMatrix(document.getElementById('tm-dots-canvas'), reducedMotion);

  const boundContact = bindContactForm({
    form: document.getElementById('tm-contact-form'),
    statusEl: document.getElementById('tm-contact-status'),
    submitBtn: document.getElementById('tm-contact-submit'),
    captchaHost: document.getElementById('tm-c-captcha-box')
  });

  let activeIndex = 0;
  let contactOpen = false;
  let wheelLock = false;

  function applyDepthLayout(initial = false) {
    windows.forEach((win, i) => {
      const diff = i - activeIndex;
      const zReadout = win.querySelector('[data-z-readout]');

      if (initial && !reducedMotion) {
        // Start deep inside Z-space for Time Machine arrival sweep
        win.style.transform = `translate3d(0, ${-80 - i * 48}px, ${-980 - i * 240}px) scale(0.76)`;
        win.style.opacity = '0';
        return;
      }

      if (contactOpen) {
        // Push ALL Time Machine cards further back in Z-depth so Contact floats in front
        const depthIdx = Math.max(0, diff);
        if (diff < 0) {
          win.style.transform = `translate3d(0, 120px, 340px) scale(1.14)`;
          win.style.opacity = '0';
          win.style.pointerEvents = 'none';
          win.classList.remove('is-active');
        } else {
          const z = -(390 + depthIdx * 195);
          const y = -(95 + depthIdx * 72);
          const opacity = Math.max(0.10, 0.34 - depthIdx * 0.08);
          win.style.transform = `translate3d(0, ${y}px, ${z}px)`;
          win.style.opacity = String(opacity.toFixed(2));
          win.style.filter = 'blur(1.6px)';
          win.style.pointerEvents = 'none';
          win.style.zIndex = String(14 - depthIdx);
          win.classList.remove('is-active');
        }
        return;
      }

      if (diff < 0) {
        // Passed layers fly forward past the camera and dissolve
        const pass = Math.abs(diff);
        win.style.transform = `translate3d(0, ${pass * 95}px, ${pass * 320}px) scale(${1 + pass * 0.14})`;
        win.style.opacity = '0';
        win.style.filter = 'blur(4px)';
        win.style.pointerEvents = 'none';
        win.style.zIndex = String(40 + i);
        win.classList.remove('is-active');
      } else if (diff === 0) {
        // Current focal terminal window
        win.style.transform = 'translate3d(0, 0px, 0px) scale(1)';
        win.style.opacity = '1';
        win.style.filter = 'none';
        win.style.pointerEvents = 'auto';
        win.style.zIndex = '20';
        win.classList.add('is-active');
        if (zReadout) zReadout.textContent = LAYER_TAGS[i] || '';
      } else {
        // Recessed Time Machine stack visibly ascending into Z-depth behind active window
        const z = -(diff * 210);
        const y = -(diff * 92);
        const opacity = Math.max(0.32, 0.82 - (diff - 1) * 0.22);
        win.style.transform = `translate3d(0, ${y}px, ${z}px)`;
        win.style.opacity = String(opacity.toFixed(2));
        win.style.filter = diff > 1 ? 'blur(0.6px)' : 'none';
        win.style.pointerEvents = 'auto';
        win.style.zIndex = String(20 - diff);
        win.classList.remove('is-active');
        if (zReadout) zReadout.textContent = LAYER_TAGS[i] || '';
      }
    });

    railBtns.forEach((btn, i) => btn.classList.toggle('is-active', !contactOpen && i === activeIndex));
    if (hudLayer) {
      hudLayer.textContent = contactOpen ? 'CANAL DIRECTO · CONTACTO' : (LAYER_TAGS[activeIndex] || '');
    }
  }

  function setContactOpen(open) {
    if (contactOpen === open) return;
    contactOpen = open;
    document.body.classList.toggle('is-contact-open', contactOpen);
    contactWin?.classList.toggle('is-active', contactOpen);
    contactWin?.setAttribute('aria-hidden', String(!contactOpen));
    dotMatrix.pulse(contactOpen ? 1 : -1);
    applyDepthLayout(false);
    if (contactOpen) {
      boundContact.resetView();
      setTimeout(() => document.getElementById('tm-c-name')?.focus(), 140);
    } else if (window.location.search.includes('contacto=')) {
      history.replaceState(null, '', window.location.pathname);
    }
  }

  window.addEventListener('rfc:toggle-home-contact', () => setContactOpen(!contactOpen));
  document.getElementById('tm-contact-close')?.addEventListener('click', () => setContactOpen(false));
  document.getElementById('tm-contact-cancel')?.addEventListener('click', () => setContactOpen(false));

  function goTo(idx) {
    const next = Math.max(0, Math.min(windows.length - 1, idx));
    if (next !== activeIndex) {
      dotMatrix.pulse(next - activeIndex);
      activeIndex = next;
      applyDepthLayout(false);
    }
  }

  // Dramatic Time Machine entrance sweep on load (or open Contact directly if navigated via /?contacto=1)
  const params = new URLSearchParams(window.location.search);
  const openContactOnLoad = params.get('contacto') === '1' || window.location.hash === '#contacto';

  applyDepthLayout(true);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (openContactOnLoad) {
        setContactOpen(true);
      } else {
        applyDepthLayout(false);
      }
    });
  });

  // Click recessed window to bring it into foreground focus
  windows.forEach((win, i) => {
    win.addEventListener('click', (e) => {
      if (e.target.closest('a, button')) return;
      if (i !== activeIndex) goTo(i);
    });
  });

  // Quick jump chips inside root terminal
  document.querySelectorAll('[data-jump]').forEach((chip) => {
    chip.addEventListener('click', () => goTo(Number(chip.dataset.jump)));
  });

  // Right-edge Time Machine rail (clicking a layer while Contact is open closes Contact and jumps there)
  railBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = Number(btn.dataset.layerBtn);
      if (contactOpen) {
        activeIndex = target;
        setContactOpen(false);
      } else {
        goTo(target);
      }
    });
  });

  prevBtn?.addEventListener('click', () => goTo(activeIndex - 1));
  nextBtn?.addEventListener('click', () => goTo(activeIndex + 1));

  // Mouse wheel scrubbing through Z-depth
  arena?.addEventListener(
    'wheel',
    (e) => {
      if (contactOpen) return;
      if (Math.abs(e.deltaY) < 12) return;
      e.preventDefault();
      if (wheelLock) return;
      wheelLock = true;
      goTo(activeIndex + (e.deltaY > 0 ? 1 : -1));
      setTimeout(() => {
        wheelLock = false;
      }, 420);
    },
    { passive: false }
  );

  // Touch swipe scrubbing
  let touchStartY = 0;
  arena?.addEventListener('touchstart', (e) => {
    touchStartY = e.touches[0]?.clientY || 0;
  }, { passive: true });
  arena?.addEventListener('touchend', (e) => {
    if (contactOpen) return;
    const dy = touchStartY - (e.changedTouches[0]?.clientY || 0);
    if (Math.abs(dy) > 42) goTo(activeIndex + (dy > 0 ? 1 : -1));
  }, { passive: true });

  // Keyboard navigation (ArrowUp/Down + Enter + Escape to close Contact)
  document.addEventListener('keydown', (e) => {
    if (contactOpen) {
      if (e.key === 'Escape') setContactOpen(false);
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'PageDown') {
      e.preventDefault();
      goTo(activeIndex + 1);
    } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
      e.preventDefault();
      goTo(activeIndex - 1);
    } else if (e.key === 'Enter' && activeIndex > 0) {
      const href = windows[activeIndex]?.dataset.href;
      if (href) window.location.href = href;
    }
  });

  // Subtle 3D perspective tilt on mouse move
  if (!reducedMotion && arena && corridor) {
    arena.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      corridor.style.transform = `rotateX(${(-ny * 4.5).toFixed(2)}deg) rotateY(${(nx * 5.8).toFixed(2)}deg)`;
      dotMatrix.setPointer(nx, ny);
    });
    arena.addEventListener('pointerleave', () => {
      corridor.style.transform = 'rotateX(0deg) rotateY(0deg)';
      dotMatrix.setPointer(0, 0);
    });
  }
}

bootstrap();
