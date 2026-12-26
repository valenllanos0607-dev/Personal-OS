/**
 * Private GitHub-backed cross-device Cloud Sync engine for Opus (PC <-> Mobile).
 * Stores a single JSON snapshot (`opus-data.json`) in a private GitHub repo
 * via the GitHub Contents REST API, with UTF-8 Base64 encoding, SHA tracking,
 * and 1-tap quick pairing codes for mobile devices.
 */

const GITHUB_API = 'https://api.github.com';

export const DEFAULT_CLOUD_SYNC_CONFIG = {
  enabled: false,
  repo: 'valenllanos0607-dev/opus-sync',
  branch: 'main',
  filePath: 'opus-data.json',
  token: '',
  autoSync: true,
};

export function getOrCreateDeviceId() {
  try {
    const existing = window.localStorage.getItem('pos_device_id_v1');
    if (existing) return existing;
    const next = `dev_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 7)}`;
    window.localStorage.setItem('pos_device_id_v1', next);
    return next;
  } catch {
    return 'dev_unknown';
  }
}

export function detectDeviceLabel() {
  if (typeof navigator === 'undefined') return 'Dispositivo';
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'Android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'iOS';
  if (/windows/i.test(ua)) return 'PC · Windows';
  if (/macintosh|mac os/i.test(ua)) return 'Mac';
  if (/linux/i.test(ua)) return 'Linux';
  return 'Navegador';
}

function normalizeRepo(repo = '') {
  return String(repo || '')
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
}

function encodePathSegments(path = '') {
  return String(path)
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUtf8(b64) {
  const clean = String(b64 || '').replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function buildHeaders(token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token && token.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }
  return headers;
}

function friendlyGitHubError(status, bodyMessage = '') {
  if (status === 401) {
    return 'Token inválido o vencido. Verificá tu Personal Access Token de GitHub.';
  }
  if (status === 403) {
    return 'Sin permisos de lectura/escritura. El token necesita "Contents: Read and write" en el repo.';
  }
  if (status === 404) {
    return 'Repositorio no encontrado. Verificá el formato usuario/repo y que el token tenga acceso.';
  }
  if (status === 409) {
    return 'CONFLICT';
  }
  return bodyMessage || `Error de GitHub (${status}).`;
}

/**
 * Generates a compact pairing code the user can copy on PC and paste once on mobile.
 */
export function buildPairingCode(config) {
  const payload = {
    v: 1,
    r: normalizeRepo(config?.repo || ''),
    b: (config?.branch || 'main').trim(),
    p: (config?.filePath || 'opus-data.json').trim(),
    t: (config?.token || '').trim(),
  };
  return `OPUS-SYNC:${utf8ToBase64(JSON.stringify(payload))}`;
}

/**
 * Parses a pasted quick pairing code into a cloud sync config patch.
 */
export function parsePairingCode(rawInput = '') {
  const clean = String(rawInput || '').trim();
  if (!clean) {
    throw new Error('Pegá el código de enlace generado desde tu otro dispositivo.');
  }
  const encoded = clean.replace(/^OPUS-SYNC:/i, '').trim();
  try {
    const parsed = JSON.parse(base64ToUtf8(encoded));
    if (!parsed?.r || !parsed?.t) {
      throw new Error('Código incompleto.');
    }
    return {
      enabled: true,
      autoSync: true,
      repo: normalizeRepo(parsed.r),
      branch: String(parsed.b || 'main').trim() || 'main',
      filePath: String(parsed.p || 'opus-data.json').trim() || 'opus-data.json',
      token: String(parsed.t).trim(),
    };
  } catch {
    throw new Error('El código de enlace no es válido. Copialo entero de nuevo.');
  }
}

/**
 * Verifies repository access and returns default branch if available.
 */
export async function testCloudSyncRepo(config) {
  const repo = normalizeRepo(config?.repo);
  const token = (config?.token || '').trim();
  if (!repo || !repo.includes('/')) {
    throw new Error('Ingresá el repositorio con formato usuario/repo.');
  }
  if (!token) {
    throw new Error('Ingresá tu token de GitHub (Contents: Read & write).');
  }

  const res = await fetch(`${GITHUB_API}/repos/${repo}`, {
    headers: buildHeaders(token),
    cache: 'no-store',
  });
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(friendlyGitHubError(res.status, errJson.message));
  }
  const info = await res.json();
  return {
    fullName: info.full_name,
    isPrivate: Boolean(info.private),
    defaultBranch: info.default_branch || 'main',
  };
}

/**
 * Pulls the remote `opus-data.json` snapshot from GitHub.
 * Returns `{ exists: false }` when the repo is empty or the file hasn't been created yet.
 */
export async function pullCloudSnapshot(config) {
  const repo = normalizeRepo(config?.repo);
  const branch = (config?.branch || 'main').trim() || 'main';
  const filePath = (config?.filePath || 'opus-data.json').trim() || 'opus-data.json';
  const token = (config?.token || '').trim();

  if (!repo || !token) {
    throw new Error('Configurá el repositorio y el token para sincronizar.');
  }

  const url = `${GITHUB_API}/repos/${repo}/contents/${encodePathSegments(
    filePath
  )}?ref=${encodeURIComponent(branch)}&_t=${Date.now()}`;

  const res = await fetch(url, {
    headers: buildHeaders(token),
    cache: 'no-store',
  });

  if (res.status === 404) {
    return { exists: false, sha: null, snapshot: null };
  }

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(friendlyGitHubError(res.status, errJson.message));
  }

  const fileJson = await res.json();
  let rawText = '';
  if (fileJson.content) {
    rawText = base64ToUtf8(fileJson.content);
  } else if (fileJson.download_url) {
    const rawRes = await fetch(fileJson.download_url, { cache: 'no-store' });
    rawText = await rawRes.text();
  }

  const snapshot = JSON.parse(rawText);
  return {
    exists: true,
    sha: fileJson.sha || null,
    snapshot,
  };
}

/**
 * Pushes the local Opus snapshot to `opus-data.json` in the private GitHub repo.
 * Handles initial commit on empty repos as well as SHA updates.
 */
export async function pushCloudSnapshot(config, snapshot, knownSha = null) {
  const repo = normalizeRepo(config?.repo);
  const branch = (config?.branch || 'main').trim() || 'main';
  const filePath = (config?.filePath || 'opus-data.json').trim() || 'opus-data.json';
  const token = (config?.token || '').trim();

  if (!repo || !token) {
    throw new Error('Configurá el repositorio y el token para sincronizar.');
  }

  let sha = knownSha;
  if (!sha) {
    const existing = await pullCloudSnapshot(config).catch(() => ({
      exists: false,
      sha: null,
    }));
    sha = existing?.sha || null;
  }

  const contentString = JSON.stringify(snapshot, null, 2);
  const body = {
    message: `Opus sync (${snapshot.deviceLabel || 'device'}) · ${snapshot.updatedAt}`,
    content: utf8ToBase64(contentString),
    branch,
  };
  if (sha) body.sha = sha;

  const url = `${GITHUB_API}/repos/${repo}/contents/${encodePathSegments(filePath)}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      ...buildHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    const msg = friendlyGitHubError(res.status, errJson.message);
    const error = new Error(msg);
    error.status = res.status;
    throw error;
  }

  const result = await res.json();
  return {
    sha: result?.content?.sha || sha,
    updatedAt: snapshot.updatedAt,
  };
}
