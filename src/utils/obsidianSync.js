/**
 * Dual-mode Obsidian sync engine (zero backend):
 * 1. GitHub REST API + Obsidian Git (works on Desktop + Android + iOS PWA)
 * 2. File System Access API (optional 1-click local Vault folder on Desktop Chromium)
 */

export const DEFAULT_OBSIDIAN_CONFIG = {
  mode: 'github', // 'github' | 'local'
  repo: '', // e.g. 'valenllanos0607-dev/mi-vault'
  branch: 'main',
  token: '',
  vaultName: '', // for obsidian://open?vault=...
};

export function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToUtf8(base64Str) {
  const clean = String(base64Str || '').replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function encodeGitHubPath(path) {
  return String(path || '')
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function parseRepoSlug(rawRepo = '') {
  const cleaned = String(rawRepo || '')
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  return { owner: parts[0], repo: parts[1] };
}

function shouldIgnoreObsidianPath(path = '') {
  const normalized = String(path || '').replace(/\\/g, '/');
  if (!normalized.toLowerCase().endsWith('.md')) return true;
  const segments = normalized.split('/');
  for (const seg of segments) {
    if (!seg) continue;
    if (seg.startsWith('.')) return true; // ignores .obsidian, .trash, .git, hidden files
    if (seg === 'node_modules') return true;
  }
  return false;
}

export function buildObsidianOpenUri(vaultName, filePath) {
  if (!vaultName || !filePath) return null;
  const fileParam = String(filePath).replace(/\.md$/i, '');
  return `obsidian://open?vault=${encodeURIComponent(
    vaultName.trim()
  )}&file=${encodeURIComponent(fileParam)}`;
}

// ==============================================================
// MODE 1: GitHub REST API (Desktop + Mobile PWA, 2-way sync)
// ==============================================================
export async function syncGitHubVault(config, cachedFiles = []) {
  const slug = parseRepoSlug(config?.repo);
  if (!slug) {
    throw new Error('Ingresá el repositorio en formato "usuario/nombre-repo".');
  }
  const branch = (config?.branch || 'main').trim() || 'main';
  const token = (config?.token || '').trim();

  const headers = {
    Accept: 'application/vnd.github+json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  // 1. Recursive Git Tree
  const treeUrl = `https://api.github.com/repos/${slug.owner}/${slug.repo}/git/trees/${encodeURIComponent(
    branch
  )}?recursive=1`;
  const treeResp = await fetch(treeUrl, { headers, cache: 'no-store' });

  if (treeResp.status === 401) {
    throw new Error('Token de GitHub inválido o vencido (401).');
  }
  if (treeResp.status === 404) {
    throw new Error(
      `No se encontró "${slug.owner}/${slug.repo}" en la rama "${branch}" (404). Si es privado, agregá tu Personal Access Token.`
    );
  }
  if (!treeResp.ok) {
    throw new Error(`Error al leer el repositorio de GitHub (HTTP ${treeResp.status}).`);
  }

  const treeJson = await treeResp.json();
  const mdBlobs = (treeJson.tree || []).filter(
    (entry) => entry.type === 'blob' && !shouldIgnoreObsidianPath(entry.path)
  );

  // Incremental cache by (path + sha)
  const cacheByPath = new Map();
  for (const f of cachedFiles || []) {
    if (f?.path && f?.sha) cacheByPath.set(f.path, f);
  }

  const files = [];
  const toFetch = [];

  for (const blob of mdBlobs) {
    const cached = cacheByPath.get(blob.path);
    if (cached && cached.sha === blob.sha && typeof cached.content === 'string') {
      files.push(cached);
    } else {
      toFetch.push(blob);
    }
  }

  // Fetch new/modified .md files in controlled batches of 6
  const BATCH_SIZE = 6;
  for (let i = 0; i < toFetch.length; i += BATCH_SIZE) {
    const slice = toFetch.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      slice.map(async (blob) => {
        const blobUrl = `https://api.github.com/repos/${slug.owner}/${slug.repo}/git/blobs/${blob.sha}`;
        const resp = await fetch(blobUrl, { headers, cache: 'no-store' });
        if (!resp.ok) return null;
        const json = await resp.json();
        const decoded =
          json.encoding === 'base64'
            ? base64ToUtf8(json.content)
            : String(json.content || '');
        return {
          path: blob.path,
          sha: blob.sha,
          content: decoded,
        };
      })
    );
    for (const r of results) {
      if (r) files.push(r);
    }
  }

  files.sort((a, b) => a.path.localeCompare(b.path, 'es'));

  return {
    files,
    syncedAt: new Date().toISOString(),
    totalCount: files.length,
    fetchedCount: toFetch.length,
    cachedCount: files.length - toFetch.length,
  };
}

export async function saveNoteToGitHub(
  config,
  { path, content, sha = null, message }
) {
  const slug = parseRepoSlug(config?.repo);
  if (!slug) {
    throw new Error('Repositorio de GitHub no configurado.');
  }
  const token = (config?.token || '').trim();
  if (!token) {
    throw new Error(
      'Necesitás un GitHub Personal Access Token con permiso "Contents: Read & Write" para guardar cambios.'
    );
  }
  const branch = (config?.branch || 'main').trim() || 'main';
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  const url = `https://api.github.com/repos/${slug.owner}/${slug.repo}/contents/${encodeGitHubPath(
    path
  )}`;

  const attemptPut = async (targetSha) => {
    const body = {
      message: message || `Personal OS: actualizar ${path}`,
      content: utf8ToBase64(content),
      branch,
    };
    if (targetSha) body.sha = targetSha;

    return fetch(url, {
      method: 'PUT',
      headers,
      body: JSON.stringify(body),
    });
  };

  let resp = await attemptPut(sha);

  // If SHA was outdated or file already existed on remote, refresh latest SHA once and retry
  if (resp.status === 409 || resp.status === 422) {
    const getResp = await fetch(`${url}?ref=${encodeURIComponent(branch)}`, {
      headers,
      cache: 'no-store',
    });
    if (getResp.ok) {
      const existing = await getResp.json();
      if (existing?.sha) {
        resp = await attemptPut(existing.sha);
      }
    }
  }

  if (!resp.ok) {
    const errBody = await resp.json().catch(() => ({}));
    throw new Error(
      errBody?.message || `Error al guardar en GitHub (HTTP ${resp.status}).`
    );
  }

  const json = await resp.json();
  return {
    path: json?.content?.path || path,
    sha: json?.content?.sha || sha,
  };
}

export async function deleteNoteFromGitHub(config, { path, sha, message }) {
  const slug = parseRepoSlug(config?.repo);
  const token = (config?.token || '').trim();
  if (!slug || !token) {
    throw new Error('Falta configurar el repositorio o el token de GitHub.');
  }
  const branch = (config?.branch || 'main').trim() || 'main';
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
  const url = `https://api.github.com/repos/${slug.owner}/${slug.repo}/contents/${encodeGitHubPath(
    path
  )}`;

  let effectiveSha = sha;
  if (!effectiveSha) {
    const getResp = await fetch(`${url}?ref=${encodeURIComponent(branch)}`, {
      headers,
      cache: 'no-store',
    });
    if (getResp.ok) {
      const existing = await getResp.json();
      effectiveSha = existing?.sha;
    }
  }

  if (!effectiveSha) return;

  const resp = await fetch(url, {
    method: 'DELETE',
    headers,
    body: JSON.stringify({
      message: message || `Personal OS: eliminar ${path}`,
      sha: effectiveSha,
      branch,
    }),
  });
  if (!resp.ok && resp.status !== 404) {
    throw new Error(`No se pudo eliminar en GitHub (HTTP ${resp.status}).`);
  }
}

// ==============================================================
// MODE 2: File System Access API (Optional 1-click Local PC Vault)
// ==============================================================
export function supportsLocalFolderSync() {
  return (
    typeof window !== 'undefined' &&
    typeof window.showDirectoryPicker === 'function'
  );
}

async function walkDirectory(dirHandle, prefix = '', acc = []) {
  for await (const [name, handle] of dirHandle.entries()) {
    if (name.startsWith('.') || name === 'node_modules') continue;
    const relPath = prefix ? `${prefix}/${name}` : name;
    if (handle.kind === 'directory') {
      await walkDirectory(handle, relPath, acc);
    } else if (handle.kind === 'file' && name.toLowerCase().endsWith('.md')) {
      const file = await handle.getFile();
      const content = await file.text();
      acc.push({
        path: relPath,
        sha: `local_${file.lastModified}_${file.size}`,
        content,
      });
    }
  }
  return acc;
}

export async function pickAndReadLocalVault() {
  if (!supportsLocalFolderSync()) {
    throw new Error(
      'Este navegador no soporta acceso directo a carpetas locales. Usá el modo GitHub + Obsidian Git.'
    );
  }
  const dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
  const files = await walkDirectory(dirHandle);
  files.sort((a, b) => a.path.localeCompare(b.path, 'es'));
  return {
    dirHandle,
    vaultFolderName: dirHandle.name,
    files,
    syncedAt: new Date().toISOString(),
  };
}

export async function rereadLocalVault(dirHandle) {
  if (!dirHandle) throw new Error('No hay carpeta local vinculada en esta sesión.');
  const files = await walkDirectory(dirHandle);
  files.sort((a, b) => a.path.localeCompare(b.path, 'es'));
  return {
    files,
    syncedAt: new Date().toISOString(),
  };
}

export async function writeNoteToLocalVault(dirHandle, relativePath, content) {
  if (!dirHandle) throw new Error('Carpeta local no conectada.');
  const parts = String(relativePath).split('/').filter(Boolean);
  const fileName = parts.pop();
  let curDir = dirHandle;
  for (const folder of parts) {
    curDir = await curDir.getDirectoryHandle(folder, { create: true });
  }
  const fileHandle = await curDir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
  return {
    path: relativePath,
    sha: `local_${Date.now()}_${content.length}`,
  };
}

export async function deleteNoteFromLocalVault(dirHandle, relativePath) {
  if (!dirHandle) return;
  const parts = String(relativePath).split('/').filter(Boolean);
  const fileName = parts.pop();
  let curDir = dirHandle;
  for (const folder of parts) {
    curDir = await curDir.getDirectoryHandle(folder);
  }
  await curDir.removeEntry(fileName);
}
