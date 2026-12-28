import { initShell } from './shell.js';

// UX-balanced pagination:
// Page 1 shows 15 items (1 Lead + 2 large chronological -> Continuous Carousel -> 12 compact 3-col = 4 full rows)
// Pages 2+ show 15 compact 3-col items (5 full rows of 3)
const PAGE_1_SIZE = 15;
const PAGE_N_SIZE = 15;

let allPosts = [];
let currentFilter = 'all';
let currentYear = 'all';
let searchTerm = '';
let currentPage = 1;
let savedScrollY = 0;
let pushedReaderHistory = false;

// Continuous smooth marquee carousel state
const marquee = {
  offset: 0,
  halfWidth: 0,
  speed: 28, // px per second — calm, continuous glide
  currentSpeed: 28,
  paused: false,
  nudgeVelocity: 0,
  rafId: null,
  lastTs: 0
};

function resolveMediaPath(path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path) || path.startsWith('data:') || path.startsWith('/') || path.startsWith('../')) {
    return path;
  }
  return `../${path}`;
}

function getPostYear(post) {
  const m = String(post.date || '').match(/^(\d{4})/);
  return m ? m[1] : '';
}

function parseDateScore(dateStr) {
  const s = String(dateStr || '').trim();
  const m = s.match(/^(\d{4})(?:[-/.](\d{1,2}))?(?:[-/.](\d{1,2}))?/);
  if (!m) return 0;
  const year = Number(m[1]);
  const month = m[2] ? Math.min(12, Math.max(1, Number(m[2]))) : 0;
  const day = m[3] ? Math.min(31, Math.max(1, Number(m[3]))) : 0;
  return year * 10000 + month * 100 + day;
}

function moveFilterIndicator() {
  const dock = document.getElementById('pub-filters');
  const indicator = document.getElementById('pub-filter-indicator');
  const active = dock?.querySelector('.pub-filter-tab.is-active');
  if (!dock || !indicator || !active) return;

  const dockRect = dock.getBoundingClientRect();
  const btnRect = active.getBoundingClientRect();
  if (Math.abs(btnRect.top - dockRect.top) > 20) {
    indicator.style.opacity = '0';
    return;
  }
  indicator.style.opacity = '1';
  indicator.style.width = `${btnRect.width}px`;
  indicator.style.transform = `translateX(${btnRect.left - dockRect.left - dock.clientLeft}px)`;
}

/* ==========================================================================
   CONTINUOUS SMOOTH DISCOVERY CAROUSEL (Seamless Infinite rAF Glide)
   ========================================================================== */

function pickDiverseRandomBatch(count = 8) {
  const pool = [...allPosts].sort(() => Math.random() - 0.5);
  const chosen = [];
  const usedFormats = new Set();
  const usedYears = new Set();

  for (const p of pool) {
    if (chosen.length >= count) break;
    const yr = getPostYear(p);
    if (!usedFormats.has(p.format) || !usedYears.has(yr)) {
      chosen.push(p);
      usedFormats.add(p.format);
      usedYears.add(yr);
    }
  }
  for (const p of pool) {
    if (chosen.length >= count) break;
    if (!chosen.includes(p)) chosen.push(p);
  }
  return chosen;
}

function createDiscoveryCard(post) {
  const thumb = post.heroImage ? resolveMediaPath(post.heroImage) : '';
  const yr = getPostYear(post);
  const isExt = Boolean(post.externalUrl);

  const card = document.createElement('article');
  card.className = 'disc-card is-visible';
  card.tabIndex = 0;
  card.innerHTML = `
    <div class="disc-card__media">
      ${thumb ? `<img src="${thumb}" alt="${post.title}" loading="lazy">` : ''}
      ${yr ? `<span class="disc-card__year">${yr}</span>` : ''}
    </div>
    <div class="disc-card__body">
      <span class="disc-card__meta">${post.formatLabel || 'Artículo'} ${isExt ? '· ↗' : ''}</span>
      <h3 class="disc-card__title">${post.title}</h3>
    </div>
  `;

  const activate = () => openPostItem(post);
  card.addEventListener('click', activate);
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      activate();
    }
  });
  return card;
}

function renderDiscoveryCarousel() {
  const track = document.getElementById('disc-track');
  if (!track || !allPosts.length) return;

  const batch = pickDiverseRandomBatch(8);
  track.innerHTML = '';

  // Render batch twice back-to-back for seamless infinite continuous loop
  [...batch, ...batch].forEach((post) => {
    track.appendChild(createDiscoveryCard(post));
  });

  marquee.offset = 0;
  track.style.transform = 'translate3d(0, 0, 0)';

  requestAnimationFrame(() => {
    // Exact half-track width including half the gap so wrap is 100% invisible
    marquee.halfWidth = track.scrollWidth / 2;
  });
}

function startMarqueeLoop() {
  const track = document.getElementById('disc-track');
  const wrap = document.getElementById('disc-wrap');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!track || !wrap) return;

  function tick(ts) {
    const dt = marquee.lastTs ? Math.min(0.05, (ts - marquee.lastTs) / 1000) : 0.016;
    marquee.lastTs = ts;

    const readerOpen = document.getElementById('reader-panel')?.classList.contains('is-open');
    const discoveryHidden = document.getElementById('pub-discovery')?.style.display === 'none';

    if (!readerOpen && !discoveryHidden && marquee.halfWidth > 0) {
      const targetSpd = reducedMotion || marquee.paused ? 0 : marquee.speed;
      // Smooth inertia ease when pausing on hover or resuming
      marquee.currentSpeed += (targetSpd - marquee.currentSpeed) * 0.08;
      marquee.nudgeVelocity *= 0.9;

      marquee.offset += (marquee.currentSpeed + marquee.nudgeVelocity) * dt;

      if (marquee.offset >= marquee.halfWidth) {
        marquee.offset -= marquee.halfWidth;
      } else if (marquee.offset < 0) {
        marquee.offset += marquee.halfWidth;
      }

      track.style.transform = `translate3d(${-marquee.offset.toFixed(2)}px, 0, 0)`;
    }

    marquee.rafId = requestAnimationFrame(tick);
  }

  wrap.addEventListener('mouseenter', () => { marquee.paused = true; });
  wrap.addEventListener('mouseleave', () => { marquee.paused = false; });
  wrap.addEventListener('focusin', () => { marquee.paused = true; });
  wrap.addEventListener('focusout', () => { marquee.paused = false; });

  document.getElementById('disc-prev')?.addEventListener('click', () => {
    marquee.nudgeVelocity -= 520;
  });
  document.getElementById('disc-next')?.addEventListener('click', () => {
    marquee.nudgeVelocity += 520;
  });
  document.getElementById('disc-shuffle')?.addEventListener('click', () => {
    renderDiscoveryCarousel();
  });

  window.addEventListener('resize', () => {
    if (track.scrollWidth) marquee.halfWidth = track.scrollWidth / 2;
  });

  marquee.rafId = requestAnimationFrame(tick);
}

/* ==========================================================================
   YEAR SELECTOR + PAGINATED ARCHIVE (Top 3 -> Carousel -> Chronological Rest)
   ========================================================================== */

function populateYearSelector() {
  const sel = document.getElementById('pub-year-select');
  if (!sel) return;
  const counts = {};
  allPosts.forEach((p) => {
    const y = getPostYear(p);
    if (y) counts[y] = (counts[y] || 0) + 1;
  });
  const years = Object.keys(counts).sort((a, b) => Number(b) - Number(a));
  sel.innerHTML =
    `<option value="all">Todos los años (${allPosts.length})</option>` +
    years.map((y) => `<option value="${y}">${y} (${counts[y]})</option>`).join('');
}

function getFilteredPosts() {
  return allPosts.filter((p) => {
    if (currentFilter !== 'all' && p.format !== currentFilter) return false;
    if (currentYear !== 'all' && getPostYear(p) !== currentYear) return false;
    if (searchTerm) {
      const hay = `${p.title || ''} ${p.excerpt || ''} ${p.date || ''} ${(p.tags || []).join(' ')}`.toLowerCase();
      if (!hay.includes(searchTerm)) return false;
    }
    return true;
  });
}

function getPageWindow(totalItems, page) {
  if (totalItems <= PAGE_1_SIZE) {
    return { start: 0, end: totalItems, totalPages: 1 };
  }
  const restCount = totalItems - PAGE_1_SIZE;
  const totalPages = 1 + Math.ceil(restCount / PAGE_N_SIZE);
  const clamped = Math.max(1, Math.min(page, totalPages));
  if (clamped === 1) {
    return { start: 0, end: PAGE_1_SIZE, totalPages };
  }
  const start = PAGE_1_SIZE + (clamped - 2) * PAGE_N_SIZE;
  const end = Math.min(totalItems, start + PAGE_N_SIZE);
  return { start, end, totalPages };
}

function createPostCard(post, { isLead = false, compact = false, delayIdx = 0, reducedMotion = false } = {}) {
  const isExternal = Boolean(post.externalUrl);
  const thumb = post.heroImage ? resolveMediaPath(post.heroImage) : '';
  const visibleTags = compact ? (post.tags || []).slice(0, 2) : (post.tags || []);

  const card = document.createElement('article');
  card.className = `pub-card ${isLead ? 'pub-card--lead' : ''} ${thumb ? 'has-thumb' : ''}`;
  card.tabIndex = 0;

  const thumbHtml = thumb
    ? `<div class="pub-card__thumb"><img src="${thumb}" alt="${post.title}" loading="lazy"></div>`
    : '';

  const contentHtml = `
    <div class="pub-card__content">
      <div class="pub-card__meta">
        <span class="pub-entry__badge">${post.formatLabel || 'Artículo'}</span>
        <span>·</span>
        <span>${post.date || ''}</span>
        ${!compact && post.readingTime ? `<span>·</span><span>${post.readingTime}</span>` : ''}
      </div>
      <h2 class="pub-card__title">${post.title}</h2>
      ${post.excerpt ? `<p class="pub-card__excerpt">${post.excerpt}</p>` : ''}
      <div class="pub-card__foot">
        <div class="pub-entry__tags">
          ${visibleTags.map((tg) => `<span class="pub-tag">${tg}</span>`).join('')}
        </div>
        <span class="pub-card__cta">
          <span>${isExternal ? 'Abrir enlace' : 'Ver'}</span>
          <span class="pub-card__arrow" aria-hidden="true">${isExternal ? '↗' : '→'}</span>
        </span>
      </div>
    </div>
  `;

  card.innerHTML = isLead ? `${contentHtml}${thumbHtml}` : `${thumbHtml}${contentHtml}`;

  if (!reducedMotion) {
    card.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(1)}px`);
      card.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(1)}px`);
    });
  }

  const activate = () => openPostItem(post);
  card.addEventListener('click', activate);
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      activate();
    }
  });

  if (reducedMotion) {
    card.classList.add('is-visible');
  } else {
    setTimeout(() => requestAnimationFrame(() => card.classList.add('is-visible')), 25 + delayIdx * 40);
  }

  return card;
}

function renderPagination(totalItems, start, end, totalPages) {
  const nav = document.getElementById('pub-pagination');
  if (!nav) return;

  if (totalItems === 0 || totalPages <= 1) {
    nav.style.display = 'none';
    return;
  }
  nav.style.display = 'flex';

  const pages = [];
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1) {
      pages.push(p);
    } else if (pages[pages.length - 1] !== '...') {
      pages.push('...');
    }
  }

  nav.innerHTML = `
    <span class="pub-pagination__info">Mostrando ${start + 1}–${end} de ${totalItems} · Página ${currentPage} / ${totalPages}</span>
    <div class="pub-pagination__btns">
      <button type="button" class="pub-page-btn" data-page="${currentPage - 1}" ${currentPage === 1 ? 'disabled' : ''}>← Anterior</button>
      ${pages
        .map((p) =>
          p === '...'
            ? `<span class="mono" style="padding:0 0.35rem; color:var(--pub-muted);">…</span>`
            : `<button type="button" class="pub-page-btn ${p === currentPage ? 'is-active' : ''}" data-page="${p}">${p}</button>`
        )
        .join('')}
      <button type="button" class="pub-page-btn" data-page="${currentPage + 1}" ${currentPage === totalPages ? 'disabled' : ''}>Siguiente página →</button>
    </div>
  `;

  nav.querySelectorAll('[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = Number(btn.dataset.page);
      if (target < 1 || target > totalPages || target === currentPage) return;
      currentPage = target;
      renderGrid();
      document.querySelector('.pub-controls-row')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

function renderEmptyAllegory(topHost, restHost, discoveryEl, countEl) {
  const controlsRow = document.querySelector('.pub-controls-row');
  if (controlsRow) controlsRow.style.display = 'none';
  if (discoveryEl) discoveryEl.style.display = 'none';
  if (countEl) countEl.textContent = '';
  restHost.innerHTML = '';

  topHost.innerHTML = `
    <div class="pub-allegory" role="status">
      <div class="pub-allegory__art" aria-hidden="true">
        <svg viewBox="0 0 260 170" fill="none" xmlns="http://www.w3.org/2000/svg">
          <!-- Soft orbital desk halo -->
          <ellipse cx="130" cy="144" rx="88" ry="11" fill="currentColor" opacity="0.06"/>
          <!-- Background drifting sheet -->
          <g class="pub-alg-sheet-back">
            <rect x="64" y="28" width="84" height="104" rx="7" transform="rotate(-7 64 28)" fill="var(--bg-elevated)" stroke="currentColor" stroke-opacity="0.22" stroke-width="1.3"/>
            <line x1="78" y1="50" x2="124" y2="44" stroke="currentColor" stroke-opacity="0.2" stroke-width="1.5" stroke-linecap="round"/>
            <line x1="80" y1="64" x2="118" y2="59" stroke="currentColor" stroke-opacity="0.14" stroke-width="1.5" stroke-linecap="round"/>
          </g>
          <!-- Foreground manuscript sheet -->
          <g class="pub-alg-sheet-front">
            <rect x="92" y="26" width="96" height="114" rx="8" fill="var(--bg-elevated)" stroke="var(--accent)" stroke-opacity="0.55" stroke-width="1.5"/>
            <line x1="108" y1="48" x2="150" y2="48" stroke="var(--accent)" stroke-width="2" stroke-linecap="round"/>
            <line x1="108" y1="66" x2="172" y2="66" stroke="currentColor" stroke-opacity="0.28" stroke-width="1.5" stroke-linecap="round"/>
            <line x1="108" y1="78" x2="168" y2="78" stroke="currentColor" stroke-opacity="0.22" stroke-width="1.5" stroke-linecap="round"/>
            <line x1="108" y1="90" x2="160" y2="90" stroke="currentColor" stroke-opacity="0.18" stroke-width="1.5" stroke-linecap="round"/>
            <line x1="108" y1="108" x2="144" y2="108" stroke="currentColor" stroke-opacity="0.15" stroke-width="1.5" stroke-linecap="round"/>
            <!-- Blinking editorial cursor -->
            <rect class="pub-alg-cursor" x="150" y="102" width="6" height="11" rx="1.5" fill="var(--accent)"/>
          </g>
          <!-- Minimalist fountain nib hovering -->
          <g class="pub-alg-nib">
            <path d="M196 34 L212 18 L220 26 L204 42 L188 48 Z" fill="var(--accent)" fill-opacity="0.18" stroke="var(--accent)" stroke-width="1.5" stroke-linejoin="round"/>
            <line x1="188" y1="48" x2="198" y2="38" stroke="var(--accent)" stroke-width="1.3"/>
            <circle cx="199" cy="37" r="1.7" fill="var(--accent)"/>
          </g>
          <!-- Quiet ambient stars / ink sparks -->
          <circle class="pub-alg-dot" cx="46" cy="54" r="2.2" fill="var(--accent)" opacity="0.55"/>
          <circle class="pub-alg-dot pub-alg-dot--2" cx="218" cy="96" r="2" fill="var(--accent)" opacity="0.45"/>
          <circle class="pub-alg-dot pub-alg-dot--3" cx="56" cy="118" r="1.6" fill="currentColor" opacity="0.3"/>
        </svg>
      </div>
      <span class="pub-allegory__kicker">MESA DE EDICIÓN · PRÓXIMAMENTE</span>
      <h2 class="pub-allegory__title">Páginas en mesa de revisión.</h2>
      <p class="pub-allegory__desc">
        Este archivo editorial está siendo ordenado y curado antes de abrirse al público.
        Muy pronto vas a encontrar acá artículos, piezas de diseño, webs y videos.
      </p>
      <div class="pub-allegory__actions">
        <a class="btn-ghost" href="../perfil/">Ver Perfil Digital →</a>
        <a class="btn-ghost" href="../lab/">Abrir Laboratorio →</a>
      </div>
    </div>
  `;
  renderPagination(0, 0, 0, 0);
}

function renderGrid() {
  const topHost = document.getElementById('posts-list-top');
  const restHost = document.getElementById('posts-list-rest');
  const discoveryEl = document.getElementById('pub-discovery');
  const countEl = document.getElementById('pub-count');

  // If zero publications are currently published, show the editorial allegory
  if (!allPosts.length) {
    renderEmptyAllegory(topHost, restHost, discoveryEl, countEl);
    return;
  }

  const controlsRow = document.querySelector('.pub-controls-row');
  if (controlsRow) controlsRow.style.display = '';

  const filtered = getFilteredPosts();
  const { start, end, totalPages } = getPageWindow(filtered.length, currentPage);
  if (currentPage > totalPages) currentPage = 1;

  const pageSlice = filtered.slice(start, end);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (countEl) {
    const n = filtered.length;
    countEl.textContent = `${String(n).padStart(2, '0')} ${n === 1 ? 'pieza' : 'piezas'}`;
  }

  topHost.innerHTML = '';
  restHost.innerHTML = '';

  if (!pageSlice.length) {
    if (discoveryEl) discoveryEl.style.display = 'none';
    topHost.innerHTML = `<div style="grid-column:1/-1; padding:2.5rem 1.75rem; border-radius:14px; background:var(--pub-glass); backdrop-filter:blur(16px); border:1px solid var(--pub-glass-border); font-family:var(--font-mono); font-size:0.84rem; color:var(--pub-muted);">No hay publicaciones que coincidan con estos filtros.</div>`;
    renderPagination(0, 0, 0, 0);
    return;
  }

  // Page 1 layout: Top 3 (1 Lead + 2 large) -> Continuous Discovery Carousel -> 12 compact 3-col chronological
  const showCarouselSplit = currentPage === 1 && pageSlice.length > 0;

  if (showCarouselSplit) {
    const topSlice = pageSlice.slice(0, 3);
    const restSlice = pageSlice.slice(3);

    topSlice.forEach((post, idx) => {
      const isLead = idx === 0 && (topSlice.length === 1 || topSlice.length === 3);
      topHost.appendChild(createPostCard(post, { isLead, compact: false, delayIdx: idx, reducedMotion }));
    });

    if (discoveryEl) {
      discoveryEl.style.display = 'block';
      requestAnimationFrame(() => {
        const track = document.getElementById('disc-track');
        if (track?.scrollWidth) marquee.halfWidth = track.scrollWidth / 2;
      });
    }

    restSlice.forEach((post, idx) => {
      restHost.appendChild(createPostCard(post, { isLead: false, compact: true, delayIdx: idx + 3, reducedMotion }));
    });
  } else {
    // Pages 2+: clean 15-item 3-column compact archive grid (5 full rows of 3)
    if (discoveryEl) discoveryEl.style.display = 'none';
    pageSlice.forEach((post, idx) => {
      restHost.appendChild(createPostCard(post, { isLead: false, compact: true, delayIdx: idx, reducedMotion }));
    });
  }

  renderPagination(filtered.length, start, end, totalPages);
}

/* ==========================================================================
   READER + PROPER BROWSER HISTORY (pushState / popstate — Back returns here!)
   ========================================================================== */

function openPostItem(post) {
  if (post.externalUrl) {
    window.open(post.externalUrl, '_blank', 'noopener,noreferrer');
  } else {
    openReader(post, true);
  }
}

function openReader(post, pushHistory = true) {
  const indexShell = document.getElementById('pub-index-shell');
  const reader = document.getElementById('reader-panel');
  const article = document.getElementById('reader-article');

  if (!reader.classList.contains('is-open')) {
    savedScrollY = window.scrollY;
  }

  const hasShowcaseMedia = /class="(web-showcase|design-showcase|manual-gallery|local-video-frame)"/.test(post.contentHtml || '');
  const heroSrc = !hasShowcaseMedia && post.heroImage ? resolveMediaPath(post.heroImage) : '';
  const heroBlock = heroSrc
    ? `<figure class="pub-reader__hero">
         <img src="${heroSrc}" alt="${post.title}">
         ${post.heroCaption ? `<figcaption>${post.heroCaption}</figcaption>` : ''}
       </figure>`
    : '';

  const videoBlock = post.videoEmbedUrl
    ? `<div class="pub-prose" style="margin-top:2rem;"><div class="video-frame"><iframe src="${post.videoEmbedUrl}" title="${post.title}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div></div>`
    : '';

  const bodyHtml = post.contentHtml
    ? post.contentHtml
    : (post.body || []).map((p) => `<p>${p}</p>`).join('');

  article.innerHTML = `
    <header class="pub-reader__head">
      <span class="pub-entry__badge">${post.formatLabel || 'Artículo'}</span>
      <h1 class="pub-reader__title">${post.title}</h1>
      ${post.excerpt ? `<p class="pub-reader__subtitle">${post.excerpt}</p>` : ''}
      <div class="pub-reader__byline">
        <span>Rodrigo Cañas</span>
        <span>·</span>
        <span>${post.date || ''}</span>
        ${post.readingTime ? `<span>·</span><span>${post.readingTime}</span>` : ''}
      </div>
    </header>
    ${heroBlock}
    ${videoBlock}
    <div class="pub-prose">${bodyHtml}</div>
    <div class="pub-reader__tags">
      ${(post.tags || []).map((tg) => `<span class="pub-tag">${tg}</span>`).join('')}
    </div>
  `;

  indexShell.style.display = 'none';
  reader.classList.add('is-open');

  if (pushHistory && window.location.hash !== `#${post.id}`) {
    history.pushState({ postId: post.id }, '', `#${post.id}`);
    pushedReaderHistory = true;
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function closeReaderUI() {
  const reader = document.getElementById('reader-panel');
  if (!reader.classList.contains('is-open')) return;
  reader.querySelectorAll('video').forEach((v) => v.pause());
  reader.classList.remove('is-open');
  document.getElementById('pub-index-shell').style.display = '';
  requestAnimationFrame(() => {
    moveFilterIndicator();
    window.scrollTo({ top: savedScrollY, behavior: 'instant' });
  });
}

function syncFromLocation() {
  const hashId = window.location.hash.replace('#', '');
  if (hashId) {
    const match = allPosts.find((p) => p.id === hashId && !p.externalUrl);
    if (match) {
      openReader(match, false);
      return;
    }
  }
  closeReaderUI();
}

async function bootstrap() {
  await initShell({ basePath: '../', activePage: 'publicaciones' });
  const rawPosts = await fetch(`../data/posts.json?t=${Date.now()}`).then((r) => r.json());
  // Only expose published entries to public visitors, sorted newest-first by Fecha / Año
  allPosts = rawPosts
    .filter((p) => p.status !== 'draft')
    .sort((a, b) => parseDateScore(b.date) - parseDateScore(a.date));

  populateYearSelector();
  if (allPosts.length) {
    renderDiscoveryCarousel();
    startMarqueeLoop();
  }

  document.querySelectorAll('#pub-filters .pub-filter-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#pub-filters .pub-filter-tab').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      currentFilter = btn.dataset.filter;
      currentPage = 1;
      moveFilterIndicator();
      renderGrid();
    });
  });

  document.getElementById('pub-year-select')?.addEventListener('change', (e) => {
    currentYear = e.target.value;
    currentPage = 1;
    renderGrid();
  });

  document.getElementById('pub-search-input')?.addEventListener('input', (e) => {
    searchTerm = e.target.value.trim().toLowerCase();
    currentPage = 1;
    renderGrid();
  });

  window.addEventListener('resize', moveFilterIndicator);

  document.getElementById('close-reader').addEventListener('click', () => {
    if (pushedReaderHistory) {
      pushedReaderHistory = false;
      history.back();
    } else {
      history.replaceState(null, '', window.location.pathname);
      closeReaderUI();
    }
  });

  window.addEventListener('popstate', syncFromLocation);
  window.addEventListener('hashchange', syncFromLocation);

  renderGrid();
  requestAnimationFrame(moveFilterIndicator);
  syncFromLocation();
}

bootstrap();
