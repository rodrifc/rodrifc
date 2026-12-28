/* ==========================================================================
   Shared Site Shell — Header, Footer, RFC_ Brand Mark & Contact Modal
   ========================================================================== */

import { initTheme, toggleTheme } from './theme.js';
import { initI18n, t, applyTranslations } from './i18n.js';

// Pegar aquí tu Access Key gratuita de Web3Forms vinculada a contactoweb@canas.com.ar
// https://web3forms.com/ (1 minuto, gratis, con soporte hCaptcha nativo)
export const CONTACT_CONFIG = {
  recipient: 'contactoweb@canas.com.ar',
  web3formsKey: '', // ej: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx'
  hcaptchaSiteKey: '50b2fe65-b00b-4b9e-ad62-3ba471098be2' // Web3Forms free built-in hCaptcha sitekey
};

export const RFC_SVG = `
<svg viewBox="28 26 126 74" fill="none" aria-hidden="true">
  <path class="rfc-cursor" d="M30.5,97.9v-8.4h34.5v8.4H30.5z"/>
  <g class="rfc-letters">
    <path d="M30.5,70.4V29H49c2,0,3.8,0.4,5.5,1.2c1.7,0.8,3.1,1.9,4.3,3.2c1.2,1.3,2.1,2.8,2.8,4.5c0.7,1.7,1,3.4,1,5.1c0,1.7-0.3,3.3-0.8,4.8c-0.6,1.6-1.4,2.9-2.4,4.1c-1,1.2-2.2,2.2-3.6,3L65,70.4H54.4l-7.9-13.3H40v13.3H30.5z M40,48.7h8.8c0.7,0,1.4-0.2,2-0.7c0.6-0.5,1.1-1.1,1.5-2c0.4-0.9,0.6-1.8,0.6-2.9c0-1.2-0.2-2.2-0.7-3c-0.4-0.8-1-1.5-1.7-2c-0.7-0.5-1.4-0.7-2.1-0.7H40V48.7z"/>
    <path d="M76.7,70.4V29h28v8.4H86.3v8.9h15.3v7.9H86.3v16.3H76.7z"/>
    <path d="M114.1,49.3c0-2.5,0.5-4.9,1.4-7.4c0.9-2.4,2.3-4.6,4.1-6.6c1.8-2,4-3.6,6.6-4.8c2.6-1.2,5.5-1.8,8.7-1.8c3.9,0,7.3,0.8,10.1,2.5c2.9,1.7,5,3.8,6.4,6.5L144,43c-0.6-1.5-1.4-2.6-2.4-3.5c-1-0.8-2.2-1.4-3.4-1.7c-1.2-0.3-2.4-0.5-3.6-0.5c-1.8,0-3.4,0.4-4.7,1.1c-1.4,0.7-2.5,1.7-3.4,2.9c-0.9,1.2-1.6,2.5-2,4c-0.4,1.5-0.7,2.9-0.7,4.4c0,1.7,0.3,3.3,0.8,4.8c0.5,1.5,1.3,2.9,2.2,4c1,1.2,2.1,2.1,3.4,2.8c1.3,0.7,2.8,1,4.5,1c1.2,0,2.4-0.2,3.6-0.6c1.2-0.4,2.3-1,3.4-1.8c1-0.9,1.8-2,2.4-3.4l7.9,4.7c-0.9,2-2.2,3.7-4.1,5.2c-1.9,1.4-4,2.5-6.3,3.3c-2.3,0.8-4.7,1.1-7,1.1c-3,0-5.7-0.6-8.2-1.8c-2.5-1.2-4.6-2.9-6.5-4.9c-1.8-2-3.2-4.3-4.2-6.9C114.6,54.5,114.1,52,114.1,49.3z"/>
  </g>
</svg>`;

const NAV_ICONS = {
  perfil: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  publicaciones: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9"/><path d="M14 2v5h5"/><path d="M8 13h4"/><path d="M8 17h3"/><path d="M18.5 11.5a1.8 1.8 0 0 1 2.5 2.5L15 20l-3.5 1 1-3.5 6-6z"/></svg>`,
  lab: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6"/><path d="M10 3v5.2L5.1 17.6A2.2 2.2 0 0 0 7 21h10a2.2 2.2 0 0 0 1.9-3.4L14 8.2V3"/><path d="M7.8 14.5h8.4"/><circle cx="15.5" cy="6.2" r="1.4"/><circle cx="10.5" cy="17.2" r="0.9" fill="currentColor" stroke="none"/></svg>`
};

function renderHeader(basePath, activePage) {
  const header = document.createElement('header');
  header.className = 'site-header';
  header.innerHTML = `
    <div class="container site-header__inner">
      <a class="brand-mark" href="${basePath || './'}" aria-label="Rodrigo Cañas — Inicio">
        ${RFC_SVG}
      </a>

      <nav class="site-nav" id="site-nav" aria-label="Navegación principal">
        <a class="site-nav__link site-nav__link--icon" href="${basePath}perfil/" ${activePage === 'perfil' ? 'aria-current="page"' : ''} aria-label="Perfil" title="Perfil">
          ${NAV_ICONS.perfil}
          <span class="site-nav__label" data-i18n="nav.profile">Perfil</span>
        </a>
        <a class="site-nav__link site-nav__link--icon" href="${basePath}publicaciones/" ${activePage === 'publicaciones' ? 'aria-current="page"' : ''} aria-label="Publicaciones" title="Publicaciones">
          ${NAV_ICONS.publicaciones}
          <span class="site-nav__label" data-i18n="nav.publications">Publicaciones</span>
        </a>
        <a class="site-nav__link site-nav__link--icon" href="${basePath}lab/" ${activePage === 'lab' ? 'aria-current="page"' : ''} aria-label="Lab" title="Lab">
          ${NAV_ICONS.lab}
          <span class="site-nav__label" data-i18n="nav.lab">Lab</span>
        </a>
      </nav>

      <div class="header-controls">
        <button type="button" class="btn-ghost" data-open-contact data-i18n="nav.contact">Contacto</button>
        <span class="lang-pill" data-i18n="nav.langSoon" data-i18n-title="nav.langTitle" title="Español (soporte multi-idioma previsto)">ES</span>
        <button type="button" class="icon-btn" data-theme-toggle data-i18n-aria="nav.themeToggle" aria-label="Cambiar tema claro/oscuro"></button>
        <button type="button" class="icon-btn mobile-toggle" id="mobile-toggle" aria-expanded="false" aria-controls="site-nav" aria-label="Menú">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>
        </button>
      </div>
    </div>
  `;
  return header;
}

function renderFooter() {
  const footer = document.createElement('footer');
  footer.className = 'site-footer';
  footer.innerHTML = `
    <div class="container site-footer__inner">
      <div class="site-footer__meta">
        <span>canas.com.ar · ${new Date().getFullYear()}</span>
      </div>
      <button type="button" class="btn-ghost" data-open-contact data-i18n="footer.contactBtn">Enviar mensaje</button>
    </div>
  `;
  return footer;
}

function renderContactModal() {
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.id = 'contact-modal';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  wrap.setAttribute('aria-labelledby', 'contact-modal-title');

  const isConfigured = Boolean(CONTACT_CONFIG.web3formsKey);

  wrap.innerHTML = `
    <div class="modal-dialog">
      <div class="modal-head">
        <div>
          <span class="eyebrow" data-i18n="contact.eyebrow">MENSAJE DIRECTO</span>
          <h2 class="modal-title" id="contact-modal-title" data-i18n="contact.title">Contacto</h2>
        </div>
        <button type="button" class="contact-close-btn" data-close-contact aria-label="Cerrar formulario de contacto" title="Cerrar (Esc)">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>

      <p style="margin:0 0 1.25rem; color:var(--ink-secondary); font-size:0.92rem;" data-i18n="contact.desc">
        Completá tu nombre, al menos un medio de respuesta (email o teléfono) y tu mensaje.
      </p>

      <form class="form-grid" id="contact-form" novalidate>
        <input type="checkbox" name="botcheck" style="display:none;" tabindex="-1" autocomplete="off">

        <div class="field">
          <label for="c-name" data-i18n="contact.nameLabel">Nombre</label>
          <input id="c-name" name="name" type="text" required autocomplete="name" data-i18n-placeholder="contact.namePlaceholder" placeholder="Tu nombre y apellido">
        </div>

        <div class="form-row-2">
          <div class="field">
            <label for="c-email" data-i18n="contact.emailLabel">Email</label>
            <input id="c-email" name="email" type="email" autocomplete="email" data-i18n-placeholder="contact.emailPlaceholder" placeholder="nombre@ejemplo.com">
          </div>
          <div class="field">
            <label for="c-phone" data-i18n="contact.phoneLabel">Teléfono</label>
            <input id="c-phone" name="phone" type="tel" autocomplete="tel" data-i18n-placeholder="contact.phonePlaceholder" placeholder="+54 9 ...">
          </div>
        </div>
        <p class="field-hint" data-i18n="contact.channelHint">Obligatorio completar al menos Email o Teléfono (el segundo es opcional).</p>

        <div class="field">
          <label for="c-message" data-i18n="contact.messageLabel">Mensaje</label>
          <textarea id="c-message" name="message" required data-i18n-placeholder="contact.messagePlaceholder" placeholder="Contame brevemente..."></textarea>
        </div>

        <div class="captcha-box">
          <span class="mono" style="font-size:0.72rem; letter-spacing:0.06em; text-transform:uppercase; color:var(--ink-secondary);" data-i18n="contact.captchaLabel">Verificación anti-bots</span>
          ${isConfigured
            ? `<div class="h-captcha" data-captcha="true" data-sitekey="${CONTACT_CONFIG.hcaptchaSiteKey}"></div>`
            : `<div class="captcha-fallback">
                <span class="captcha-fallback__prompt" id="math-captcha-prompt"></span>
                <input class="captcha-fallback__input" id="math-captcha-input" type="text" inputmode="numeric" autocomplete="off" placeholder="?" aria-label="Resultado verificación">
               </div>
               <div class="mono" style="font-size:0.7rem; color:var(--ink-muted);" data-i18n="contact.configNote">
                 Formulario listo para conectar con contactoweb@canas.com.ar mediante tu Access Key gratuita de Web3Forms.
               </div>`
          }
        </div>

        <div class="form-status" id="contact-status" role="alert"></div>

        <div style="display:flex; justify-content:flex-end; gap:0.65rem; margin-top:0.25rem;">
          <button type="button" class="btn-ghost" data-close-contact data-i18n="contact.close">Cerrar</button>
          <button type="submit" class="btn-primary" id="contact-submit" data-i18n="contact.submit">Enviar mensaje</button>
        </div>
      </form>
    </div>
  `;
  return wrap;
}

export function bindContactForm({ form, statusEl, submitBtn, captchaHost }) {
  let expectedSum = 0;
  const isConfigured = Boolean(CONTACT_CONFIG.web3formsKey);

  if (captchaHost) {
    captchaHost.innerHTML = isConfigured
      ? `<div class="h-captcha" data-captcha="true" data-sitekey="${CONTACT_CONFIG.hcaptchaSiteKey}"></div>`
      : `<div class="captcha-fallback">
           <span class="captcha-fallback__prompt" data-math-prompt></span>
           <input class="captcha-fallback__input" data-math-input type="text" inputmode="numeric" autocomplete="off" placeholder="?" aria-label="Resultado verificación">
         </div>
         <div class="mono" style="font-size:0.65rem; color:var(--ink-muted);">
           Verificación anti-bots activa (modo beta local).
         </div>`;
  }

  function refreshMathCaptcha() {
    const promptEl = form.querySelector('[data-math-prompt], #math-captcha-prompt');
    const inputEl = form.querySelector('[data-math-input], #math-captcha-input');
    if (!promptEl || !inputEl) return;
    const a = Math.floor(Math.random() * 8) + 2;
    const b = Math.floor(Math.random() * 7) + 2;
    expectedSum = a + b;
    promptEl.textContent = `Anti-bots: ¿${a} + ${b}?`;
    inputEl.value = '';
  }

  function showStatus(type, msg) {
    statusEl.className = `form-status ${type === 'error' ? 'is-error' : 'is-success'}`;
    statusEl.textContent = msg;
  }

  refreshMathCaptcha();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = form.name.value.trim();
    const email = form.email.value.trim();
    const phone = form.phone.value.trim();
    const message = form.message.value.trim();

    if (!name) return showStatus('error', t('contact.errName', 'Por favor ingresá tu nombre.'));
    if (!email && !phone) return showStatus('error', t('contact.errContact', 'Ingresá al menos un email o teléfono.'));
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return showStatus('error', t('contact.errEmail', 'El formato del email no parece válido.'));
    }
    if (!message) return showStatus('error', t('contact.errMessage', 'Escribí un mensaje antes de enviar.'));

    if (isConfigured) {
      const captchaResp = form.querySelector('textarea[name="h-captcha-response"]')?.value;
      if (!captchaResp) return showStatus('error', t('contact.errCaptcha', 'Completá el CAPTCHA.'));

      submitBtn.disabled = true;
      const origLabel = submitBtn.textContent;
      submitBtn.textContent = t('contact.sending', 'Enviando...');
      try {
        const res = await fetch('https://api.web3forms.com/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            access_key: CONTACT_CONFIG.web3formsKey,
            subject: `Nuevo mensaje desde canas.com.ar — ${name}`,
            from_name: name,
            email: email || 'sin-email@canas.com.ar',
            phone: phone || 'No informado',
            message,
            'h-captcha-response': captchaResp
          })
        });
        const data = await res.json();
        if (data.success) {
          showStatus('success', t('contact.successMsg', 'Mensaje enviado correctamente.'));
          form.reset();
        } else {
          showStatus('error', data.message || 'No se pudo enviar el mensaje.');
        }
      } catch {
        showStatus('error', 'Error de red al enviar el mensaje.');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = origLabel;
      }
    } else {
      const inputEl = form.querySelector('[data-math-input], #math-captcha-input');
      const answer = Number(inputEl?.value.trim());
      if (answer !== expectedSum) {
        refreshMathCaptcha();
        return showStatus('error', t('contact.errCaptcha', 'Verificación incorrecta.'));
      }
      showStatus(
        'success',
        `Validación OK (${name}). Falta pegar tu Access Key de Web3Forms en assets/js/shell.js para enviar a ${CONTACT_CONFIG.recipient}.`
      );
      form.reset();
      refreshMathCaptcha();
    }
  });

  return {
    resetView() {
      statusEl.className = 'form-status';
      statusEl.textContent = '';
      refreshMathCaptcha();
    }
  };
}

function wireContactTriggers(basePath) {
  const hasNativeSpatialContact = Boolean(document.getElementById('tm-contact-window'));

  if (CONTACT_CONFIG.web3formsKey) {
    const s = document.createElement('script');
    s.src = 'https://web3forms.com/client/script.js';
    s.async = true;
    s.defer = true;
    document.head.appendChild(s);
  }

  document.querySelectorAll('[data-open-contact]').forEach((btn) =>
    btn.addEventListener('click', () => {
      if (hasNativeSpatialContact) {
        window.dispatchEvent(new CustomEvent('rfc:toggle-home-contact'));
      } else {
        window.location.href = `${basePath || './'}?contacto=1`;
      }
    })
  );
}

export async function initShell({ basePath = '', activePage = 'home', hideFooter = false } = {}) {
  const header = renderHeader(basePath, activePage);

  document.body.prepend(header);
  if (!hideFooter) {
    const footer = renderFooter();
    document.body.append(footer);
  }

  initTheme();

  header.querySelector('[data-theme-toggle]')?.addEventListener('click', toggleTheme);

  const mobileBtn = header.querySelector('#mobile-toggle');
  const nav = header.querySelector('#site-nav');
  mobileBtn?.addEventListener('click', () => {
    const open = nav.classList.toggle('is-open');
    mobileBtn.setAttribute('aria-expanded', String(open));
  });

  await initI18n(basePath, 'es');
  applyTranslations(document);
  wireContactTriggers(basePath);
}
