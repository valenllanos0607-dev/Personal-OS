import { ACCENT_PALETTE } from '../data/customizationOptions.js';
import { getTodayISO } from './storage.js';

export const OBSIDIAN_STATUS_TO_INTERNAL = {
  'por-aprender': 'to_learn',
  por_aprender: 'to_learn',
  'por aprender': 'to_learn',
  pendiente: 'to_learn',
  to_learn: 'to_learn',
  'en-progreso': 'in_progress',
  en_progreso: 'in_progress',
  'en progreso': 'in_progress',
  estudiando: 'in_progress',
  in_progress: 'in_progress',
  dominado: 'mastered',
  completado: 'mastered',
  mastered: 'mastered',
};

export const INTERNAL_TO_OBSIDIAN_STATUS = {
  to_learn: 'por-aprender',
  in_progress: 'en-progreso',
  mastered: 'dominado',
};

function normKey(str = '') {
  return String(str)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\.md$/i, '')
    .replace(/\s+/g, ' ');
}

function stripQuotes(val = '') {
  return String(val).trim().replace(/^["']|["']$/g, '').trim();
}

/**
 * Lightweight, reliable YAML Frontmatter parser for Obsidian notes.
 * Handles scalar properties (`estado`, `tipo`), inline arrays (`tags: [a, b]`),
 * and multi-line YAML lists (`tags:\n  - a\n  - b`).
 */
export function parseFrontmatter(rawMarkdown = '') {
  const text = String(rawMarkdown || '').replace(/^\uFEFF/, '');
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) {
    return { frontmatter: {}, body: text.trim() };
  }

  const yamlBlock = match[1];
  const body = text.slice(match[0].length).trim();
  const frontmatter = {};

  const lines = yamlBlock.split(/\r?\n/);
  let currentListKey = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    // YAML list item under previous key
    if (currentListKey && /^-\s+/.test(trimmed)) {
      const item = stripQuotes(trimmed.replace(/^-\s+/, ''));
      if (item) {
        if (!Array.isArray(frontmatter[currentListKey])) {
          frontmatter[currentListKey] = [];
        }
        frontmatter[currentListKey].push(item);
      }
      continue;
    }

    const kvMatch = rawLine.match(/^([A-Za-z0-9_\-\u00C0-\u017F]+)\s*:\s*(.*)$/);
    if (!kvMatch) {
      currentListKey = null;
      continue;
    }

    const key = kvMatch[1].trim().toLowerCase();
    const valRaw = kvMatch[2].trim();

    if (!valRaw) {
      frontmatter[key] = [];
      currentListKey = key;
      continue;
    }

    currentListKey = null;

    // Inline YAML array: [tag1, tag2]
    if (valRaw.startsWith('[') && valRaw.endsWith(']')) {
      const inner = valRaw.slice(1, -1).trim();
      frontmatter[key] = inner
        ? inner
            .split(',')
            .map((v) => stripQuotes(v))
            .filter(Boolean)
        : [];
    } else {
      frontmatter[key] = stripQuotes(valRaw);
    }
  }

  return { frontmatter, body };
}

/**
 * Extracts all Obsidian [[wikilinks]] from markdown body:
 * Supports [[Nota]], [[Nota|Alias]], [[Nota#Sección]], [[Carpeta/Nota#Sub|Alias]]
 */
export function extractWikilinks(markdown = '') {
  const results = [];
  const seen = new Set();
  const re = /\[\[([^\]]+)\]\]/g;
  let m;

  while ((m = re.exec(markdown)) !== null) {
    const rawInside = m[1].trim();
    if (!rawInside) continue;
    // Strip alias "|..." and heading "#..."
    const withoutAlias = rawInside.split('|')[0].trim();
    const withoutHeading = withoutAlias.split('#')[0].trim();
    if (!withoutHeading) continue;

    const cleanTarget = withoutHeading.replace(/\.md$/i, '');
    const key = normKey(cleanTarget);
    if (!seen.has(key)) {
      seen.add(key);
      results.push(cleanTarget);
    }
  }

  return results;
}

export function getRootFolderFromPath(filePath = '') {
  const cleaned = String(filePath || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length <= 1) return 'Raíz';
  return parts[0];
}

export function getTitleFromPath(filePath = '') {
  const cleaned = String(filePath || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  const base = cleaned.split('/').pop() || 'Sin título';
  return base.replace(/\.md$/i, '');
}

export function sanitizeNoteFilename(title = '') {
  const clean = String(title || '')
    .trim()
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  return clean || 'Nueva nota';
}

export function normalizeStatusFromFrontmatter(rawEstado) {
  if (!rawEstado) return 'in_progress';
  const key = normKey(rawEstado);
  return OBSIDIAN_STATUS_TO_INTERNAL[key] || 'in_progress';
}

/**
 * Parses a single Obsidian .md file into a structured intermediate note object.
 */
export function parseObsidianNote(file) {
  const { path, content = '', sha = null } = file;
  const { frontmatter, body } = parseFrontmatter(content);
  const folder = getRootFolderFromPath(path);
  const title = getTitleFromPath(path);

  const rawEstado = frontmatter.estado || frontmatter.status || '';
  const status = normalizeStatusFromFrontmatter(rawEstado);

  const rawTags = frontmatter.tags || frontmatter.tag || [];
  const tags = Array.isArray(rawTags)
    ? rawTags.map((t) => String(t).replace(/^#/, '').trim()).filter(Boolean)
    : String(rawTags)
        .split(/[,\s]+/)
        .map((t) => t.replace(/^#/, '').trim())
        .filter(Boolean);

  // Also detect inline #tags in body (excluding headings/hex colors)
  const inlineTagMatches = body.match(/(?:^|\s)#([A-Za-zÁÉÍÓÚáéíóúÑñ][A-Za-z0-9_\-\/ÁÉÍÓÚáéíóúÑñ]*)/g) || [];
  for (const raw of inlineTagMatches) {
    const cleanTag = raw.trim().replace(/^#/, '');
    if (cleanTag && !tags.includes(cleanTag)) {
      tags.push(cleanTag);
    }
  }

  const tipo = typeof frontmatter.tipo === 'string' ? frontmatter.tipo : '';
  const wikilinks = extractWikilinks(body);

  return {
    id: `obs::${path}`,
    path,
    sha,
    title,
    folder,
    category: folder,
    status,
    tipo,
    tags,
    content: body,
    frontmatter,
    rawWikilinks: wikilinks,
    updatedAt: getTodayISO(),
  };
}

function hashStringToPaletteIndex(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash % (ACCENT_PALETTE.length - 1); // avoid dull zinc for primary folders
}

const FOLDER_COLOR_HINTS = [
  { re: /facultad|uni|estudio|carrera|matem|fisic|estadist/i, colorId: 'sky' },
  { re: /mma|bjj|lucha|box|jiu|entreno|combate|deporte/i, colorId: 'rose' },
  { re: /curso|program|dev|codigo|python|tech|ai|ia/i, colorId: 'violet' },
  { re: /lectura|libro|idea|nota|pensamiento|filosof/i, colorId: 'amber' },
  { re: /finanza|inversion|balanz|dinero|negocio/i, colorId: 'emerald' },
  { re: /proyecto|trabajo|laburo/i, colorId: 'cyan' },
];

/**
 * Builds dynamic Mind category palette from Obsidian root folders,
 * matching Obsidian Graph View's folder-based color grouping.
 */
export function buildFolderCategories(folderNames = []) {
  const unique = Array.from(new Set(folderNames.filter(Boolean))).sort((a, b) =>
    a.localeCompare(b, 'es')
  );
  const categories = {};
  const usedColorIds = new Set();

  for (const folder of unique) {
    let chosen = null;
    for (const hint of FOLDER_COLOR_HINTS) {
      if (hint.re.test(folder)) {
        chosen = ACCENT_PALETTE.find((a) => a.id === hint.colorId);
        break;
      }
    }
    if (!chosen || usedColorIds.has(chosen.id)) {
      const available = ACCENT_PALETTE.filter(
        (a) => a.id !== 'zinc' && !usedColorIds.has(a.id)
      );
      if (available.length > 0) {
        chosen = available[hashStringToPaletteIndex(folder) % available.length];
      } else {
        chosen = ACCENT_PALETTE[hashStringToPaletteIndex(folder)];
      }
    }
    usedColorIds.add(chosen.id);

    categories[folder] = {
      id: folder,
      label: folder,
      hex: chosen.hex,
      dotClass: chosen.dotClass,
      badgeClass: chosen.badgeClass,
    };
  }

  return categories;
}

/**
 * Converts a list of raw Obsidian .md files into fully linked Mind graph nodes + dynamic folder categories.
 * Preserves dragged (x, y) positions from `savedPositions`.
 */
export function buildObsidianGraph(rawFiles = [], savedPositions = {}) {
  const parsedNotes = rawFiles.map(parseObsidianNote);
  const folders = parsedNotes.map((n) => n.folder);
  const categories = buildFolderCategories(folders);

  // Build lookup tables for wikilink resolution (by full path without .md, and by note basename)
  const byFullKey = new Map();
  const byTitleKey = new Map();
  for (const note of parsedNotes) {
    byFullKey.set(normKey(note.path), note.id);
    const tKey = normKey(note.title);
    if (!byTitleKey.has(tKey)) {
      byTitleKey.set(tKey, note.id);
    }
  }

  // Resolve directed wikilinks into bidirectional graph edges for visualization
  const adjacency = new Map(parsedNotes.map((n) => [n.id, new Set()]));

  for (const note of parsedNotes) {
    for (const target of note.rawWikilinks) {
      const kFull = normKey(target);
      const basePart = target.includes('/') ? target.split('/').pop() : target;
      const kBase = normKey(basePart);

      const targetId = byFullKey.get(kFull) || byTitleKey.get(kBase);
      if (targetId && targetId !== note.id) {
        adjacency.get(note.id).add(targetId);
        adjacency.get(targetId).add(note.id);
      }
    }
  }

  // Group by folder to compute harmonious clustered default coordinates
  const folderList = Object.keys(categories);
  const folderGroups = new Map(folderList.map((f) => [f, []]));
  for (const note of parsedNotes) {
    if (!folderGroups.has(note.folder)) folderGroups.set(note.folder, []);
    folderGroups.get(note.folder).push(note);
  }

  const centerX = 450;
  const centerY = 230;
  const clusterRadius = folderList.length > 1 ? 155 : 0;

  const nodes = [];
  folderList.forEach((folder, fIdx) => {
    const group = folderGroups.get(folder) || [];
    const clusterAngle = (fIdx / Math.max(1, folderList.length)) * Math.PI * 2 - Math.PI / 4;
    const cx = centerX + Math.cos(clusterAngle) * clusterRadius;
    const cy = centerY + Math.sin(clusterAngle) * (clusterRadius * 0.72);

    group.forEach((note, nIdx) => {
      const saved = savedPositions[note.id] || savedPositions[note.path];
      let x;
      let y;
      if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
        x = saved.x;
        y = saved.y;
      } else {
        const ringRadius = group.length === 1 ? 0 : 48 + Math.min(80, group.length * 11);
        const angle = (nIdx / Math.max(1, group.length)) * Math.PI * 2;
        x = Math.round(cx + Math.cos(angle) * ringRadius);
        y = Math.round(cy + Math.sin(angle) * ringRadius * 0.85);
      }

      nodes.push({
        ...note,
        links: Array.from(adjacency.get(note.id) || []),
        x,
        y,
      });
    });
  });

  return { nodes, categories, folders: folderList };
}

/**
 * Serializes a Mind node back into valid Obsidian Markdown with YAML frontmatter
 * and [[wikilinks]] for any connected notes not already linked inline in the body.
 */
export function serializeObsidianNote({
  status = 'in_progress',
  tipo = '',
  tags = [],
  content = '',
  linkedTitles = [],
  existingFrontmatter = {},
}) {
  const obsidianStatus =
    INTERNAL_TO_OBSIDIAN_STATUS[status] || 'en-progreso';

  const mergedFm = {
    ...existingFrontmatter,
    estado: obsidianStatus,
  };
  if (tipo && tipo.trim()) {
    mergedFm.tipo = tipo.trim();
  }
  const cleanTags = (tags || [])
    .map((t) => String(t).replace(/^#/, '').trim())
    .filter(Boolean);
  if (cleanTags.length > 0) {
    mergedFm.tags = cleanTags;
  } else {
    delete mergedFm.tags;
  }

  const yamlLines = ['---'];
  for (const [k, v] of Object.entries(mergedFm)) {
    if (v === undefined || v === null || v === '') continue;
    if (Array.isArray(v)) {
      if (v.length === 0) continue;
      yamlLines.push(`${k}: [${v.join(', ')}]`);
    } else {
      yamlLines.push(`${k}: ${v}`);
    }
  }
  yamlLines.push('---');

  // Remove any previously auto-generated "## Conexiones" block at end so we don't duplicate
  let cleanBody = String(content || '').trim();
  cleanBody = cleanBody.replace(/\n*## Conexiones\n(?:- \[\[[^\]]+\]\]\n?)+$/m, '').trim();

  // Append only linked titles that aren't already referenced inline via [[...]]
  const existingInlineLinks = new Set(
    extractWikilinks(cleanBody).map((t) => normKey(t.split('/').pop()))
  );
  const missingLinks = (linkedTitles || []).filter(
    (title) => title && !existingInlineLinks.has(normKey(title))
  );

  const parts = [yamlLines.join('\n')];
  if (cleanBody) parts.push(cleanBody);
  if (missingLinks.length > 0) {
    const linksBlock = ['## Conexiones', ...missingLinks.map((t) => `- [[${t}]]`)].join('\n');
    parts.push(linksBlock);
  }

  return `${parts.join('\n\n')}\n`;
}
