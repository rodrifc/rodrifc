/* ==========================================================================
   RFC-LAB // SLOT 03 — TTS_SYNTH.UTL
   Universal Neural TTS (Piper WASM local with es_AR-daniela-high)
   + Optional Microsoft Cloud Voices (Microsoft Edge only)
   + Client-side document extraction (.txt, .pdf, .docx, .epub, .fb2, .zip)
   + Custom pronunciation lexicon (.lexx)
   ========================================================================== */

const HF_PIPER_BASE = 'https://huggingface.co/rhasspy/piper-voices/resolve/main';
const ONNX_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/';
const PIPER_WASM_BASE = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize';
const LAMEJS_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/lamejs/1.2.1/lame.min.js';
const CACHE_NAME = 'rfc-lab-piper-models-v1';

const PIPER_VOICES = {
  'es_AR-daniela-high': {
    label: 'Español (Argentina) — Daniela · Rioplatense [Recomendada]',
    path: 'es/es_AR/daniela/high/es_AR-daniela-high.onnx',
    sizeHint: '~109 MB'
  },
  'es_MX-claude-high': {
    label: 'Español (México) — Claude · Alta calidad',
    path: 'es/es_MX/claude/high/es_MX-claude-high.onnx',
    sizeHint: '~109 MB'
  },
  'es_ES-davefx-medium': {
    label: 'Español (España) — Davefx · Media',
    path: 'es/es_ES/davefx/medium/es_ES-davefx-medium.onnx',
    sizeHint: '~60 MB'
  },
  'es_ES-sharvard-medium': {
    label: 'Español (España) — Sharvard · Media',
    path: 'es/es_ES/sharvard/medium/es_ES-sharvard-medium.onnx',
    sizeHint: '~60 MB'
  },
  'en_US-lessac-medium': {
    label: 'Inglés (EE.UU.) — Lessac · Media',
    path: 'en/en_US/lessac/medium/en_US-lessac-medium.onnx',
    sizeHint: '~60 MB'
  }
};

const EDGE_VOICES = [
  { group: 'Español (Argentina · Solo Edge)', value: 'es-AR, ElenaNeural', label: 'Argentina — Elena Neural [Solo Edge]' },
  { group: 'Español (Argentina · Solo Edge)', value: 'es-AR, TomasNeural', label: 'Argentina — Tomás Neural [Solo Edge]' },
  { group: 'Español (Otras variantes · Solo Edge)', value: 'es-UY, MateoNeural', label: 'Uruguay — Mateo Neural [Solo Edge]' },
  { group: 'Español (Otras variantes · Solo Edge)', value: 'es-UY, ValentinaNeural', label: 'Uruguay — Valentina Neural [Solo Edge]' },
  { group: 'Español (Otras variantes · Solo Edge)', value: 'es-CL, CatalinaNeural', label: 'Chile — Catalina Neural [Solo Edge]' },
  { group: 'Español (Otras variantes · Solo Edge)', value: 'es-CL, LorenzoNeural', label: 'Chile — Lorenzo Neural [Solo Edge]' },
  { group: 'Español (Otras variantes · Solo Edge)', value: 'es-CO, SalomeNeural', label: 'Colombia — Salomé Neural [Solo Edge]' },
  { group: 'Español (Otras variantes · Solo Edge)', value: 'es-CO, GonzaloNeural', label: 'Colombia — Gonzalo Neural [Solo Edge]' },
  { group: 'Español (Otras variantes · Solo Edge)', value: 'es-MX, DaliaNeural', label: 'México — Dalia Neural [Solo Edge]' },
  { group: 'Español (Otras variantes · Solo Edge)', value: 'es-MX, JorgeNeural', label: 'México — Jorge Neural [Solo Edge]' },
  { group: 'Español (Otras variantes · Solo Edge)', value: 'es-ES, ElviraNeural', label: 'España — Elvira Neural [Solo Edge]' },
  { group: 'Español (Otras variantes · Solo Edge)', value: 'es-ES, AlvaroNeural', label: 'España — Álvaro Neural [Solo Edge]' },
  { group: 'Inglés (Solo Edge)', value: 'en-US, AnaNeural', label: 'EE.UU. — Ana Neural [Solo Edge]' },
  { group: 'Inglés (Solo Edge)', value: 'en-US, GuyNeural', label: 'EE.UU. — Guy Neural [Solo Edge]' },
  { group: 'Inglés (Solo Edge)', value: 'en-GB, LibbyNeural', label: 'Reino Unido — Libby Neural [Solo Edge]' }
];

const SAMPLE_TEXT =
  '¡Hola! Estás probando el sintetizador de texto a voz integrado en el laboratorio de canas.com.ar. ' +
  'Podés escribir cualquier texto o arrastrar un documento PDF, Word o EPUB para escucharlo y descargar el audio directamente desde tu navegador.';

const loadedScripts = new Map();

function loadExternalScript(src) {
  if (loadedScripts.has(src)) return loadedScripts.get(src);
  const promise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing && existing.dataset.loaded === '1') {
      resolve();
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.onload = () => {
      s.dataset.loaded = '1';
      resolve();
    };
    s.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
    document.head.appendChild(s);
  });
  loadedScripts.set(src, promise);
  return promise;
}

/* ==========================================================================
   TEXT PREPROCESSING (.lexx + punctuation rules + smart chunking)
   ========================================================================== */

function preprocessText(rawText, { lexxRules = [], pointsMode = 'none', pointsVer = 'V1' } = {}) {
  let text = String(rawText || '').replace(/\r\n/g, '\n');
  text = text
    .replace(/[~\|\*\^]/g, '-')
    .replace(/\\/g, '/')
    .replace(/&/g, ' y ')
    .replace(/</g, '(')
    .replace(/>/g, ')');

  // Apply custom .lexx pronunciation rules
  for (const rawRule of lexxRules) {
    const rule = rawRule.trim();
    if (!rule || rule.startsWith('#')) continue;
    const normalized = rule.replace(/[“”]/g, '"');
    const regexMatch = normalized.match(/^regex"(.*)"="(.*)"$/);
    if (regexMatch) {
      try {
        const re = new RegExp(regexMatch[1], 'g');
        const rep = regexMatch[2].replace(/\\r/g, '\r').replace(/\\n/g, '\n');
        text = text.replace(re, rep);
      } catch { /* ignore malformed regex */ }
      continue;
    }
    if (normalized.startsWith('"')) {
      const parts = normalized.replaceAll('"', '').split('=');
      if (parts.length === 2 && parts[0]) {
        text = text.replaceAll(parts[0], parts[1]);
      }
    } else if (normalized.includes('=')) {
      const parts = normalized.split('=');
      if (parts.length === 2 && parts[0].trim()) {
        const escaped = parts[0].trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(`(^|\\s)${escaped}(?=\\s|$)`, 'gi');
        text = text.replace(re, `$1${parts[1].trim()}`);
      }
    }
  }

  // Punctuation replacement (fixes legacy string mismatch bug)
  if (pointsMode && pointsMode !== 'none') {
    if (pointsMode === 'lines') {
      text = text.replace(/\./g, '\n\n\n');
    } else {
      const rep = pointsMode;
      if (pointsVer === 'V1') {
        text = text.replace(/\./g, rep);
      } else if (pointsVer === 'V2') {
        text = text.replace(/\.[ \t]+\n/g, '.\n').replace(/\.(?!\n)/g, rep);
      } else if (pointsVer === 'V3') {
        text = text.replace(/\.[ \t]+\n/g, '.\n').replace(/\.[ \t]/g, `${rep} `);
      }
    }
  }

  return text.trim();
}

function splitIntoChunks(text, maxChars = 420) {
  const paragraphs = text.split(/\n{2,}/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const chunks = [];

  for (const para of paragraphs) {
    if (para.length <= maxChars) {
      chunks.push(para);
      continue;
    }
    // Split on sentence boundaries first
    const sentences = para.match(/[^.!?…]+[.!?…]*\s*/g) || [para];
    let current = '';
    for (const s of sentences) {
      const clean = s.trim();
      if (!clean) continue;
      if ((current + ' ' + clean).trim().length <= maxChars) {
        current = (current + ' ' + clean).trim();
      } else {
        if (current) chunks.push(current);
        if (clean.length <= maxChars) {
          current = clean;
        } else {
          // Hard wrap very long sentence on spaces
          const words = clean.split(' ');
          let buf = '';
          for (const w of words) {
            if ((buf + ' ' + w).trim().length > maxChars && buf) {
              chunks.push(buf.trim());
              buf = w;
            } else {
              buf = (buf + ' ' + w).trim();
            }
          }
          current = buf;
        }
      }
    }
    if (current) chunks.push(current);
  }
  return chunks.filter((c) => /[\p{L}\p{N}]/u.test(c));
}

/* ==========================================================================
   DOCUMENT EXTRACTION (Lazy-loaded: TXT, PDF, DOCX, EPUB, FB2, ZIP)
   ========================================================================== */

async function ensureJSZip() {
  if (!window.JSZip) {
    await loadExternalScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
  }
  return window.JSZip;
}

function parseFb2String(fb2String) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(fb2String.replace(/<p>/g, '\n<p>'), 'application/xml');
  const body = doc.getElementsByTagName('body')[0];
  if (!body) return '';
  const sections = body.getElementsByTagName('section');
  let out = '';
  for (let i = 0; i < sections.length; i++) {
    out += `${sections[i].textContent}\n\n`;
  }
  return out.trim();
}

async function extractEpub(fileOrBuf) {
  const JSZip = await ensureJSZip();
  const zip = await JSZip.loadAsync(fileOrBuf);
  const parser = new DOMParser();
  let tocPath = '';
  let tocEntry = null;

  zip.forEach((rel, entry) => {
    if (entry.name.toLowerCase().endsWith('.ncx')) {
      tocPath = rel.slice(0, rel.lastIndexOf('/') + 1);
      tocEntry = entry;
    }
  });

  const htmlEntries = [];
  if (tocEntry) {
    const tocXml = await tocEntry.async('text');
    const tocDoc = parser.parseFromString(tocXml, 'application/xml');
    const navPoints = tocDoc.getElementsByTagName('navPoint');
    const seen = new Set();
    for (let i = 0; i < navPoints.length; i++) {
      const contentEl = navPoints[i].getElementsByTagName('content')[0];
      if (!contentEl) continue;
      const src = tocPath + contentEl.getAttribute('src').split('#')[0];
      if (!seen.has(src)) {
        seen.add(src);
        const f = zip.file(src);
        if (f) htmlEntries.push(f);
      }
    }
  }

  // Fallback for EPUB3 without toc.ncx
  if (!htmlEntries.length) {
    zip.forEach((_, entry) => {
      if (!entry.dir && /\.(x?html|htm)$/i.test(entry.name)) htmlEntries.push(entry);
    });
  }

  let out = '';
  for (const entry of htmlEntries) {
    const html = await entry.async('text');
    const doc = parser.parseFromString(html, 'application/xhtml+xml');
    const body = doc.querySelector('body') || doc.documentElement;
    if (body && body.textContent.trim()) {
      out += `${body.textContent.replace(/\s+\n/g, '\n').trim()}\n\n`;
    }
  }
  return out.trim();
}

async function extractDocumentText(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.txt') || name.endsWith('.ini') || name.endsWith('.md')) {
    return await file.text();
  }
  if (name.endsWith('.fb2')) {
    return parseFb2String(await file.text());
  }
  if (name.endsWith('.docx')) {
    if (!window.mammoth) {
      await loadExternalScript('https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js');
    }
    const res = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return res.value || '';
  }
  if (name.endsWith('.pdf')) {
    if (!window.pdfjsLib) {
      await loadExternalScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }
    const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    let out = '';
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();
      out += `${tc.items.map((it) => it.str).join(' ')}\n\n`;
    }
    return out.trim();
  }
  if (name.endsWith('.epub')) {
    return await extractEpub(file);
  }
  if (name.endsWith('.zip')) {
    const JSZip = await ensureJSZip();
    const zip = await JSZip.loadAsync(file);
    let combined = '';
    const entries = [];
    zip.forEach((_, entry) => {
      if (!entry.dir) entries.push(entry);
    });
    for (const entry of entries) {
      const low = entry.name.toLowerCase();
      if (low.endsWith('.txt')) {
        combined += `${await entry.async('text')}\n\n`;
      } else if (low.endsWith('.fb2')) {
        combined += `${parseFb2String(await entry.async('text'))}\n\n`;
      } else if (low.endsWith('.epub')) {
        combined += `${await extractEpub(await entry.async('arraybuffer'))}\n\n`;
      }
    }
    return combined.trim();
  }
  throw new Error('Formato no soportado. Usá TXT, PDF, DOCX, EPUB, FB2 o ZIP.');
}

/* ==========================================================================
   AUDIO ENCODER (Float32 PCM -> 128 kbps Mono MP3 via lamejs, WAV fallback)
   ========================================================================== */

function encodePcmToWav(floatSamples, sampleRate) {
  const numSamples = floatSamples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, floatSamples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

async function encodePcmToMp3(floatSamples, sampleRate, kbps = 128) {
  if (!window.lamejs) {
    await loadExternalScript(LAMEJS_CDN);
  }
  const int16 = new Int16Array(floatSamples.length);
  for (let i = 0; i < floatSamples.length; i++) {
    const s = Math.max(-1, Math.min(1, floatSamples[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }

  const encoder = new window.lamejs.Mp3Encoder(1, sampleRate, kbps);
  const mp3Parts = [];
  const blockSize = 1152;

  for (let i = 0; i < int16.length; i += blockSize) {
    const chunk = int16.subarray(i, i + blockSize);
    const encoded = encoder.encodeBuffer(chunk);
    if (encoded.length > 0) mp3Parts.push(new Uint8Array(encoded));
  }
  const tail = encoder.flush();
  if (tail.length > 0) mp3Parts.push(new Uint8Array(tail));

  return new Blob(mp3Parts, { type: 'audio/mpeg' });
}

/* ==========================================================================
   ENGINE 1 — PIPER LOCAL NEURAL TTS (WASM / ONNX · Works in ALL Browsers)
   ========================================================================== */

class PiperLocalEngine {
  constructor() {
    this.activeVoiceId = null;
    this.modelConfig = null;
    this.ortSession = null;
  }

  async listCachedVoices() {
    if (!('caches' in window)) return [];
    try {
      const cache = await caches.open(CACHE_NAME);
      const keys = await cache.keys();
      const cached = [];
      for (const [id, info] of Object.entries(PIPER_VOICES)) {
        const onnxUrl = `${HF_PIPER_BASE}/${info.path}`;
        if (keys.some((req) => req.url === onnxUrl)) cached.push(id);
      }
      return cached;
    } catch {
      return [];
    }
  }

  async clearCache() {
    if ('caches' in window) {
      await caches.delete(CACHE_NAME);
    }
    this.activeVoiceId = null;
    this.modelConfig = null;
    this.ortSession = null;
  }

  async fetchWithCache(url, onProgress, signal) {
    let cache = null;
    if ('caches' in window) {
      try {
        cache = await caches.open(CACHE_NAME);
        const cachedResp = await cache.match(url);
        if (cachedResp) {
          if (onProgress) onProgress(1, 1, true);
          return await cachedResp.arrayBuffer();
        }
      } catch {
        cache = null;
      }
    }

    const response = await fetch(url, { signal, mode: 'cors' });
    if (!response.ok) {
      throw new Error(`Error al descargar recurso del modelo (${response.status})`);
    }

    const total = Number(response.headers.get('content-length')) || 0;
    const reader = response.body?.getReader();

    if (!reader) {
      const buf = await response.arrayBuffer();
      if (cache) {
        try { await cache.put(url, new Response(buf.slice(0))); } catch { /* quota */ }
      }
      if (onProgress) onProgress(buf.byteLength, buf.byteLength, false);
      return buf;
    }

    const chunks = [];
    let loaded = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      if (onProgress) onProgress(loaded, total, false);
    }

    const combined = new Uint8Array(loaded);
    let pos = 0;
    for (const c of chunks) {
      combined.set(c, pos);
      pos += c.byteLength;
    }

    if (cache) {
      try {
        await cache.put(url, new Response(combined.buffer.slice(0), {
          headers: { 'Content-Type': response.headers.get('content-type') || 'application/octet-stream' }
        }));
      } catch {
        // Ignore storage quota errors gracefully
      }
    }
    return combined.buffer;
  }

  async ensureRuntime() {
    if (!window.ort) {
      await loadExternalScript(`${ONNX_CDN}ort.min.js`);
      window.ort.env.wasm.wasmPaths = ONNX_CDN;
      // Single-threaded WASM works everywhere (including GitHub Pages without COOP/COEP headers)
      window.ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
    }
    if (!window.createPiperPhonemize) {
      await loadExternalScript(`${PIPER_WASM_BASE}.js`);
    }
  }

  async loadVoice(voiceId, { onLog, onProgress, signal }) {
    if (this.activeVoiceId === voiceId && this.ortSession && this.modelConfig) {
      return;
    }

    const meta = PIPER_VOICES[voiceId];
    if (!meta) throw new Error(`Voz Piper desconocida: ${voiceId}`);

    onLog('Cargando runtime neuronal WASM / ONNX...');
    await this.ensureRuntime();
    if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');

    const jsonUrl = `${HF_PIPER_BASE}/${meta.path}.json`;
    const onnxUrl = `${HF_PIPER_BASE}/${meta.path}`;

    onLog(`Obteniendo configuración de ${voiceId}...`);
    const configBuf = await this.fetchWithCache(jsonUrl, null, signal);
    const modelConfig = JSON.parse(new TextDecoder().decode(configBuf));

    onLog(`Cargando modelo ${voiceId} (${meta.sizeHint} · se guarda en caché local)...`);
    const modelBuf = await this.fetchWithCache(
      onnxUrl,
      (loaded, total, fromCache) => {
        if (fromCache) {
          onLog(`Modelo ${voiceId} recuperado desde caché local.`);
          onProgress?.(100, 'Modelo listo (caché local)');
        } else if (total > 0) {
          const pct = Math.min(99, Math.round((loaded / total) * 100));
          const mbLoaded = (loaded / 1048576).toFixed(1);
          const mbTotal = (total / 1048576).toFixed(1);
          onProgress?.(pct, `Descargando modelo: ${mbLoaded} / ${mbTotal} MB (${pct}%)`);
        }
      },
      signal
    );

    if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');

    onProgress?.(100, 'Inicializando sesión ONNX...');
    onLog('Inicializando red neuronal en el navegador...');

    if (this.ortSession && typeof this.ortSession.release === 'function') {
      try { await this.ortSession.release(); } catch { /* ignore */ }
    }

    this.ortSession = await window.ort.InferenceSession.create(modelBuf, {
      executionProviders: ['wasm']
    });
    this.modelConfig = modelConfig;
    this.activeVoiceId = voiceId;
  }

  async phonemize(text, espeakVoice) {
    const input = JSON.stringify([{ text: text.trim() }]);
    return await new Promise((resolve, reject) => {
      let resolved = false;
      window.createPiperPhonemize({
        print: (data) => {
          try {
            const parsed = JSON.parse(data);
            if (Array.isArray(parsed.phoneme_ids)) {
              resolved = true;
              resolve(parsed.phoneme_ids);
            }
          } catch (err) {
            if (!resolved) reject(err);
          }
        },
        printErr: () => { /* espeak diagnostic noise */ },
        locateFile: (url) => {
          if (url.endsWith('.wasm')) return `${PIPER_WASM_BASE}.wasm`;
          if (url.endsWith('.data')) return `${PIPER_WASM_BASE}.data`;
          return url;
        }
      }).then((mod) => {
        try {
          mod.callMain([
            '-l',
            espeakVoice,
            '--input',
            input,
            '--espeak_data',
            '/espeak-ng-data'
          ]);
          if (!resolved) reject(new Error('El fonetizador no devolvió fonemas para este fragmento.'));
        } catch (err) {
          if (!resolved) reject(err);
        }
      }).catch(reject);
    });
  }

  async synthesize(text, { voiceId, ratePercent = 0, onLog, onProgress, signal }) {
    await this.loadVoice(voiceId, { onLog, onProgress, signal });

    const chunks = splitIntoChunks(text, 340);
    if (!chunks.length) throw new Error('No se encontró texto pronunciable.');

    const cfg = this.modelConfig;
    const sampleRate = cfg.audio?.sample_rate || 22050;
    const noiseScale = cfg.inference?.noise_scale ?? 0.667;
    const baseLengthScale = cfg.inference?.length_scale ?? 1.0;
    const noiseW = cfg.inference?.noise_w ?? 0.8;
    const espeakVoice = cfg.espeak?.voice || 'es-419';
    const hasSpeakers = cfg.speaker_id_map && Object.keys(cfg.speaker_id_map).length > 0;

    // Rate mapping: +50% faster -> speed 1.5 -> lengthScale / 1.5
    const speedFactor = Math.max(0.5, Math.min(1.8, 1 + ratePercent / 100));
    const lengthScale = baseLengthScale / speedFactor;

    const pauseSamples = new Float32Array(Math.round(sampleRate * 0.22));
    const pcmSegments = [];
    let totalSamples = 0;

    onLog(`Sintetizando ${chunks.length} ${chunks.length === 1 ? 'fragmento' : 'fragmentos'} en CPU local...`);

    for (let i = 0; i < chunks.length; i++) {
      if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
      const pct = Math.round((i / chunks.length) * 100);
      onProgress?.(pct, `Sintetizando fragmento ${i + 1} / ${chunks.length}...`);

      const phonemeIds = await this.phonemize(chunks[i], espeakVoice);
      if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');

      const inputIds = BigInt64Array.from(phonemeIds.map((id) => BigInt(id)));
      const feeds = {
        input: new window.ort.Tensor('int64', inputIds, [1, inputIds.length]),
        input_lengths: new window.ort.Tensor('int64', BigInt64Array.from([BigInt(inputIds.length)]), [1]),
        scales: new window.ort.Tensor('float32', Float32Array.from([noiseScale, lengthScale, noiseW]), [3])
      };
      if (hasSpeakers) {
        feeds.sid = new window.ort.Tensor('int64', BigInt64Array.from([0n]), [1]);
      }

      const result = await this.ortSession.run(feeds);
      const pcm = result.output.data;
      pcmSegments.push(pcm);
      totalSamples += pcm.length;

      if (i < chunks.length - 1) {
        pcmSegments.push(pauseSamples);
        totalSamples += pauseSamples.length;
      }
      onLog(`Fragmento ${String(i + 1).padStart(3, '0')} / ${String(chunks.length).padStart(3, '0')} listo.`);
    }

    onProgress?.(96, 'Codificando audio en MP3...');
    onLog('Codificando audio a MP3 (128 kbps)...');
    const merged = new Float32Array(totalSamples);
    let offset = 0;
    for (const seg of pcmSegments) {
      merged.set(seg, offset);
      offset += seg.length;
    }

    let blob;
    let ext = 'mp3';
    let mime = 'audio/mpeg';
    try {
      blob = await encodePcmToMp3(merged, sampleRate, 128);
    } catch (encErr) {
      onLog(`No se pudo cargar el codificador MP3 (${encErr.message}). Generando WAV alternativo.`);
      blob = encodePcmToWav(merged, sampleRate);
      ext = 'wav';
      mime = 'audio/wav';
    }

    onProgress?.(100, `Archivo ${ext.toUpperCase()} listo`);
    return {
      blob,
      ext,
      mime,
      sampleRate,
      durationSec: totalSamples / sampleRate
    };
  }
}

/* ==========================================================================
   ENGINE 2 — MICROSOFT CLOUD TTS (Legacy WebSocket · Microsoft Edge Only)
   ========================================================================== */

const AUDIO_SEP = new TextEncoder().encode('Path:audio\r\n');

function findBytes(haystack, needle) {
  for (let i = 0; i <= haystack.length - needle.length; i++) {
    let ok = true;
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) { ok = false; break; }
    }
    if (ok) return i;
  }
  return -1;
}

async function sha256HexUpper(str) {
  const data = new TextEncoder().encode(str);
  const hashBuf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

function makeUuidNoDash() {
  return 'xxxxxxxxxxxx4xxxyxxxxxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

async function generateSecMsGec() {
  const WIN_EPOCH = 11644473600;
  const TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
  let ticks = Date.now() / 1000;
  ticks += WIN_EPOCH;
  ticks -= ticks % 300;
  ticks *= 1e7;
  return await sha256HexUpper(`${Math.floor(ticks)}${TRUSTED_CLIENT_TOKEN}`);
}

function escapeXml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function synthesizeEdgeChunk(chunkText, { voiceName, rateStr, pitchStr, signal }) {
  const secMsGec = await generateSecMsGec();
  const connId = makeUuidNoDash();
  const url =
    'wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1' +
    '?TrustedClientToken=6A5AA1D4EAFF4E9FB37E23D68491D6F4' +
    `&Sec-MS-GEC=${secMsGec}` +
    '&Sec-MS-GEC-Version=1-130.0.2849.68' +
    `&ConnectionId=${connId}`;

  return await new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Cancelado', 'AbortError'));
      return;
    }

    const ws = new WebSocket(url);
    const blobs = [];
    let settled = false;

    const onAbort = () => {
      try { ws.close(); } catch { /* ignore */ }
      if (!settled) {
        settled = true;
        reject(new DOMException('Cancelado', 'AbortError'));
      }
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    const cleanup = () => signal?.removeEventListener('abort', onAbort);

    ws.addEventListener('open', () => {
      const ts = new Date().toUTCString();
      ws.send(
        `X-Timestamp:${ts}\r\n` +
        'Content-Type:application/json; charset=utf-8\r\n' +
        'Path:speech.config\r\n\r\n' +
        '{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":false,"wordBoundaryEnabled":true},' +
        '"outputFormat":"audio-24khz-96kbitrate-mono-mp3"}}}}\r\n'
      );
      const ssml =
        `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='es-AR'>` +
        `<voice name='Microsoft Server Speech Text to Speech Voice (${voiceName})'>` +
        `<prosody pitch='${pitchStr}' rate='${rateStr}' volume='+0%'>${escapeXml(chunkText)}</prosody>` +
        `</voice></speak>`;
      ws.send(
        `X-RequestId:${makeUuidNoDash()}\r\n` +
        'Content-Type:application/ssml+xml\r\n' +
        `X-Timestamp:${ts}\r\n` +
        `Path:ssml\r\n\r\n${ssml}`
      );
    });

    ws.addEventListener('message', async (ev) => {
      const data = ev.data;
      if (data instanceof Blob) {
        blobs.push(data);
        return;
      }
      if (typeof data === 'string' && data.includes('Path:turn.end')) {
        try {
          const parts = [];
          let total = 0;
          for (const b of blobs) {
            const arr = new Uint8Array(await b.arrayBuffer());
            const idx = findBytes(arr, AUDIO_SEP);
            if (idx !== -1) {
              const slice = arr.subarray(idx + AUDIO_SEP.length);
              parts.push(slice);
              total += slice.length;
            }
          }
          const combined = new Uint8Array(total);
          let pos = 0;
          for (const p of parts) {
            combined.set(p, pos);
            pos += p.length;
          }
          settled = true;
          cleanup();
          ws.close();
          resolve(combined);
        } catch (err) {
          settled = true;
          cleanup();
          reject(err);
        }
      }
    });

    ws.addEventListener('error', () => {
      if (!settled) {
        settled = true;
        cleanup();
        reject(new Error('Microsoft rechazó la conexión WebSocket. Esta voz requiere Microsoft Edge.'));
      }
    });

    ws.addEventListener('close', () => {
      if (!settled) {
        settled = true;
        cleanup();
        reject(new Error('Conexión cerrada antes de completar el audio. Verificá que estés usando Microsoft Edge.'));
      }
    });
  });
}

async function synthesizeEdge(text, { voiceName, ratePercent = 0, pitchHz = 0, maxThreads = 4, onLog, onProgress, signal }) {
  const chunks = splitIntoChunks(text, 2400);
  if (!chunks.length) throw new Error('No se encontró texto pronunciable.');

  const rateStr = ratePercent >= 0 ? `+${ratePercent}%` : `${ratePercent}%`;
  const pitchStr = pitchHz >= 0 ? `+${pitchHz}Hz` : `${pitchHz}Hz`;
  const results = new Array(chunks.length);
  let completed = 0;
  let nextIdx = 0;
  const concurrency = Math.max(1, Math.min(maxThreads, chunks.length));

  onLog(`Conectando al servicio cloud de Microsoft (${chunks.length} ${chunks.length === 1 ? 'parte' : 'partes'})...`);

  async function worker() {
    while (nextIdx < chunks.length) {
      const idx = nextIdx++;
      if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
      results[idx] = await synthesizeEdgeChunk(chunks[idx], { voiceName, rateStr, pitchStr, signal });
      completed += 1;
      const pct = Math.round((completed / chunks.length) * 100);
      onProgress?.(pct, `Recibiendo audio ${completed} / ${chunks.length}...`);
      onLog(`Parte ${String(idx + 1).padStart(3, '0')} / ${String(chunks.length).padStart(3, '0')} completada.`);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  let totalLen = 0;
  for (const r of results) totalLen += r.length;
  const merged = new Uint8Array(totalLen);
  let offset = 0;
  for (const r of results) {
    merged.set(r, offset);
    offset += r.length;
  }

  return {
    blob: new Blob([merged.buffer], { type: 'audio/mpeg' }),
    ext: 'mp3',
    mime: 'audio/mpeg',
    sampleRate: 24000,
    durationSec: null
  };
}

/* ==========================================================================
   MODULE UI INITIALIZER
   ========================================================================== */

export function initTts() {
  const root = document.getElementById('tts-root');
  if (!root) return;

  const isEdge = /Edg\//.test(navigator.userAgent);
  const piper = new PiperLocalEngine();

  let lexxRules = [];
  let importedFileName = '';
  let currentAudioUrl = null;
  let currentDownloadName = 'audio-rfc.mp3';
  let abortController = null;
  let isBusy = false;

  // Build voice <optgroup> markup
  const piperOptions = Object.entries(PIPER_VOICES)
    .map(([id, v]) => `<option value="piper::${id}">${v.label}</option>`)
    .join('');

  const edgeGroups = {};
  for (const ev of EDGE_VOICES) {
    (edgeGroups[ev.group] ||= []).push(ev);
  }
  const edgeOptgroups = Object.entries(edgeGroups)
    .map(
      ([grp, list]) =>
        `<optgroup label="${grp}">${list
          .map((v) => `<option value="edge::${v.value}">${v.label}</option>`)
          .join('')}</optgroup>`
    )
    .join('');

  root.innerHTML = `
    <div class="tts-header">
      <div>
        <span class="eyebrow">MÓDULO 02 · UTILIDAD DE AUDIO</span>
        <h1 class="section-title tts-title">TEXTO A VOZ DIGITAL</h1>
        <p class="tts-subtitle">
          Convertí texto o documentos (TXT, PDF, DOCX, EPUB, FB2) en audio MP3 directo desde el navegador.
        </p>
      </div>
      <div class="tts-engine-pill" id="tts-engine-pill">MOTOR: LOCAL EN NAVEGADOR</div>
    </div>

    <!-- Step 1: Text & File Input -->
    <div class="tts-card">
      <div class="tts-card__head">
        <span class="tts-step-label">01 // ORIGEN DEL TEXTO</span>
        <div class="tts-inline-actions">
          <button type="button" class="btn-ghost tts-btn-sm" id="tts-file-btn">Importar archivo</button>
          <button type="button" class="btn-ghost tts-btn-sm" id="tts-sample-btn">Ejemplo</button>
          <button type="button" class="btn-ghost tts-btn-sm" id="tts-clear-btn">Limpiar</button>
          <input type="file" id="tts-file-input" accept=".txt,.pdf,.docx,.epub,.fb2,.zip,.md,.ini" hidden>
        </div>
      </div>

      <div class="tts-file-pill" id="tts-file-pill" hidden>
        <span id="tts-file-pill-name"></span>
        <button type="button" id="tts-file-pill-clear" aria-label="Quitar archivo">×</button>
      </div>

      <div class="tts-drop-wrap" id="tts-drop-wrap">
        <textarea
          id="tts-textarea"
          class="tts-textarea"
          rows="6"
          placeholder="Escribí, pegá tu texto o arrastrá un archivo (.txt, .pdf, .docx, .epub, .fb2) acá..."
        ></textarea>
      </div>

      <div class="tts-text-meta">
        <span id="tts-char-count">0 caracteres · 0 palabras</span>
        <span>Soporta arrastrar y soltar archivos locales (procesado 100% en tu navegador)</span>
      </div>
    </div>

    <!-- Step 2: Voice & Parameters -->
    <div class="tts-card">
      <div class="tts-card__head">
        <span class="tts-step-label">02 // VOZ Y PARÁMETROS</span>
        <span class="tts-cache-tag" id="tts-cache-tag">Verificando caché...</span>
      </div>

      <div class="tts-field">
        <label class="tts-label" for="tts-voice">Voz / Motor de síntesis</label>
        <select id="tts-voice" class="tts-select">
          <optgroup label="Motor Neuronal Local · Todos los navegadores">
            ${piperOptions}
          </optgroup>
          ${edgeOptgroups}
        </select>
      </div>

      <!-- Dynamic Engine / Edge Warning Notice -->
      <div class="tts-notice" id="tts-notice" role="status"></div>

      <div class="tts-sliders-grid">
        <div class="tts-field">
          <div class="tts-label-row">
            <label class="tts-label" for="tts-rate">Velocidad de lectura</label>
            <output class="tts-val" id="tts-rate-val">+0%</output>
          </div>
          <input type="range" id="tts-rate" class="tts-range" min="-40" max="60" value="0" step="5">
        </div>

        <div class="tts-field" id="tts-pitch-wrap">
          <div class="tts-label-row">
            <label class="tts-label" for="tts-pitch">Tono de voz <span class="tts-muted-tag" id="tts-pitch-tag">(Solo Edge)</span></label>
            <output class="tts-val" id="tts-pitch-val">+0Hz</output>
          </div>
          <input type="range" id="tts-pitch" class="tts-range" min="-50" max="50" value="0" step="5">
        </div>
      </div>

      <details class="tts-advanced">
        <summary>Opciones avanzadas · Diccionario (.lexx), pausas y caché local</summary>
        <div class="tts-advanced__body">
          <div class="tts-adv-grid">
            <div class="tts-field">
              <label class="tts-label" for="tts-points">Reemplazo de puntos (pausas)</label>
              <div class="tts-points-row">
                <select id="tts-points" class="tts-select">
                  <option value="none">No reemplazar puntos</option>
                  <option value=",">Reemplazar puntos por ,</option>
                  <option value=";">Reemplazar puntos por ;</option>
                  <option value=":">Reemplazar puntos por :</option>
                  <option value="-">Reemplazar puntos por -</option>
                  <option value="lines">Reemplazar por pausas largas</option>
                </select>
                <button type="button" class="btn-ghost tts-btn-sm" id="tts-points-ver" title="Modo de reemplazo">V1</button>
              </div>
            </div>

            <div class="tts-field">
              <label class="tts-label">Pronunciaciones personalizadas (.lexx)</label>
              <div class="tts-points-row">
                <button type="button" class="btn-ghost tts-btn-sm" id="tts-lexx-btn" style="flex:1;">Cargar archivo .lexx</button>
                <button type="button" class="btn-ghost tts-btn-sm" id="tts-lexx-clear" hidden>Quitar</button>
                <input type="file" id="tts-lexx-input" accept=".lexx,.txt" hidden>
              </div>
              <small class="tts-hint">Formato por línea: <code>"COPILOT"="ko-pai-lot"</code></small>
            </div>
          </div>

          <div class="tts-adv-grid" style="margin-top:0.85rem;">
            <div class="tts-field" id="tts-threads-wrap">
              <div class="tts-label-row">
                <label class="tts-label" for="tts-threads">Hilos paralelos <span class="tts-muted-tag">(Solo Edge)</span></label>
                <output class="tts-val" id="tts-threads-val">4</output>
              </div>
              <input type="range" id="tts-threads" class="tts-range" min="1" max="12" value="4" step="1">
            </div>

            <div class="tts-field">
              <label class="tts-label">Almacenamiento local de voces</label>
              <div class="tts-points-row">
                <button type="button" class="btn-ghost tts-btn-sm" id="tts-clear-cache">Vaciar caché de modelos</button>
              </div>
              <small class="tts-hint">Los modelos descargados quedan guardados en tu navegador para acelerar usos futuros.</small>
            </div>
          </div>
        </div>
      </details>
    </div>

    <!-- Step 3: Action, Progress & Output Player -->
    <div class="tts-actions-bar">
      <button type="button" class="btn-primary tts-gen-btn" id="tts-generate-btn">Generar audio (MP3)</button>
      <button type="button" class="btn-ghost" id="tts-cancel-btn" hidden>Cancelar</button>
    </div>

    <div class="tts-progress-panel" id="tts-progress-panel" hidden>
      <div class="tts-progress-top">
        <span id="tts-progress-label">Preparando...</span>
        <span id="tts-progress-pct">0%</span>
      </div>
      <div class="tts-progress-track">
        <div class="tts-progress-fill" id="tts-progress-fill"></div>
      </div>
      <pre class="tts-log" id="tts-log"></pre>
    </div>

    <div class="tts-output-card" id="tts-output-card" hidden>
      <div class="tts-output-head">
        <div>
          <span class="tts-step-label">AUDIO GENERADO</span>
          <div class="tts-output-meta" id="tts-output-meta"></div>
        </div>
        <a class="btn-primary tts-btn-sm" id="tts-download-link" download="audio-rfc.mp3">Descargar MP3</a>
      </div>
      <audio controls class="tts-audio-player" id="tts-audio-player"></audio>
    </div>

    <footer class="tts-attribution">
      <span>Adaptado de <a href="https://github.com/rodrifc/textoavoz" target="_blank" rel="noopener">textoavoz</a> (Prof. Laura Cañas y Prof. Rodrigo Cañas) · Educación pública y gratuita.</span>
    </footer>
  `;

  // DOM refs
  const el = {
    enginePill: root.querySelector('#tts-engine-pill'),
    cacheTag: root.querySelector('#tts-cache-tag'),
    textarea: root.querySelector('#tts-textarea'),
    dropWrap: root.querySelector('#tts-drop-wrap'),
    charCount: root.querySelector('#tts-char-count'),
    fileBtn: root.querySelector('#tts-file-btn'),
    fileInput: root.querySelector('#tts-file-input'),
    filePill: root.querySelector('#tts-file-pill'),
    filePillName: root.querySelector('#tts-file-pill-name'),
    filePillClear: root.querySelector('#tts-file-pill-clear'),
    sampleBtn: root.querySelector('#tts-sample-btn'),
    clearBtn: root.querySelector('#tts-clear-btn'),
    voice: root.querySelector('#tts-voice'),
    notice: root.querySelector('#tts-notice'),
    rate: root.querySelector('#tts-rate'),
    rateVal: root.querySelector('#tts-rate-val'),
    pitch: root.querySelector('#tts-pitch'),
    pitchVal: root.querySelector('#tts-pitch-val'),
    pitchWrap: root.querySelector('#tts-pitch-wrap'),
    points: root.querySelector('#tts-points'),
    pointsVer: root.querySelector('#tts-points-ver'),
    lexxBtn: root.querySelector('#tts-lexx-btn'),
    lexxInput: root.querySelector('#tts-lexx-input'),
    lexxClear: root.querySelector('#tts-lexx-clear'),
    threads: root.querySelector('#tts-threads'),
    threadsVal: root.querySelector('#tts-threads-val'),
    threadsWrap: root.querySelector('#tts-threads-wrap'),
    clearCacheBtn: root.querySelector('#tts-clear-cache'),
    genBtn: root.querySelector('#tts-generate-btn'),
    cancelBtn: root.querySelector('#tts-cancel-btn'),
    progressPanel: root.querySelector('#tts-progress-panel'),
    progressLabel: root.querySelector('#tts-progress-label'),
    progressPct: root.querySelector('#tts-progress-pct'),
    progressFill: root.querySelector('#tts-progress-fill'),
    log: root.querySelector('#tts-log'),
    outputCard: root.querySelector('#tts-output-card'),
    outputMeta: root.querySelector('#tts-output-meta'),
    downloadLink: root.querySelector('#tts-download-link'),
    audioPlayer: root.querySelector('#tts-audio-player')
  };

  function parseSelection() {
    const [engine, id] = el.voice.value.split('::');
    return { engine, id };
  }

  function updateCounters() {
    const txt = el.textarea.value.trim();
    const chars = txt.length;
    const words = txt ? txt.split(/\s+/).length : 0;
    el.charCount.textContent = `${chars.toLocaleString('es-AR')} caracteres · ${words.toLocaleString('es-AR')} palabras`;
  }

  function appendLog(line) {
    const time = new Date().toLocaleTimeString('es-AR', { hour12: false });
    el.log.textContent += `[${time}] ${line}\n`;
    el.log.scrollTop = el.log.scrollHeight;
  }

  function setProgress(pct, label) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    el.progressFill.style.width = `${clamped}%`;
    el.progressPct.textContent = `${clamped}%`;
    if (label) el.progressLabel.textContent = label;
  }

  async function refreshCacheBadge() {
    const cached = await piper.listCachedVoices();
    const { engine, id } = parseSelection();
    if (engine === 'piper') {
      const isCached = cached.includes(id);
      el.cacheTag.textContent = isCached
        ? `CACHÉ: LISTO SIN CONEXIÓN (${cached.length})`
        : `CACHÉ: ${cached.length} ${cached.length === 1 ? 'MODELO' : 'MODELOS'}`;
      el.cacheTag.classList.toggle('is-ready', isCached);
    } else {
      el.cacheTag.textContent = isEdge ? 'NAVEGADOR: EDGE OK' : 'REQUIERE EDGE';
      el.cacheTag.classList.toggle('is-ready', isEdge);
    }
    return cached;
  }

  async function syncVoiceUI() {
    const { engine, id } = parseSelection();
    const cached = await refreshCacheBadge();

    if (engine === 'piper') {
      const meta = PIPER_VOICES[id];
      const isCached = cached.includes(id);
      el.enginePill.textContent = 'MOTOR: LOCAL EN NAVEGADOR';
      el.genBtn.textContent = 'Generar audio (MP3)';
      el.pitch.disabled = true;
      el.pitchWrap.classList.add('is-disabled');
      el.threads.disabled = true;
      el.threadsWrap.classList.add('is-disabled');

      el.notice.className = 'tts-notice tts-notice--info';
      el.notice.innerHTML = isCached
        ? `<strong>Modelo neuronal listo en caché local</strong> — Funciona en cualquier navegador y sin enviar texto a servidores externos.`
        : `<strong>Motor neuronal local</strong> — Funciona en Chrome, Edge, Firefox y Safari. La primera vez que generes audio con esta voz se descarga el modelo (${meta?.sizeHint || '~100 MB'}) y queda guardado en caché local del navegador.`;
    } else {
      el.enginePill.textContent = 'MOTOR: MICROSOFT CLOUD';
      el.genBtn.textContent = 'Generar audio (MP3)';
      el.pitch.disabled = false;
      el.pitchWrap.classList.remove('is-disabled');
      el.threads.disabled = false;
      el.threadsWrap.classList.remove('is-disabled');

      if (isEdge) {
        el.notice.className = 'tts-notice tts-notice--ok';
        el.notice.innerHTML =
          `<strong>✓ Navegador Microsoft Edge detectado</strong> — Seleccionaste una voz del servicio cloud de Microsoft. Podés convertir y descargar en MP3 normalmente.`;
      } else {
        el.notice.className = 'tts-notice tts-notice--warn';
        el.notice.innerHTML = `
          <div class="tts-warn-title">⚠️ Solo disponible en Microsoft Edge</div>
          <p>
            Usted seleccionó una voz que utiliza un servicio cloud de Microsoft. Por restricciones propias de la empresa,
            la conversión con esta voz <strong>solo funcionará si estás utilizando el navegador Microsoft Edge</strong>
            (el proceso fallará en Chrome, Firefox, Brave o Safari).
          </p>
          <p>
            En Windows 10 y 11 Edge ya está instalado; si usás Mac o Linux
            <a href="https://www.microsoft.com/es-es/edge/download" target="_blank" rel="noopener">podés descargarlo acá</a>,
            o cambiá al motor local que funciona en todos los navegadores.
          </p>
          <button type="button" class="btn-ghost tts-btn-sm" id="tts-switch-piper-btn">Cambiar a Daniela (Argentina · Local)</button>
        `;
        el.notice.querySelector('#tts-switch-piper-btn')?.addEventListener('click', () => {
          el.voice.value = 'piper::es_AR-daniela-high';
          savePrefs();
          syncVoiceUI();
        });
      }
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem('rfc-tts-prefs', JSON.stringify({
        voice: el.voice.value,
        rate: el.rate.value,
        pitch: el.pitch.value,
        points: el.points.value,
        pointsVer: el.pointsVer.textContent,
        threads: el.threads.value
      }));
    } catch { /* ignore */ }
  }

  function loadPrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem('rfc-tts-prefs') || 'null');
      if (!saved) return;
      if (saved.voice && el.voice.querySelector(`option[value="${CSS.escape(saved.voice)}"]`)) {
        el.voice.value = saved.voice;
      }
      if (saved.rate !== undefined) el.rate.value = saved.rate;
      if (saved.pitch !== undefined) el.pitch.value = saved.pitch;
      if (saved.points) el.points.value = saved.points;
      if (saved.pointsVer) el.pointsVer.textContent = saved.pointsVer;
      if (saved.threads) el.threads.value = saved.threads;
    } catch { /* ignore */ }
  }

  function syncSliders() {
    const r = Number(el.rate.value);
    el.rateVal.textContent = r >= 0 ? `+${r}%` : `${r}%`;
    const p = Number(el.pitch.value);
    el.pitchVal.textContent = p >= 0 ? `+${p}Hz` : `${p}Hz`;
    el.threadsVal.textContent = el.threads.value;
  }

  async function handleImportedFiles(fileList) {
    if (!fileList || !fileList.length) return;
    const file = fileList[0];
    el.fileBtn.disabled = true;
    el.fileBtn.textContent = 'Extrayendo...';
    try {
      const extracted = await extractDocumentText(file);
      if (!extracted.trim()) throw new Error('El archivo no contiene texto extraíble.');
      el.textarea.value = extracted.trim();
      importedFileName = file.name.replace(/\.[^.]+$/, '');
      el.filePillName.textContent = `Archivo: ${file.name}`;
      el.filePill.hidden = false;
      updateCounters();
    } catch (err) {
      el.progressPanel.hidden = false;
      el.log.textContent = '';
      appendLog(`Error al leer archivo: ${err.message}`);
      setProgress(0, 'Error al importar archivo');
    } finally {
      el.fileBtn.disabled = false;
      el.fileBtn.textContent = 'Importar archivo';
      el.fileInput.value = '';
    }
  }

  async function runSynthesis() {
    if (isBusy) return;
    const raw = el.textarea.value.trim();
    if (!raw) {
      el.textarea.focus();
      el.progressPanel.hidden = false;
      el.log.textContent = '';
      appendLog('Ingresá un texto o importá un archivo antes de generar audio.');
      setProgress(0, 'Falta texto de entrada');
      return;
    }

    const { engine, id } = parseSelection();
    const cleaned = preprocessText(raw, {
      lexxRules,
      pointsMode: el.points.value,
      pointsVer: el.pointsVer.textContent
    });

    isBusy = true;
    abortController = new AbortController();
    el.genBtn.disabled = true;
    el.cancelBtn.hidden = false;
    el.progressPanel.hidden = false;
    el.outputCard.hidden = true;
    el.log.textContent = '';
    setProgress(2, 'Iniciando síntesis...');

    if (currentAudioUrl) {
      URL.revokeObjectURL(currentAudioUrl);
      currentAudioUrl = null;
    }

    const t0 = performance.now();

    try {
      let res;
      if (engine === 'piper') {
        res = await piper.synthesize(cleaned, {
          voiceId: id,
          ratePercent: Number(el.rate.value),
          onLog: appendLog,
          onProgress: setProgress,
          signal: abortController.signal
        });
      } else {
        if (!isEdge) {
          appendLog('Aviso: intentás usar una voz cloud de Microsoft fuera de Microsoft Edge.');
        }
        res = await synthesizeEdge(cleaned, {
          voiceName: id,
          ratePercent: Number(el.rate.value),
          pitchHz: Number(el.pitch.value),
          maxThreads: Number(el.threads.value),
          onLog: appendLog,
          onProgress: setProgress,
          signal: abortController.signal
        });
      }

      const elapsed = ((performance.now() - t0) / 1000).toFixed(1);
      const sizeKb = res.blob.size >= 1048576
        ? `${(res.blob.size / 1048576).toFixed(2)} MB`
        : `${Math.max(1, Math.round(res.blob.size / 1024))} KB`;

      currentAudioUrl = URL.createObjectURL(res.blob);
      const baseSlug = (importedFileName || 'canas-textoavoz')
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/gi, '-')
        .replace(/^-+|-+$/g, '') || 'canas-textoavoz';
      currentDownloadName = `${baseSlug}.${res.ext}`;

      el.audioPlayer.src = currentAudioUrl;
      el.downloadLink.href = currentAudioUrl;
      el.downloadLink.download = currentDownloadName;
      el.downloadLink.textContent = `Descargar ${res.ext.toUpperCase()}`;

      const durText = res.durationSec ? ` · ${res.durationSec.toFixed(1)} s` : '';
      el.outputMeta.textContent = `${res.ext.toUpperCase()}${durText} · ${sizeKb} · generado en ${elapsed} s`;
      el.outputCard.hidden = false;

      setProgress(100, 'Audio generado correctamente');
      appendLog(`Listo (${sizeKb}, ${elapsed} s). Podés reproducirlo o descargarlo.`);
      await refreshCacheBadge();
      await syncVoiceUI();
    } catch (err) {
      if (err.name === 'AbortError') {
        setProgress(0, 'Proceso cancelado');
        appendLog('Síntesis cancelada por el usuario.');
      } else {
        setProgress(0, 'Error en la síntesis');
        appendLog(`Error: ${err.message}`);
      }
    } finally {
      isBusy = false;
      abortController = null;
      el.genBtn.disabled = false;
      el.cancelBtn.hidden = true;
    }
  }

  // Event listeners
  el.textarea.addEventListener('input', updateCounters);
  el.fileBtn.addEventListener('click', () => el.fileInput.click());
  el.fileInput.addEventListener('change', (e) => handleImportedFiles(e.target.files));

  el.filePillClear.addEventListener('click', () => {
    importedFileName = '';
    el.filePill.hidden = true;
  });

  el.sampleBtn.addEventListener('click', () => {
    el.textarea.value = SAMPLE_TEXT;
    importedFileName = 'prueba-canas';
    el.filePill.hidden = true;
    updateCounters();
  });

  el.clearBtn.addEventListener('click', () => {
    el.textarea.value = '';
    importedFileName = '';
    el.filePill.hidden = true;
    el.outputCard.hidden = true;
    updateCounters();
    el.textarea.focus();
  });

  // Drag & drop files directly over textarea
  ['dragenter', 'dragover'].forEach((ev) => {
    el.dropWrap.addEventListener(ev, (e) => {
      e.preventDefault();
      el.dropWrap.classList.add('is-dragover');
    });
  });
  ['dragleave', 'drop'].forEach((ev) => {
    el.dropWrap.addEventListener(ev, (e) => {
      e.preventDefault();
      el.dropWrap.classList.remove('is-dragover');
    });
  });
  el.dropWrap.addEventListener('drop', (e) => {
    if (e.dataTransfer?.files?.length) handleImportedFiles(e.dataTransfer.files);
  });

  el.voice.addEventListener('change', () => {
    savePrefs();
    syncVoiceUI();
  });
  el.rate.addEventListener('input', () => { syncSliders(); savePrefs(); });
  el.pitch.addEventListener('input', () => { syncSliders(); savePrefs(); });
  el.threads.addEventListener('input', () => { syncSliders(); savePrefs(); });
  el.points.addEventListener('change', savePrefs);
  el.pointsVer.addEventListener('click', () => {
    const order = ['V1', 'V2', 'V3'];
    el.pointsVer.textContent = order[(order.indexOf(el.pointsVer.textContent) + 1) % order.length];
    savePrefs();
  });

  el.lexxBtn.addEventListener('click', () => el.lexxInput.click());
  el.lexxInput.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const txt = await f.text();
    lexxRules = txt.split(/\r?\n/).filter((l) => l.trim());
    el.lexxBtn.textContent = `Cargado: ${f.name} (${lexxRules.length} reglas)`;
    el.lexxClear.hidden = false;
    el.lexxInput.value = '';
  });
  el.lexxClear.addEventListener('click', () => {
    lexxRules = [];
    el.lexxBtn.textContent = 'Cargar archivo .lexx';
    el.lexxClear.hidden = true;
  });

  el.clearCacheBtn.addEventListener('click', async () => {
    await piper.clearCache();
    await syncVoiceUI();
    el.progressPanel.hidden = false;
    el.log.textContent = '';
    appendLog('Caché de modelos neuronales vaciada.');
    setProgress(0, 'Caché limpia');
  });

  el.genBtn.addEventListener('click', runSynthesis);
  el.cancelBtn.addEventListener('click', () => abortController?.abort());

  // Initial state
  loadPrefs();
  syncSliders();
  updateCounters();
  syncVoiceUI();
}
