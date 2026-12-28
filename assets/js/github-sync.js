/* ==========================================================================
   GitHub Direct Sync Engine — Atomic Multi-File Commits via Git Data API
   Reads encrypted sync config from data/sync.enc.json using the active
   PBKDF2/AES-256-GCM admin session. Plaintext token never touches the repo.
   ========================================================================== */

import { decryptJsonVault } from './auth.js';

let cachedConfig = null;

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function dataUrlToBase64(dataUrl) {
  const idx = String(dataUrl || '').indexOf(',');
  return idx !== -1 ? dataUrl.slice(idx + 1) : String(dataUrl || '');
}

async function getSyncConfig(basePath = '../../') {
  if (cachedConfig) return cachedConfig;
  const res = await fetch(`${basePath}data/sync.enc.json?t=${Date.now()}`);
  if (!res.ok) {
    throw new Error('No se encontró data/sync.enc.json para sincronizar con GitHub.');
  }
  const vault = await res.json();
  const cfg = await decryptJsonVault(vault);
  if (!cfg || !cfg.owner || !cfg.repo || !cfg.token) {
    throw new Error('Configuración de sincronización inválida.');
  }
  cachedConfig = cfg;
  return cfg;
}

export function clearSyncConfigCache() {
  cachedConfig = null;
}

async function ghFetch(cfg, endpoint, options = {}) {
  const url = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/${endpoint}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      if (errBody?.message) detail = `${res.status}: ${errBody.message}`;
    } catch { /* ignore */ }
    throw new Error(`Error de GitHub (${detail})`);
  }
  return await res.json();
}

/**
 * Fetch the latest committed raw file directly from GitHub API (bypasses GitHub Pages CDN cache!)
 * so right after clicking Save, refreshing the editor always loads the newest committed version.
 */
export async function fetchRepoJsonLatest(filePath, basePath = '../../') {
  try {
    const cfg = await getSyncConfig(basePath);
    const data = await ghFetch(
      cfg,
      `contents/${filePath}?ref=${encodeURIComponent(cfg.branch || 'main')}&t=${Date.now()}`,
      { method: 'GET' }
    );
    if (data && data.content) {
      const cleanB64 = data.content.replace(/\s+/g, '');
      const bin = atob(cleanB64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return JSON.parse(new TextDecoder().decode(bytes));
    }
  } catch {
    // Fallback to static URL if API is unreachable or file is > 1MB
  }
  const res = await fetch(`${basePath}${filePath}?t=${Date.now()}`);
  if (!res.ok) return null;
  return await res.json();
}

/**
 * Commit one or more files atomically to GitHub main branch in a single commit.
 * files: Array<{ path: string, content?: string, base64?: string }>
 */
export async function commitFilesToGitHub(files, message, basePath = '../../') {
  const cfg = await getSyncConfig(basePath);
  const branch = cfg.branch || 'main';

  // 1. Get latest HEAD commit SHA
  const ref = await ghFetch(cfg, `git/ref/heads/${encodeURIComponent(branch)}?t=${Date.now()}`, { method: 'GET' });
  const parentCommitSha = ref.object.sha;

  // 2. Get parent commit's tree SHA
  const parentCommit = await ghFetch(cfg, `git/commits/${parentCommitSha}`, { method: 'GET' });
  const baseTreeSha = parentCommit.tree.sha;

  // 3. Create blobs for each modified/new file
  const treeEntries = [];
  for (const f of files) {
    const b64 = f.base64 !== undefined ? f.base64 : utf8ToBase64(f.content ?? '');
    const blob = await ghFetch(cfg, 'git/blobs', {
      method: 'POST',
      body: JSON.stringify({ content: b64, encoding: 'base64' })
    });
    treeEntries.push({
      path: f.path.replace(/^\/+/, ''),
      mode: '100644',
      type: 'blob',
      sha: blob.sha
    });
  }

  // 4. Create new tree layered on top of base_tree
  const newTree = await ghFetch(cfg, 'git/trees', {
    method: 'POST',
    body: JSON.stringify({ base_tree: baseTreeSha, tree: treeEntries })
  });

  // 5. Create commit
  const newCommit = await ghFetch(cfg, 'git/commits', {
    method: 'POST',
    body: JSON.stringify({
      message,
      tree: newTree.sha,
      parents: [parentCommitSha]
    })
  });

  // 6. Fast-forward branch ref
  await ghFetch(cfg, `git/refs/heads/${encodeURIComponent(branch)}`, {
    method: 'PATCH',
    body: JSON.stringify({ sha: newCommit.sha, force: false })
  });

  return {
    sha: newCommit.sha,
    shortSha: newCommit.sha.slice(0, 7),
    url: `https://github.com/${cfg.owner}/${cfg.repo}/commit/${newCommit.sha}`
  };
}
