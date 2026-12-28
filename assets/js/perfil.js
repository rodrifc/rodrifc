import { initShell } from './shell.js';

let cvData = null;
let activeCategory = 'all';
let searchTerm = '';
let allExpanded = false;

function matchesFilters(item) {
  const catOk = activeCategory === 'all' || item.category === activeCategory;
  if (!catOk) return false;
  if (!searchTerm) return true;
  const hay = [
    item.role,
    item.org,
    item.period,
    item.summary,
    ...(item.details || []),
    ...(item.tags || [])
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(searchTerm.toLowerCase());
}

function renderTimeline() {
  const host = document.getElementById('cv-timeline');
  const countEl = document.getElementById('cv-count');
  const filtered = cvData.experience.filter(matchesFilters);

  countEl.textContent = `Mostrando ${filtered.length} de ${cvData.experience.length} experiencias · Clic en cada puesto para desplegar detalle`;

  if (!filtered.length) {
    host.innerHTML = `<p class="mono" style="font-size:0.84rem; color:var(--ink-muted); padding:1.5rem 0;">Sin coincidencias para "${searchTerm}". Probá limpiar el filtro.</p>`;
    return;
  }

  host.innerHTML = filtered
    .map((item, idx) => {
      const shouldOpen = allExpanded || (activeCategory === 'all' && !searchTerm && idx < 2) || Boolean(searchTerm);
      const bullets = (item.details || []).map((d) => `<li>${d}</li>`).join('');
      const tags = (item.tags || [])
        .map((tg) => `<button type="button" class="tag tag--clickable ${searchTerm.toLowerCase() === tg.toLowerCase() ? 'is-selected' : ''}" data-tech="${tg}">${tg}</button>`)
        .join('');

      return `
        <details class="cv-item" ${shouldOpen ? 'open' : ''}>
          <summary class="cv-item__summary">
            <div class="cv-item__period">
              ${item.period}
              <span class="cv-item__loc">${item.location}</span>
            </div>
            <div>
              <h3 class="cv-item__role">${item.role}</h3>
              <p class="cv-item__org">${item.org}</p>
            </div>
            <span class="cv-item__chevron" aria-hidden="true">+</span>
          </summary>
          <div class="cv-item__body">
            <ul class="cv-item__bullets">${bullets}</ul>
            <div class="tag-row">${tags}</div>
          </div>
        </details>`;
    })
    .join('');

  host.querySelectorAll('[data-tech]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const val = btn.dataset.tech;
      searchTerm = searchTerm.toLowerCase() === val.toLowerCase() ? '' : val;
      document.getElementById('cv-search-input').value = searchTerm;
      renderTimeline();
    });
  });
}

async function bootstrap() {
  await initShell({ basePath: '../', activePage: 'perfil' });
  cvData = await fetch(`../data/cv.json?t=${Date.now()}`).then((r) => r.json());

  // Sync sidebar headline dynamically from cv.json
  if (cvData.headline) {
    const nameEl = document.getElementById('cv-name');
    const locEl = document.getElementById('cv-location');
    const titlesEl = document.getElementById('cv-titles');
    if (nameEl && cvData.headline.name) nameEl.textContent = cvData.headline.name;
    if (locEl && cvData.headline.location) locEl.textContent = cvData.headline.location;
    if (titlesEl && Array.isArray(cvData.headline.titles)) {
      titlesEl.innerHTML = cvData.headline.titles.map((t) => `<li>${t}</li>`).join('');
    }
  }

  const avatarImg = document.getElementById('cv-avatar-img');
  if (avatarImg) avatarImg.src = `../assets/img/portrait-bw.jpg?t=${Date.now()}`;

  document.getElementById('toc-exp-count').textContent = String(cvData.experience.length).padStart(2, '0');
  document.getElementById('toc-edu-count').textContent = String(cvData.education.length).padStart(2, '0');
  document.getElementById('toc-cert-count').textContent = String(cvData.certifications.length).padStart(2, '0');
  document.getElementById('toc-stack-count').textContent = String(cvData.stack.length).padStart(2, '0');
  document.getElementById('toc-sedici-count').textContent = String(cvData.sedici.length).padStart(2, '0');
  renderTimeline();

  // Discipline filters
  document.querySelectorAll('#cv-filters .filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#cv-filters .filter-btn').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      activeCategory = btn.dataset.filter;
      renderTimeline();
    });
  });

  // Live keyword search
  const searchInput = document.getElementById('cv-search-input');
  searchInput.addEventListener('input', () => {
    searchTerm = searchInput.value.trim();
    renderTimeline();
  });

  // Expand / collapse all
  const toggleBtn = document.getElementById('cv-toggle-all');
  toggleBtn.addEventListener('click', () => {
    allExpanded = !allExpanded;
    toggleBtn.textContent = allExpanded ? 'Colapsar todo' : 'Expandir todo';
    document.querySelectorAll('.cv-item').forEach((el) => {
      el.open = allExpanded;
    });
  });

  // Print / Save PDF (auto-expands all details before print)
  document.getElementById('cv-print-btn').addEventListener('click', () => {
    document.querySelectorAll('.cv-item').forEach((el) => {
      el.open = true;
    });
    window.print();
  });

  // Education
  document.getElementById('edu-grid').innerHTML = cvData.education
    .map(
      (ed) => `
      <article class="edu-card">
        <div class="edu-card__period">${ed.period}</div>
        <h3 class="edu-card__title">${ed.title}</h3>
        <p class="edu-card__inst">${ed.institution}</p>
        <p class="edu-card__detail">${ed.detail}</p>
      </article>`
    )
    .join('');

  // Microsoft Certifications
  document.getElementById('certs-strip').innerHTML = cvData.certifications
    .map(
      (c) => `
      <div class="cert-badge">
        <strong>${c.code}</strong>
        <span>${c.name}</span>
        <span class="mono" style="font-size:0.68rem; color:var(--ink-muted); margin-top:0.35rem;">${c.year}</span>
      </div>`
    )
    .join('');

  // Stack Matrix (clicking any tech filters the CV timeline and scrolls smoothly)
  document.getElementById('stack-grid').innerHTML = cvData.stack
    .map(
      (g) => `
      <div class="stack-card">
        <h3>${g.group}</h3>
        <div class="tag-row">
          ${g.items.map((item) => `<button type="button" class="tag tag--clickable" data-stack-jump="${item}">${item}</button>`).join('')}
        </div>
      </div>`
    )
    .join('');

  document.querySelectorAll('[data-stack-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCategory = 'all';
      document.querySelectorAll('#cv-filters .filter-btn').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.filter === 'all');
      });
      searchTerm = btn.dataset.stackJump.split(' / ')[0];
      searchInput.value = searchTerm;
      renderTimeline();
      document.getElementById('experiencia').scrollIntoView({ behavior: 'smooth' });
    });
  });

  // SEDICI
  document.getElementById('sedici-list').innerHTML = cvData.sedici
    .map(
      (pub) => `
      <a class="sedici-item" href="${pub.url}" target="_blank" rel="noopener noreferrer">
        <div>
          <div class="mono" style="font-size:0.74rem; color:var(--accent);">${pub.year} · ${pub.type}</div>
          <div style="font-weight:500; font-size:1.02rem; margin:0.2rem 0;">${pub.title}</div>
          <div style="font-size:0.84rem; color:var(--ink-secondary);">${pub.meta}</div>
        </div>
        <span class="mono" style="font-size:0.76rem; color:var(--accent); white-space:nowrap;">Ver en SEDICI ↗</span>
      </a>`
    )
    .join('');
}

bootstrap();
