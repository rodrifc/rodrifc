import { initShell } from './shell.js';
import { initArkanoid } from './arkanoid.js';
import { initTts } from './tts.js';

const MOD_LABELS = {
  rompebloques: 'ACTIVO: ROMPEBLOQUES',
  tts: 'ACTIVO: TEXTO A VOZ DIGITAL',
  galaxybook: 'ACTIVO: GALAXY BOOK3 PRO · UBUNTU'
};

async function bootstrap() {
  await initShell({ basePath: '../', activePage: 'lab' });

  const rompebloques = initArkanoid();
  initTts();

  const tabs = document.querySelectorAll('[data-lab-tab]');
  const modLabel = document.getElementById('console-active-mod');
  const panels = {
    rompebloques: document.getElementById('panel-rompebloques'),
    tts: document.getElementById('panel-tts'),
    galaxybook: document.getElementById('panel-galaxybook')
  };

  function selectTab(name) {
    if (!panels[name]) return;
    tabs.forEach((tb) => {
      const active = tb.dataset.labTab === name;
      tb.classList.toggle('is-active', active);
      tb.setAttribute('aria-selected', String(active));
    });
    Object.entries(panels).forEach(([key, el]) => {
      el.classList.toggle('is-active', key === name);
    });
    if (modLabel && MOD_LABELS[name]) modLabel.textContent = MOD_LABELS[name];
    if (name !== 'rompebloques') rompebloques.pauseIfRunning();
    history.replaceState(null, '', `#${name}`);
  }

  tabs.forEach((tb) => tb.addEventListener('click', () => selectTab(tb.dataset.labTab)));

  const hash = window.location.hash.replace('#', '');
  if (hash === 'tts') {
    selectTab('tts');
  } else if (hash === 'galaxybook' || hash === 'galaxy-book3-pro') {
    selectTab('galaxybook');
  } else if (hash === 'rompebloques' || hash === 'arkanoid') {
    selectTab('rompebloques');
  }
}

bootstrap();
