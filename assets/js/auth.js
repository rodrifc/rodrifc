/* ==========================================================================
   Shared Editorial Auth Gate + AES-256-GCM Encrypted Drafts Vault
   Salted PBKDF2-HMAC-SHA256 (310,000 iters) + Web Crypto AES-256-GCM.
   Plaintext username & password are NEVER stored in the repository.
   ========================================================================== */

const AUTH_VERIFIER = {
  saltHex: 'b103640d92b061422a2eb81c53ced239',
  hashHex: '8474044e41f723ca816072de19567d5d05fdc00edfe458d7cdc6980754edddb2',
  iterations: 310000
};

export const ADMIN_SESSION_KEY = 'rfc-admin-editor-v2-unlocked';
const ADMIN_SECRET_KEY = 'rfc-admin-editor-v2-secret';

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

function bytesToHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bytesToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < arr.length; i += chunk) {
    binary += String.fromCharCode(...arr.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function timingSafeEqualHex(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function buildCombinedSecret(username, password) {
  return `${String(username || '').trim().toLowerCase()}:${String(password || '')}`;
}

export async function verifyAdminCredentials(username, password) {
  const combined = buildCombinedSecret(username, password);
  const enc = new TextEncoder().encode(combined);
  const keyMaterial = await crypto.subtle.importKey('raw', enc, 'PBKDF2', false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(AUTH_VERIFIER.saltHex),
      iterations: AUTH_VERIFIER.iterations,
      hash: 'SHA-256'
    },
    keyMaterial,
    256
  );
  return timingSafeEqualHex(bytesToHex(derived), AUTH_VERIFIER.hashHex);
}

async function deriveVaultAesKey(secretStr, saltBytes, iterations = AUTH_VERIFIER.iterations) {
  const enc = new TextEncoder().encode(secretStr);
  const keyMaterial = await crypto.subtle.importKey('raw', enc, 'PBKDF2', false, ['deriveKey']);
  return await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256'
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

function getActiveSessionSecret() {
  return sessionStorage.getItem(ADMIN_SECRET_KEY) || '';
}

export async function encryptJsonVault(obj) {
  const secret = getActiveSessionSecret();
  if (!secret) throw new Error('Sesión sin clave de bóveda. Volvé a iniciar sesión.');

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveVaultAesKey(secret, salt, AUTH_VERIFIER.iterations);
  const plaintext = new TextEncoder().encode(JSON.stringify(obj));

  const ciphertextBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, tagLength: 128 },
    key,
    plaintext
  );

  return {
    v: 1,
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: AUTH_VERIFIER.iterations,
    saltHex: bytesToHex(salt),
    ivHex: bytesToHex(iv),
    ct: bytesToBase64(new Uint8Array(ciphertextBuf))
  };
}

export async function decryptJsonVault(vault) {
  if (!vault || !vault.ct || !vault.saltHex || !vault.ivHex) {
    return { drafts: [], order: [] };
  }
  const secret = getActiveSessionSecret();
  if (!secret) throw new Error('Sesión sin clave de bóveda. Volvé a iniciar sesión.');

  const salt = hexToBytes(vault.saltHex);
  const iv = hexToBytes(vault.ivHex);
  const iters = Number(vault.iterations) || AUTH_VERIFIER.iterations;
  const key = await deriveVaultAesKey(secret, salt, iters);
  const ctBytes = base64ToBytes(vault.ct);

  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv, tagLength: 128 },
    key,
    ctBytes
  );
  return JSON.parse(new TextDecoder().decode(plainBuf));
}

export function isAdminUnlocked() {
  return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1' && Boolean(getActiveSessionSecret());
}

export function lockAdminSession() {
  sessionStorage.removeItem(ADMIN_SESSION_KEY);
  sessionStorage.removeItem(ADMIN_SECRET_KEY);
}

export function wireAuthGate({
  formId = 'auth-form',
  userId = 'auth-user',
  inputId = 'auth-password',
  statusId = 'auth-status',
  submitId = 'auth-submit',
  onUnlock
}) {
  if (isAdminUnlocked()) {
    onUnlock();
    return;
  }

  let failedAttempts = 0;
  const form = document.getElementById(formId);
  const userInput = document.getElementById(userId);
  const pwInput = document.getElementById(inputId);
  const statusEl = document.getElementById(statusId);
  const submitBtn = document.getElementById(submitId);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const userVal = userInput ? userInput.value.trim() : '';
    const pwVal = pwInput ? pwInput.value : '';
    if (!userVal || !pwVal) {
      statusEl.className = 'form-status is-error';
      statusEl.textContent = 'Ingresá usuario y clave.';
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Verificando...';
    statusEl.className = 'form-status';
    statusEl.textContent = '';

    const ok = await verifyAdminCredentials(userVal, pwVal);
    if (ok) {
      sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
      sessionStorage.setItem(ADMIN_SECRET_KEY, buildCombinedSecret(userVal, pwVal));
      onUnlock();
    } else {
      failedAttempts++;
      const delayMs = Math.min(8000, failedAttempts * 1000);
      statusEl.className = 'form-status is-error';
      statusEl.textContent = 'Usuario o clave incorrectos.';
      pwInput.value = '';
      setTimeout(() => {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Desbloquear editor';
        pwInput.focus();
      }, delayMs);
    }
  });
}
