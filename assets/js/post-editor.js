/* ==========================================================================
   Publicaciones Rich Editor — External Links + WordPress/Medium Full Articles
   ========================================================================== */

import { initShell } from './shell.js';
import { wireAuthGate, lockAdminSession, encryptJsonVault, decryptJsonVault } from './auth.js';
import { commitFilesToGitHub, fetchRepoJsonLatest, dataUrlToBase64, clearSyncConfigCache } from './github-sync.js';

const FORMAT_LABELS = {
  design: 'Diseño',
  article: 'Artículo',
  video: 'Video',
  note: 'Nota',
  academic: 'Académico'
};

let posts = [];
let selectedIdx = 0;
let htmlSourceMode = false;
let sidebarStatusFilter = 'all'; // 'all' | 'published' | 'draft'
let sidebarSearchTerm = '';

function isPublished(post) {
  return post && post.status !== 'draft';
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

function sortPostsByDateKeepingSelection() {
  const current = posts[selectedIdx];
  posts.sort((a, b) => parseDateScore(b.date) - parseDateScore(a.date));
  if (current) {
    const newIdx = posts.indexOf(current);
    if (newIdx !== -1) selectedIdx = newIdx;
  }
}

function getVisibleIndices() {
  const list = [];
  posts.forEach((p, idx) => {
    const pub = isPublished(p);
    if (sidebarStatusFilter === 'published' && !pub) return;
    if (sidebarStatusFilter === 'draft' && pub) return;
    if (sidebarSearchTerm) {
      const hay = `${p.title || ''} ${p.date || ''} ${p.formatLabel || ''} ${(p.tags || []).join(' ')}`.toLowerCase();
      if (!hay.includes(sidebarSearchTerm)) return;
    }
    list.push(idx);
  });
  return list;
}

function syncReviewBar() {
  const p = posts[selectedIdx];
  const pub = isPublished(p);
  const badge = document.getElementById('main-status-badge');
  const sw = document.getElementById('main-status-switch');
  const posEl = document.getElementById('walk-pos');
  const prevBtn = document.getElementById('btn-prev-post');
  const nextBtn = document.getElementById('btn-next-post');

  if (badge) {
    badge.textContent = pub ? 'PUBLICADO' : 'BORRADOR';
    badge.className = `pub-status-badge ${pub ? 'is-published' : 'is-draft'}`;
  }
  if (sw) {
    sw.classList.toggle('is-published', pub);
    sw.setAttribute('aria-checked', String(pub));
  }

  const visible = getVisibleIndices();
  const posInVis = visible.indexOf(selectedIdx);
  if (posEl) {
    posEl.textContent = posInVis !== -1
      ? `${posInVis + 1} / ${visible.length}`
      : `${selectedIdx + 1} / ${posts.length}`;
  }
  if (prevBtn) {
    prevBtn.disabled = posInVis !== -1 ? posInVis <= 0 : selectedIdx <= 0;
  }
  if (nextBtn) {
    nextBtn.disabled = posInVis !== -1 ? posInVis >= visible.length - 1 : selectedIdx >= posts.length - 1;
  }
}

function togglePostStatus(idx) {
  const p = posts[idx];
  if (!p) return;
  p.status = isPublished(p) ? 'draft' : 'published';
  markDirty();
  renderSidebar();
  syncReviewBar();
}

function slugify(str) {
  return String(str || 'publicacion')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'publicacion';
}

function toYouTubeEmbed(url) {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/youtube(?:-nocookie)?\.com\/embed\//i.test(trimmed)) return trimmed;
  const match =
    trimmed.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|live\/))([A-Za-z0-9_-]{11})/) ||
    trimmed.match(/[?&]v=([A-Za-z0-9_-]{11})/);
  return match ? `https://www.youtube-nocookie.com/embed/${match[1]}` : trimmed;
}

function setStatus(msg, type = '') {
  const el = document.getElementById('editor-status');
  if (!el) return;
  el.textContent = msg;
  el.className = `editor-status ${type ? `is-${type}` : ''}`;
}

function markDirty() {
  setStatus('Cambios pendientes de guardar');
}

function resolvePreviewSrc(path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path) || path.startsWith('data:') || path.startsWith('/')) return path;
  return `../../${path.replace(/^\.\.\//, '')}`;
}

function resizeImageToDataUrl(file, maxWidth = 1600, quality = 0.86) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const ratio = Math.min(1, maxWidth / img.width);
        const w = Math.round(img.width * ratio);
        const h = Math.round(img.height * ratio);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function uploadImageToRepo(file, prefix, maxWidth = 1600) {
  const dataUrl = await resizeImageToDataUrl(file, maxWidth, 0.86);
  const safeName = `${slugify(prefix)}-${Date.now().toString(36)}.jpg`;
  const repoPath = `assets/img/posts/${safeName}`;
  await commitFilesToGitHub(
    [{ path: repoPath, base64: dataUrlToBase64(dataUrl) }],
    `Publicaciones: subir imagen ${safeName}`
  );
  return { path: repoPath, previewUrl: dataUrl };
}

function renderSidebar() {
  const host = document.getElementById('pub-ed-list');
  const pubCount = posts.filter((p) => isPublished(p)).length;
  const draftCount = posts.length - pubCount;

  const cntAll = document.getElementById('cnt-all');
  const cntPub = document.getElementById('cnt-pub');
  const cntDraft = document.getElementById('cnt-draft');
  if (cntAll) cntAll.textContent = String(posts.length);
  if (cntPub) cntPub.textContent = String(pubCount);
  if (cntDraft) cntDraft.textContent = String(draftCount);

  const visibleIndices = getVisibleIndices();

  if (!visibleIndices.length) {
    host.innerHTML = `<div class="mono" style="padding:1.25rem 0.5rem; text-align:center; font-size:0.74rem; color:var(--ink-muted);">Sin publicaciones en esta vista.</div>`;
    syncReviewBar();
    return;
  }

  host.innerHTML = visibleIndices
    .map((i) => {
      const p = posts[i];
      const isExt = Boolean(p.externalUrl);
      const pub = isPublished(p);
      return `
      <div class="pub-ed-item ${i === selectedIdx ? 'is-active' : ''} ${pub ? 'is-published' : 'is-draft'}" data-idx="${i}">
        <div class="pub-ed-item__top">
          <span>${isExt ? 'ENLACE' : 'COMPLETA'} · ${p.formatLabel || 'Artículo'}</span>
          <span>${p.date || ''}</span>
        </div>
        <div class="pub-ed-item__title">${p.title || '(Sin título)'}</div>
        <div class="pub-ed-item__tools">
          <div class="pub-ed-mini-toggle">
            <button type="button" class="pub-switch pub-switch--sm ${pub ? 'is-published' : ''}" data-act="toggle" role="switch" aria-checked="${pub}" title="Cambiar entre Borrador y Publicado">
              <span class="pub-switch__thumb"></span>
            </button>
            <span class="pub-ed-mini-label ${pub ? 'is-published' : ''}">${pub ? 'Publicado' : 'Borrador'}</span>
          </div>
          <div class="pub-ed-item__btns">
            <button type="button" class="ed-mini-btn" data-act="up" title="Subir">↑</button>
            <button type="button" class="ed-mini-btn" data-act="down" title="Bajar">↓</button>
            <button type="button" class="ed-mini-btn ed-mini-btn--danger" data-act="del" title="Eliminar">×</button>
          </div>
        </div>
      </div>`;
    })
    .join('');

  host.querySelectorAll('.pub-ed-item').forEach((el) => {
    const i = Number(el.dataset.idx);
    el.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      selectedIdx = i;
      renderSidebar();
      loadSelectedIntoForm();
    });
    el.querySelector('[data-act="toggle"]').addEventListener('click', (e) => {
      e.stopPropagation();
      togglePostStatus(i);
    });
    el.querySelector('[data-act="up"]').addEventListener('click', (e) => {
      e.stopPropagation();
      if (i <= 0) return;
      const [item] = posts.splice(i, 1);
      posts.splice(i - 1, 0, item);
      selectedIdx = i - 1;
      markDirty();
      renderSidebar();
    });
    el.querySelector('[data-act="down"]').addEventListener('click', (e) => {
      e.stopPropagation();
      if (i >= posts.length - 1) return;
      const [item] = posts.splice(i, 1);
      posts.splice(i + 1, 0, item);
      selectedIdx = i + 1;
      markDirty();
      renderSidebar();
    });
    el.querySelector('[data-act="del"]').addEventListener('click', (e) => {
      e.stopPropagation();
      if (!confirm(`¿Eliminar "${posts[i].title || 'esta publicación'}"?`)) return;
      posts.splice(i, 1);
      if (!posts.length) {
        posts.push(createBlankPost('full'));
      }
      selectedIdx = Math.max(0, Math.min(selectedIdx, posts.length - 1));
      markDirty();
      renderSidebar();
      loadSelectedIntoForm();
    });
  });

  syncReviewBar();
}

function createBlankPost(mode = 'full') {
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  if (mode === 'external') {
    return {
      id: `enlace-${Date.now().toString(36)}`,
      status: 'draft',
      format: 'academic',
      formatLabel: 'Académico',
      date: String(now.getFullYear()),
      readingTime: 'Enlace externo',
      title: '',
      excerpt: '',
      tags: [],
      externalUrl: 'https://'
    };
  }
  return {
    id: `nota-${Date.now().toString(36)}`,
    status: 'draft',
    format: 'article',
    formatLabel: 'Artículo',
    date: ym,
    readingTime: '3 min',
    title: '',
    excerpt: '',
    tags: [],
    heroImage: '',
    heroCaption: '',
    videoEmbedUrl: '',
    contentHtml: '<p></p>'
  };
}

function applyModeUI(mode) {
  document.querySelectorAll('.mode-btn').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.mode === mode);
  });
  document.getElementById('external-fields').style.display = mode === 'external' ? 'block' : 'none';
  document.getElementById('full-fields').style.display = mode === 'full' ? 'flex' : 'none';
}

function updateHeroPreview(path) {
  const box = document.getElementById('hero-preview-box');
  const img = document.getElementById('hero-preview-img');
  if (path) {
    img.src = resolvePreviewSrc(path);
    box.classList.add('has-img');
  } else {
    img.src = '';
    box.classList.remove('has-img');
  }
}

function loadSelectedIntoForm() {
  const p = posts[selectedIdx];
  if (!p) return;

  const isExt = Boolean(p.externalUrl);
  applyModeUI(isExt ? 'external' : 'full');

  document.getElementById('p-title').value = p.title || '';
  document.getElementById('p-format').value = p.format || 'article';
  document.getElementById('p-date').value = p.date || '';
  document.getElementById('p-reading').value = p.readingTime || '';
  document.getElementById('p-excerpt').value = p.excerpt || '';
  document.getElementById('p-tags').value = (p.tags || []).join(', ');
  document.getElementById('p-id').value = p.id || '';

  document.getElementById('p-external-url').value = p.externalUrl || '';
  document.getElementById('p-hero-url').value = p.heroImage || '';
  document.getElementById('p-hero-caption').value = p.heroCaption || '';
  document.getElementById('p-video-url').value = p.videoEmbedUrl || '';
  updateHeroPreview(p.heroImage || '');

  const html = p.contentHtml || (p.body ? p.body.map((t) => `<p>${t}</p>`).join('') : '');
  document.getElementById('rte-surface').innerHTML = html;
  document.getElementById('rte-source').value = html;
  syncReviewBar();
}

function syncBodyFromEditor() {
  const p = posts[selectedIdx];
  if (!p || p.externalUrl) return;
  const html = htmlSourceMode
    ? document.getElementById('rte-source').value
    : document.getElementById('rte-surface').innerHTML;
  p.contentHtml = html;
  delete p.body;
  markDirty();
}

function wireRichEditor() {
  const surface = document.getElementById('rte-surface');
  const source = document.getElementById('rte-source');
  const imgPicker = document.getElementById('inline-img-picker');
  let savedRange = null;

  function saveSelection() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && surface.contains(sel.anchorNode)) {
      savedRange = sel.getRangeAt(0).cloneRange();
    }
  }

  function restoreSelection() {
    surface.focus();
    if (savedRange) {
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(savedRange);
    }
  }

  surface.addEventListener('keyup', saveSelection);
  surface.addEventListener('mouseup', saveSelection);
  surface.addEventListener('input', syncBodyFromEditor);
  source.addEventListener('input', syncBodyFromEditor);

  // Strip hardcoded inline colors/backgrounds/fonts when pasting from Google Docs or Word
  surface.addEventListener('paste', (e) => {
    const html = e.clipboardData?.getData('text/html');
    if (!html) return; // Let plain text paste naturally
    e.preventDefault();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.body.querySelectorAll('script, style, meta, link').forEach((n) => n.remove());
    doc.body.querySelectorAll('[style]').forEach((el) => {
      el.style.removeProperty('color');
      el.style.removeProperty('background');
      el.style.removeProperty('background-color');
      el.style.removeProperty('font-family');
      if (!el.getAttribute('style')?.trim()) el.removeAttribute('style');
    });
    doc.body.querySelectorAll('[id^="docs-internal-guid"]').forEach((el) => el.removeAttribute('id'));
    document.execCommand('insertHTML', false, doc.body.innerHTML);
    syncBodyFromEditor();
  });

  document.querySelectorAll('#rte-toolbar [data-cmd]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (htmlSourceMode) return;
      restoreSelection();
      document.execCommand(btn.dataset.cmd, false, btn.dataset.val || null);
      syncBodyFromEditor();
    });
  });

  document.getElementById('btn-insert-code').addEventListener('click', () => {
    if (htmlSourceMode) return;
    restoreSelection();
    document.execCommand('insertHTML', false, '<pre><code>// código aquí</code></pre><p><br></p>');
    syncBodyFromEditor();
  });

  document.getElementById('btn-insert-link').addEventListener('click', () => {
    if (htmlSourceMode) return;
    saveSelection();
    const url = prompt('Pegá la URL del enlace:', 'https://');
    if (!url) return;
    restoreSelection();
    document.execCommand('createLink', false, url);
    syncBodyFromEditor();
  });

  document.getElementById('btn-insert-img').addEventListener('click', () => {
    if (htmlSourceMode) return;
    saveSelection();
    imgPicker.value = '';
    imgPicker.click();
  });

  imgPicker.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatus('Optimizando y subiendo imagen a GitHub...');
    try {
      const p = posts[selectedIdx];
      const { path: savedPath } = await uploadImageToRepo(file, p?.id || 'img', 1280);
      const caption = prompt('Epígrafe opcional para la imagen (podés dejarlo vacío):', '') || '';
      const displaySrc = `../${savedPath}`;
      const figHtml = `<figure><img src="${displaySrc}" alt="${caption || 'Imagen'}">${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure><p><br></p>`;
      restoreSelection();
      document.execCommand('insertHTML', false, figHtml);
      syncBodyFromEditor();
      setStatus('Imagen subida a GitHub e insertada · Presioná "Guardar cambios".', 'ok');
    } catch (err) {
      setStatus(`Error al subir imagen: ${err.message}`, 'err');
    }
  });

  document.getElementById('btn-insert-yt').addEventListener('click', () => {
    if (htmlSourceMode) return;
    saveSelection();
    const raw = prompt('Pegá el enlace del video de YouTube (watch?v=..., youtu.be/... o shorts/...):', 'https://www.youtube.com/watch?v=');
    if (!raw) return;
    const embed = toYouTubeEmbed(raw);
    const ytHtml = `<div class="video-frame"><iframe src="${embed}" title="Video de YouTube" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div><p><br></p>`;
    restoreSelection();
    document.execCommand('insertHTML', false, ytHtml);
    syncBodyFromEditor();
  });

  const toggleHtmlBtn = document.getElementById('btn-toggle-html');
  toggleHtmlBtn.addEventListener('click', () => {
    htmlSourceMode = !htmlSourceMode;
    toggleHtmlBtn.classList.toggle('is-active', htmlSourceMode);
    if (htmlSourceMode) {
      source.value = surface.innerHTML;
      surface.style.display = 'none';
      source.style.display = 'block';
    } else {
      surface.innerHTML = source.value;
      source.style.display = 'none';
      surface.style.display = 'block';
    }
    syncBodyFromEditor();
  });

  document.getElementById('btn-calc-time').addEventListener('click', () => {
    const text = surface.innerText || '';
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    const mins = Math.max(1, Math.round(words / 200));
    const label = `${mins} min`;
    document.getElementById('p-reading').value = label;
    posts[selectedIdx].readingTime = label;
    markDirty();
  });
}

async function buildSplitPayloads() {
  sortPostsByDateKeepingSelection();
  const published = posts
    .filter((p) => isPublished(p))
    .map((p) => ({ ...p, status: 'published' }));

  const drafts = posts
    .filter((p) => !isPublished(p))
    .map((p) => ({ ...p, status: 'draft' }));

  const order = posts.map((p) => p.id);
  const encryptedDrafts = await encryptJsonVault({ drafts, order });
  return { published, encryptedDrafts, pubCount: published.length, draftCount: drafts.length };
}

let isSaving = false;

async function savePosts() {
  if (isSaving) return;
  isSaving = true;
  const saveBtn = document.getElementById('btn-save');
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = 'Guardando...';
  }
  setStatus('Cifrando borradores (AES-256-GCM) y publicando en GitHub...');
  try {
    const { published, encryptedDrafts, pubCount, draftCount } = await buildSplitPayloads();
    const pubJson = published.length ? JSON.stringify(published, null, 2) : '[]';
    const encJson = JSON.stringify(encryptedDrafts, null, 2);

    const commit = await commitFilesToGitHub(
      [
        { path: 'data/posts.json', content: pubJson },
        { path: 'data/drafts.enc.json', content: encJson }
      ],
      `Publicaciones: ${pubCount} públicas · ${draftCount} borradores cifrados`
    );

    setStatus(
      `✓ Guardado en GitHub (${commit.shortSha}) · ${pubCount} públicas · ${draftCount} borradores · canas.com.ar se actualizará en ~20 s.`,
      'ok'
    );
    renderSidebar();
  } catch (err) {
    setStatus(`Error al guardar en GitHub: ${err.message}`, 'err');
  } finally {
    isSaving = false;
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Guardar cambios';
    }
  }
}

async function loadAllPostsMerged() {
  let published = [];
  try {
    const data = await fetchRepoJsonLatest('data/posts.json');
    if (Array.isArray(data)) published = data;
  } catch { published = []; }

  let drafts = [];
  let order = [];
  try {
    const vault = await fetchRepoJsonLatest('data/drafts.enc.json');
    if (vault && vault.ct) {
      const plain = await decryptJsonVault(vault);
      drafts = Array.isArray(plain.drafts) ? plain.drafts : [];
      order = Array.isArray(plain.order) ? plain.order : [];
    }
  } catch (err) {
    setStatus(`No se pudo descifrar drafts.enc.json: ${err.message}`, 'err');
  }

  // Merge published + decrypted drafts preserving exact editorial order
  const byId = new Map();
  published.forEach((p) => {
    const clean = { ...p, status: p.status === 'draft' ? 'draft' : 'published' };
    byId.set(clean.id, clean);
  });
  drafts.forEach((d) => {
    const clean = { ...d, status: 'draft' };
    if (!byId.has(clean.id)) byId.set(clean.id, clean);
  });

  const merged = [];
  const used = new Set();
  for (const id of order) {
    if (byId.has(id) && !used.has(id)) {
      merged.push(byId.get(id));
      used.add(id);
    }
  }
  for (const [id, item] of byId.entries()) {
    if (!used.has(id)) merged.push(item);
  }
  return merged;
}

async function openEditor() {
  document.getElementById('auth-gate').style.display = 'none';
  document.getElementById('editor-app').style.display = 'block';
  setStatus('Descifrando bóveda de borradores (AES-256-GCM)...');

  posts = await loadAllPostsMerged();
  if (!posts.length) posts.push(createBlankPost('full'));
  selectedIdx = 0;

  const pubCount = posts.filter((p) => isPublished(p)).length;
  const draftCount = posts.length - pubCount;
  setStatus(`Bóveda abierta · ${pubCount} públicas · ${draftCount} borradores cifrados`, 'ok');

  renderSidebar();
  loadSelectedIntoForm();
  wireRichEditor();

  // Mode toggle
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode;
      const p = posts[selectedIdx];
      applyModeUI(mode);
      if (mode === 'external') {
        p.externalUrl = document.getElementById('p-external-url').value || 'https://';
        delete p.contentHtml;
        delete p.videoEmbedUrl;
      } else {
        delete p.externalUrl;
        p.contentHtml = document.getElementById('rte-surface').innerHTML || '<p></p>';
      }
      markDirty();
      renderSidebar();
    });
  });

  // Bind metadata fields
  document.getElementById('p-title').addEventListener('input', (e) => {
    const p = posts[selectedIdx];
    const prevAutoSlug = slugify(p.title);
    p.title = e.target.value;
    if (!p.id || p.id.startsWith('nota-') || p.id.startsWith('enlace-') || p.id === prevAutoSlug) {
      p.id = slugify(p.title);
      document.getElementById('p-id').value = p.id;
    }
    markDirty();
    renderSidebar();
  });

  document.getElementById('p-format').addEventListener('change', (e) => {
    const p = posts[selectedIdx];
    p.format = e.target.value;
    p.formatLabel = FORMAT_LABELS[p.format] || 'Artículo';
    markDirty();
    renderSidebar();
  });

  document.getElementById('p-date').addEventListener('input', (e) => {
    posts[selectedIdx].date = e.target.value;
    markDirty();
    renderSidebar();
  });

  document.getElementById('p-date').addEventListener('change', () => {
    sortPostsByDateKeepingSelection();
    renderSidebar();
  });

  document.getElementById('p-reading').addEventListener('input', (e) => {
    posts[selectedIdx].readingTime = e.target.value;
    markDirty();
  });

  document.getElementById('p-excerpt').addEventListener('input', (e) => {
    posts[selectedIdx].excerpt = e.target.value;
    markDirty();
  });

  document.getElementById('p-tags').addEventListener('input', (e) => {
    posts[selectedIdx].tags = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
    markDirty();
  });

  document.getElementById('p-id').addEventListener('input', (e) => {
    posts[selectedIdx].id = slugify(e.target.value);
    markDirty();
  });

  document.getElementById('p-external-url').addEventListener('input', (e) => {
    posts[selectedIdx].externalUrl = e.target.value.trim();
    markDirty();
  });

  // Hero image upload & URL
  document.getElementById('p-hero-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatus('Optimizando y subiendo imagen de portada a GitHub...');
    try {
      const p = posts[selectedIdx];
      const { path, previewUrl } = await uploadImageToRepo(file, `${p.id || 'hero'}-hero`, 1600);
      p.heroImage = path;
      document.getElementById('p-hero-url').value = path;
      updateHeroPreview(previewUrl);
      markDirty();
      setStatus('Imagen de portada subida a GitHub · Presioná "Guardar cambios".', 'ok');
    } catch (err) {
      setStatus(`Error al subir portada: ${err.message}`, 'err');
    }
  });

  document.getElementById('p-hero-url').addEventListener('input', (e) => {
    const val = e.target.value.trim();
    posts[selectedIdx].heroImage = val;
    updateHeroPreview(val);
    markDirty();
  });

  document.getElementById('p-hero-caption').addEventListener('input', (e) => {
    posts[selectedIdx].heroCaption = e.target.value;
    markDirty();
  });

  document.getElementById('btn-clear-hero').addEventListener('click', () => {
    posts[selectedIdx].heroImage = '';
    posts[selectedIdx].heroCaption = '';
    document.getElementById('p-hero-url').value = '';
    document.getElementById('p-hero-caption').value = '';
    document.getElementById('p-hero-file').value = '';
    updateHeroPreview('');
    markDirty();
  });

  // Main YouTube video
  document.getElementById('p-video-url').addEventListener('change', (e) => {
    const embed = toYouTubeEmbed(e.target.value);
    e.target.value = embed;
    posts[selectedIdx].videoEmbedUrl = embed;
    markDirty();
  });

  // Sidebar search & status filter tabs
  document.getElementById('sidebar-search')?.addEventListener('input', (e) => {
    sidebarSearchTerm = e.target.value.trim().toLowerCase();
    renderSidebar();
  });

  document.querySelectorAll('#sidebar-status-tabs .pub-ed-stab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#sidebar-status-tabs .pub-ed-stab').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      sidebarStatusFilter = btn.dataset.sfilter;
      renderSidebar();
    });
  });

  // Main walkthrough (Anterior / Siguiente) + graphical Publish/Draft switch
  function stepSelection(delta) {
    const visible = getVisibleIndices();
    if (!visible.length) return;
    const curPos = visible.indexOf(selectedIdx);
    const nextPos = curPos === -1
      ? (delta > 0 ? 0 : visible.length - 1)
      : Math.max(0, Math.min(visible.length - 1, curPos + delta));
    selectedIdx = visible[nextPos];
    renderSidebar();
    loadSelectedIntoForm();
    document.querySelector(`.pub-ed-item[data-idx="${selectedIdx}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  document.getElementById('btn-prev-post')?.addEventListener('click', () => stepSelection(-1));
  document.getElementById('btn-next-post')?.addEventListener('click', () => stepSelection(1));
  document.getElementById('main-status-switch')?.addEventListener('click', () => togglePostStatus(selectedIdx));

  // Keyboard shortcut Ctrl+S to save directly
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      savePosts();
    }
  });

  // New post button
  document.getElementById('btn-new-post').addEventListener('click', () => {
    posts.unshift(createBlankPost('full'));
    selectedIdx = 0;
    if (sidebarStatusFilter === 'published') {
      sidebarStatusFilter = 'all';
      document.querySelectorAll('#sidebar-status-tabs .pub-ed-stab').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.sfilter === 'all');
      });
    }
    markDirty();
    renderSidebar();
    loadSelectedIntoForm();
    document.getElementById('p-title').focus();
  });

  document.getElementById('btn-save').addEventListener('click', savePosts);
  document.getElementById('btn-logout').addEventListener('click', () => {
    clearSyncConfigCache();
    lockAdminSession();
    window.location.reload();
  });
}

async function bootstrap() {
  await initShell({ basePath: '../../', activePage: 'publicaciones' });
  wireAuthGate({ onUnlock: openEditor });
}

bootstrap();
