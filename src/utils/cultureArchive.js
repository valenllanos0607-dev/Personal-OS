import { getTodayISO } from './storage.js';

export const MEDIA_TYPES = {
  pelicula: {
    id: 'pelicula',
    label: 'Películas / Series',
    singular: 'Película / Serie',
    platformName: 'Letterboxd',
    actionLabel: 'Copiar y abrir en Letterboxd',
    buildSearchUrl: (title) =>
      `https://letterboxd.com/search/${encodeURIComponent(title.trim())}/`,
    badgeClass: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
    dotClass: 'bg-emerald-400',
  },
  videojuego: {
    id: 'videojuego',
    label: 'Videojuegos',
    singular: 'Videojuego',
    platformName: 'Backloggd',
    actionLabel: 'Copiar y abrir en Backloggd',
    buildSearchUrl: (title) =>
      `https://backloggd.com/search/games/${encodeURIComponent(title.trim())}/`,
    badgeClass: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
    dotClass: 'bg-sky-400',
  },
  libro: {
    id: 'libro',
    label: 'Libros',
    singular: 'Libro',
    platformName: 'Goodreads',
    actionLabel: 'Copiar y abrir en Goodreads',
    buildSearchUrl: (title) =>
      `https://www.goodreads.com/search?q=${encodeURIComponent(title.trim())}`,
    badgeClass: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
    dotClass: 'bg-amber-400',
  },
};

export const MEDIA_STATUSES = {
  in_progress: {
    id: 'in_progress',
    label: 'En curso',
    badgeClass: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
  },
  backlog: {
    id: 'backlog',
    label: 'Pendiente / Backlog',
    badgeClass: 'border-[#282832] bg-[#14141A] text-zinc-400',
  },
  completed: {
    id: 'completed',
    label: 'Completado',
    badgeClass: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
  },
};

export const QUICK_JOURNAL_TAGS = [
  '#spoiler-free',
  '#rewatch',
  '#obra-maestra',
  '#recomendado',
  '#favorito',
  '#top-año',
];

/**
 * Converts a 1-100 numeric score into a 0.5 to 5.0 star rating (half-star increments).
 */
export function scoreToHalfStars(score) {
  const num = Number(score);
  if (!Number.isFinite(num) || num < 1) return null;
  const clamped = Math.max(1, Math.min(100, num));
  const halfSteps = Math.round((clamped / 20) * 2);
  return Math.max(0.5, Math.min(5, halfSteps / 2));
}

export function formatStarsText(stars) {
  if (stars === null || stars === undefined) return '—';
  const full = Math.floor(stars);
  const half = stars - full >= 0.5 ? '½' : '';
  return `${'★'.repeat(full)}${half}`;
}

export function formatStarsNumeric(stars) {
  if (stars === null || stars === undefined) return '—';
  return `${Number.isInteger(stars) ? stars : String(stars).replace('.', ',')}★`;
}

/**
 * Formats a clean review ready to paste on Letterboxd / Backloggd / Goodreads.
 */
export function buildPlatformReviewText(
  item,
  { includeScore = true, includeQuote = true } = {}
) {
  if (!item) return '';
  const parts = [];

  if (item.review?.trim()) {
    parts.push(item.review.trim());
  }

  if (includeQuote && item.quote?.trim()) {
    parts.push(`"${item.quote.trim()}"`);
  }

  if (includeScore && Number(item.score) >= 1) {
    const stars = scoreToHalfStars(item.score);
    parts.push(
      `Puntaje: ${Math.round(Number(item.score))}/100 (${formatStarsNumeric(stars)})`
    );
  }

  if (Array.isArray(item.tags) && item.tags.length > 0) {
    parts.push(item.tags.join(' '));
  }

  return parts.join('\n\n').trim() || item.title || '';
}

/**
 * Generates a clean Obsidian Markdown note for an archive item & its reflection.
 */
export function buildCultureObsidianMarkdown(item) {
  const typeMeta = MEDIA_TYPES[item.type] || MEDIA_TYPES.pelicula;
  const statusMeta = MEDIA_STATUSES[item.status] || MEDIA_STATUSES.completed;
  const score = Number(item.score) >= 1 ? Math.round(Number(item.score)) : null;
  const stars = score !== null ? scoreToHalfStars(score) : null;
  const cleanTags = [
    'opus',
    'archivo',
    item.type || 'cultura',
    ...(item.tags || []).map((t) => t.replace(/^#/, '')),
  ];

  const lines = [
    '---',
    'tipo: archivo-cultura',
    `medio: ${typeMeta.singular}`,
    `estado: ${statusMeta.label}`,
    ...(score !== null ? [`puntaje: ${score}`, `estrellas: ${stars}`] : []),
    `fecha_fin: ${item.completedDate || getTodayISO()}`,
    'tags:',
    ...Array.from(new Set(cleanTags.filter(Boolean))).map((t) => `  - ${t}`),
    '---',
    '',
    `# ${item.title}`,
    '',
    `- **Tipo**: ${typeMeta.singular}`,
    `- **Estado**: ${statusMeta.label}`,
    ...(score !== null
      ? [`- **Puntaje**: ${score}/100 (${formatStarsText(stars)} · ${stars}/5)`]
      : []),
    ...(item.completedDate ? [`- **Finalizado**: ${item.completedDate}`] : []),
    '',
  ];

  if (item.quote?.trim()) {
    lines.push('## Cita destacada', '', `> "${item.quote.trim()}"`, '');
  }

  lines.push(
    '## Reflexión',
    '',
    item.review?.trim() || '_Sin reseña registrada todavía._',
    ''
  );

  return lines.join('\n');
}
