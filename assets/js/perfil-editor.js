/* ==========================================================================
   Perfil Edit Mode — PBKDF2-SHA256 Protected CRUD + Square Avatar Processor
   ========================================================================== */

import { initShell } from './shell.js';
import { wireAuthGate, lockAdminSession } from './auth.js';
import { commitFilesToGitHub, fetchRepoJsonLatest, dataUrlToBase64, clearSyncConfigCache } from './github-sync.js';

let cv = null;
let pendingAvatarDataUrl = null;

function setStatus(msg, type = '') {
  const el = document.getElementById('editor-status');
  if (!el) return;
  el.textContent = msg;
  el.className = `editor-status ${type ? `is-${type}` : ''}`;
}

function markDirty() {
  setStatus('Hay cambios pendientes de guardar');
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function moveItem(arr, from, delta) {
  const to = from + delta;
  if (to < 0 || to >= arr.length) return;
  const [item] = arr.splice(from, 1);
  arr.splice(to, 0, item);
  markDirty();
  renderAll();
}

function deleteItem(arr, idx) {
  arr.splice(idx, 1);
  markDirty();
  renderAll();
}

function renderHeadline() {
  document.getElementById('ed-name').value = cv.headline?.name || '';
  document.getElementById('ed-location').value = cv.headline?.location || '';
  document.getElementById('ed-titles').value = (cv.headline?.titles || []).join('\n');
}

function renderExperience() {
  const host = document.getElementById('ed-exp-list');
  host.innerHTML = cv.experience
    .map(
      (item, i) => `
      <div class="ed-item" data-exp="${i}">
        <div class="ed-item__bar">
          <span class="ed-item__idx">EXP #${String(i + 1).padStart(2, '0')} · ${esc(item.org || 'Nueva experiencia')}</span>
          <div class="ed-item__tools">
            <button type="button" class="ed-mini-btn" data-act="up" title="Subir">↑</button>
            <button type="button" class="ed-mini-btn" data-act="down" title="Bajar">↓</button>
            <button type="button" class="ed-mini-btn ed-mini-btn--danger" data-act="del">Eliminar</button>
          </div>
        </div>
        <div class="ed-grid-3">
          <div class="ed-field">
            <label>Período</label>
            <input data-k="period" value="${esc(item.period)}">
          </div>
          <div class="ed-field">
            <label>Ubicación</label>
            <input data-k="location" value="${esc(item.location)}">
          </div>
          <div class="ed-field">
            <label>Categoría</label>
            <select data-k="category">
              <option value="it" ${item.category === 'it' ? 'selected' : ''}>Infraestructura IT</option>
              <option value="design" ${item.category === 'design' ? 'selected' : ''}>Diseño &amp; Web</option>
              <option value="teaching" ${item.category === 'teaching' ? 'selected' : ''}>Docencia</option>
            </select>
          </div>
        </div>
        <div class="ed-grid-2">
          <div class="ed-field">
            <label>Cargo / Rol</label>
            <input data-k="role" value="${esc(item.role)}">
          </div>
          <div class="ed-field">
            <label>Organización / Cliente</label>
            <input data-k="org" value="${esc(item.org)}">
          </div>
        </div>
        <div class="ed-field">
          <label>Tareas / Detalle desplegable (un ítem por línea)</label>
          <textarea data-k="details">${esc((item.details || []).join('\n'))}</textarea>
        </div>
        <div class="ed-field">
          <label>Tecnologías / Etiquetas (separadas por coma)</label>
          <input data-k="tags" value="${esc((item.tags || []).join(', '))}">
        </div>
      </div>`
    )
    .join('');

  host.querySelectorAll('.ed-item').forEach((card) => {
    const idx = Number(card.dataset.exp);
    card.querySelectorAll('input, select, textarea').forEach((input) => {
      input.addEventListener('input', () => {
        const k = input.dataset.k;
        if (k === 'details') {
          cv.experience[idx].details = input.value.split('\n').map((s) => s.trim()).filter(Boolean);
          cv.experience[idx].summary = cv.experience[idx].details[0] || '';
        } else if (k === 'tags') {
          cv.experience[idx].tags = input.value.split(',').map((s) => s.trim()).filter(Boolean);
        } else {
          cv.experience[idx][k] = input.value;
        }
        markDirty();
      });
    });
    card.querySelector('[data-act="up"]').addEventListener('click', () => moveItem(cv.experience, idx, -1));
    card.querySelector('[data-act="down"]').addEventListener('click', () => moveItem(cv.experience, idx, 1));
    card.querySelector('[data-act="del"]').addEventListener('click', () => deleteItem(cv.experience, idx));
  });
}

function renderEducation() {
  const host = document.getElementById('ed-edu-list');
  host.innerHTML = cv.education
    .map(
      (ed, i) => `
      <div class="ed-item" data-edu="${i}">
        <div class="ed-item__bar">
          <span class="ed-item__idx">EDU #${String(i + 1).padStart(2, '0')}</span>
          <div class="ed-item__tools">
            <button type="button" class="ed-mini-btn" data-act="up">↑</button>
            <button type="button" class="ed-mini-btn" data-act="down">↓</button>
            <button type="button" class="ed-mini-btn ed-mini-btn--danger" data-act="del">Eliminar</button>
          </div>
        </div>
        <div class="ed-grid-2">
          <div class="ed-field"><label>Período</label><input data-k="period" value="${esc(ed.period)}"></div>
          <div class="ed-field"><label>Título / Reconocimiento</label><input data-k="title" value="${esc(ed.title)}"></div>
        </div>
        <div class="ed-grid-2">
          <div class="ed-field"><label>Institución</label><input data-k="institution" value="${esc(ed.institution)}"></div>
          <div class="ed-field"><label>Detalle</label><input data-k="detail" value="${esc(ed.detail)}"></div>
        </div>
      </div>`
    )
    .join('');

  host.querySelectorAll('.ed-item').forEach((card) => {
    const idx = Number(card.dataset.edu);
    card.querySelectorAll('input').forEach((inp) => {
      inp.addEventListener('input', () => {
        cv.education[idx][inp.dataset.k] = inp.value;
        markDirty();
      });
    });
    card.querySelector('[data-act="up"]').addEventListener('click', () => moveItem(cv.education, idx, -1));
    card.querySelector('[data-act="down"]').addEventListener('click', () => moveItem(cv.education, idx, 1));
    card.querySelector('[data-act="del"]').addEventListener('click', () => deleteItem(cv.education, idx));
  });
}

function renderCertifications() {
  const host = document.getElementById('ed-cert-list');
  host.innerHTML = cv.certifications
    .map(
      (c, i) => `
      <div class="ed-item" data-cert="${i}">
        <div class="ed-item__bar">
          <span class="ed-item__idx">CERT #${String(i + 1).padStart(2, '0')}</span>
          <div class="ed-item__tools">
            <button type="button" class="ed-mini-btn ed-mini-btn--danger" data-act="del">Eliminar</button>
          </div>
        </div>
        <div class="ed-grid-3">
          <div class="ed-field"><label>Sigla</label><input data-k="code" value="${esc(c.code)}"></div>
          <div class="ed-field"><label>Nombre</label><input data-k="name" value="${esc(c.name)}"></div>
          <div class="ed-field"><label>Año</label><input data-k="year" value="${esc(c.year)}"></div>
        </div>
      </div>`
    )
    .join('');

  host.querySelectorAll('.ed-item').forEach((card) => {
    const idx = Number(card.dataset.cert);
    card.querySelectorAll('input').forEach((inp) => {
      inp.addEventListener('input', () => {
        cv.certifications[idx][inp.dataset.k] = inp.value;
        markDirty();
      });
    });
    card.querySelector('[data-act="del"]').addEventListener('click', () => deleteItem(cv.certifications, idx));
  });
}

function renderStack() {
  const host = document.getElementById('ed-stack-list');
  host.innerHTML = cv.stack
    .map(
      (g, i) => `
      <div class="ed-item" data-stack="${i}">
        <div class="ed-item__bar">
          <span class="ed-item__idx">STACK #${String(i + 1).padStart(2, '0')}</span>
          <div class="ed-item__tools">
            <button type="button" class="ed-mini-btn ed-mini-btn--danger" data-act="del">Eliminar</button>
          </div>
        </div>
        <div class="ed-grid-2">
          <div class="ed-field"><label>Grupo</label><input data-k="group" value="${esc(g.group)}"></div>
          <div class="ed-field"><label>Tecnologías (separadas por coma)</label><input data-k="items" value="${esc((g.items || []).join(', '))}"></div>
        </div>
      </div>`
    )
    .join('');

  host.querySelectorAll('.ed-item').forEach((card) => {
    const idx = Number(card.dataset.stack);
    card.querySelectorAll('input').forEach((inp) => {
      inp.addEventListener('input', () => {
        if (inp.dataset.k === 'items') {
          cv.stack[idx].items = inp.value.split(',').map((s) => s.trim()).filter(Boolean);
        } else {
          cv.stack[idx].group = inp.value;
        }
        markDirty();
      });
    });
    card.querySelector('[data-act="del"]').addEventListener('click', () => deleteItem(cv.stack, idx));
  });
}

function renderSedici() {
  const host = document.getElementById('ed-sedici-list');
  host.innerHTML = cv.sedici
    .map(
      (s, i) => `
      <div class="ed-item" data-sedici="${i}">
        <div class="ed-item__bar">
          <span class="ed-item__idx">SEDICI #${String(i + 1).padStart(2, '0')}</span>
          <div class="ed-item__tools">
            <button type="button" class="ed-mini-btn ed-mini-btn--danger" data-act="del">Eliminar</button>
          </div>
        </div>
        <div class="ed-grid-3">
          <div class="ed-field"><label>Año</label><input data-k="year" value="${esc(s.year)}"></div>
          <div class="ed-field"><label>Tipo</label><input data-k="type" value="${esc(s.type)}"></div>
          <div class="ed-field"><label>URL</label><input data-k="url" value="${esc(s.url)}"></div>
        </div>
        <div class="ed-grid-2">
          <div class="ed-field"><label>Título</label><input data-k="title" value="${esc(s.title)}"></div>
          <div class="ed-field"><label>Metadatos / ISBN</label><input data-k="meta" value="${esc(s.meta)}"></div>
        </div>
      </div>`
    )
    .join('');

  host.querySelectorAll('.ed-item').forEach((card) => {
    const idx = Number(card.dataset.sedici);
    card.querySelectorAll('input').forEach((inp) => {
      inp.addEventListener('input', () => {
        cv.sedici[idx][inp.dataset.k] = inp.value;
        markDirty();
      });
    });
    card.querySelector('[data-act="del"]').addEventListener('click', () => deleteItem(cv.sedici, idx));
  });
}

function renderAll() {
  renderHeadline();
  renderExperience();
  renderEducation();
  renderCertifications();
  renderStack();
  renderSedici();
}

function processAvatarFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 480;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

let isSaving = false;

async function saveChanges() {
  if (isSaving) return;
  isSaving = true;
  const saveBtn = document.getElementById('btn-save');
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = 'Guardando...';
  }
  setStatus('Guardando perfil en GitHub...');
  try {
    const files = [{ path: 'data/cv.json', content: JSON.stringify(cv, null, 2) }];
    if (pendingAvatarDataUrl) {
      files.push({ path: 'assets/img/portrait-bw.jpg', base64: dataUrlToBase64(pendingAvatarDataUrl) });
    }
    const commit = await commitFilesToGitHub(files, 'Perfil: actualizar datos desde editor web');
    if (pendingAvatarDataUrl) {
      pendingAvatarDataUrl = null;
      document.getElementById('ed-avatar-note').textContent = 'Foto de perfil actualizada en GitHub.';
    }
    setStatus(`✓ Guardado en GitHub (${commit.shortSha}) · canas.com.ar se actualizará en ~20 s.`, 'ok');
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

async function openEditor() {
  document.getElementById('auth-gate').style.display = 'none';
  document.getElementById('editor-app').style.display = 'block';
  document.getElementById('ed-avatar-preview').src = `../../assets/img/portrait-bw.jpg?t=${Date.now()}`;
  setStatus('Cargando última versión desde GitHub...');

  cv = await fetchRepoJsonLatest('data/cv.json');
  if (!cv) cv = await fetch(`../../data/cv.json?t=${Date.now()}`).then((r) => r.json());
  if (!cv.headline) cv.headline = { name: 'Rodrigo Cañas', location: 'Buenos Aires, AR', titles: [] };
  renderAll();
  setStatus('Conectado con GitHub · Listo para editar', 'ok');

  // Bind headline inputs
  document.getElementById('ed-name').addEventListener('input', (e) => {
    cv.headline.name = e.target.value;
    markDirty();
  });
  document.getElementById('ed-location').addEventListener('input', (e) => {
    cv.headline.location = e.target.value;
    markDirty();
  });
  document.getElementById('ed-titles').addEventListener('input', (e) => {
    cv.headline.titles = e.target.value.split('\n').map((s) => s.trim()).filter(Boolean);
    markDirty();
  });

  // Avatar file picker
  document.getElementById('ed-avatar-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    pendingAvatarDataUrl = await processAvatarFile(file);
    document.getElementById('ed-avatar-preview').src = pendingAvatarDataUrl;
    document.getElementById('ed-avatar-note').textContent = `Nueva foto lista (${file.name}). Presioná "Guardar cambios" para aplicarla.`;
    markDirty();
  });

  // Add item buttons
  document.getElementById('add-exp').addEventListener('click', () => {
    cv.experience.unshift({ period: '2026', role: '', org: '', location: 'Buenos Aires', category: 'it', summary: '', details: [], tags: [] });
    markDirty();
    renderExperience();
  });
  document.getElementById('add-edu').addEventListener('click', () => {
    cv.education.unshift({ period: '2026', title: '', institution: '', detail: '' });
    markDirty();
    renderEducation();
  });
  document.getElementById('add-cert').addEventListener('click', () => {
    cv.certifications.push({ code: '', name: '', year: '' });
    markDirty();
    renderCertifications();
  });
  document.getElementById('add-stack').addEventListener('click', () => {
    cv.stack.push({ group: '', items: [] });
    markDirty();
    renderStack();
  });
  document.getElementById('add-sedici').addEventListener('click', () => {
    cv.sedici.unshift({ year: '2026', type: '', title: '', meta: '', url: '' });
    markDirty();
    renderSedici();
  });

  document.getElementById('btn-save').addEventListener('click', saveChanges);
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveChanges();
    }
  });
  document.getElementById('btn-logout').addEventListener('click', () => {
    clearSyncConfigCache();
    lockAdminSession();
    window.location.reload();
  });
}

async function bootstrap() {
  await initShell({ basePath: '../../', activePage: 'perfil' });
  wireAuthGate({ onUnlock: openEditor });
}

bootstrap();
