export const STRENGTH_FOCUS_OPTIONS = [
  'Tren superior',
  'Tren inferior',
  'Full body',
];

export const POWER_FOCUS_OPTIONS = [
  'Saltos',
  'Lanzamientos',
  'Velocidad',
  'Olímpicos',
];

export const CARDIO_ZONES = [
  { id: 'Z1', label: 'Zona 1', short: 'Z1' },
  { id: 'Z2', label: 'Zona 2', short: 'Z2' },
  { id: 'Z3', label: 'Zona 3', short: 'Z3' },
  { id: 'Z4', label: 'Zona 4', short: 'Z4' },
  { id: 'Z5', label: 'Zona 5', short: 'Z5' },
];

export const CARDIO_MODALITIES = [
  'Correr',
  'Bici',
  'Soga',
  'Remo',
  'Caminata inclinada',
  'Natación',
];

export const ENDURANCE_TYPES = [
  'Aeróbica',
  'Anaeróbica / HIIT',
  'Circuitos metabólicos',
  'Sprints',
];

export const DEFAULT_TRAINING_TAXONOMY = [
  {
    id: 'artes_marciales',
    label: 'Artes Marciales',
    color: 'rose',
    chipClass: 'border-rose-500/40 bg-rose-500/12 text-rose-300',
    badgeClass: 'border-rose-500/25 bg-rose-500/10 text-rose-300',
    dotClass: 'bg-rose-400',
    subcategories: [
      { id: 'mma', label: 'MMA', contextType: 'none' },
      { id: 'bjj_nogi', label: 'BJJ No-Gi', contextType: 'none' },
      { id: 'bjj_gi', label: 'BJJ Gi', contextType: 'none' },
      { id: 'boxeo', label: 'Boxeo', contextType: 'none' },
      { id: 'kickboxing', label: 'Kickboxing / Muay Thai', contextType: 'none' },
      { id: 'wrestling', label: 'Lucha (Wrestling)', contextType: 'none' },
      { id: 'sparring', label: 'Sparring', contextType: 'none' },
    ],
  },
  {
    id: 'gym',
    label: 'Gym / Físico',
    color: 'sky',
    chipClass: 'border-sky-500/40 bg-sky-500/12 text-sky-300',
    badgeClass: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
    dotClass: 'bg-sky-400',
    subcategories: [
      { id: 'fuerza', label: 'Fuerza / Hipertrofia', contextType: 'strength' },
      { id: 'potencia', label: 'Potencia / Pliometría', contextType: 'power' },
      { id: 'cardio', label: 'Cardio', contextType: 'cardio' },
      { id: 'resistencia', label: 'Resistencia', contextType: 'endurance' },
    ],
  },
  {
    id: 'recuperacion',
    label: 'Recuperación',
    color: 'emerald',
    chipClass: 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300',
    badgeClass: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
    dotClass: 'bg-emerald-400',
    subcategories: [
      { id: 'movilidad', label: 'Movilidad', contextType: 'none' },
      { id: 'estiramiento', label: 'Estiramiento', contextType: 'none' },
      { id: 'descanso_total', label: 'Descanso total', contextType: 'none' },
    ],
  },
];

export function findTaxonomyCategory(taxonomy, categoryId) {
  return (
    (taxonomy || DEFAULT_TRAINING_TAXONOMY).find((c) => c.id === categoryId) ||
    (taxonomy || DEFAULT_TRAINING_TAXONOMY)[0]
  );
}

export function findTaxonomySubcategory(taxonomy, categoryId, subcategoryId) {
  const cat = findTaxonomyCategory(taxonomy, categoryId);
  return (
    cat?.subcategories?.find((s) => s.id === subcategoryId) ||
    cat?.subcategories?.[0] ||
    null
  );
}

/**
 * Normalizes any day log (both new multi-session format and legacy `activities` format)
 * into a clean array of session objects.
 */
export function getDaySessions(log) {
  if (!log) return [];
  if (Array.isArray(log.sessions) && log.sessions.length > 0) {
    return log.sessions;
  }
  const acts = log.activities || [];
  if (acts.length === 0 && !log.notes && !log.durationMin && !log.rpe) {
    return [];
  }
  if (acts.length === 0) {
    return [
      {
        id: `legacy_${log.date}_0`,
        categoryId: 'gym',
        subcategoryId: 'fuerza',
        details: {},
        durationMin: log.durationMin ?? null,
        rpe: log.rpe ?? null,
        notes: log.notes || '',
      },
    ];
  }

  return acts.map((act, idx) => {
    let categoryId = 'gym';
    let subcategoryId = 'fuerza';
    if (act === 'bjj') {
      categoryId = 'artes_marciales';
      subcategoryId = 'bjj_nogi';
    } else if (act === 'sparring') {
      categoryId = 'artes_marciales';
      subcategoryId = 'sparring';
    } else if (act === 'descanso') {
      categoryId = 'recuperacion';
      subcategoryId = 'descanso_total';
    }
    return {
      id: `legacy_${log.date}_${idx}`,
      categoryId,
      subcategoryId,
      details: {},
      durationMin: idx === 0 ? log.durationMin ?? null : null,
      rpe: idx === 0 ? log.rpe ?? null : null,
      notes: idx === 0 ? log.notes || '' : '',
    };
  });
}

/**
 * Returns the normalized array of `{ categoryId, subcategoryId }` pairs for a session
 * (backward-compatible with single-category sessions).
 */
export function getSessionItems(session) {
  if (!session) return [];
  if (Array.isArray(session.subcategories) && session.subcategories.length > 0) {
    return session.subcategories
      .filter((item) => item && item.categoryId && item.subcategoryId)
      .map((item) => ({
        categoryId: item.categoryId,
        subcategoryId: item.subcategoryId,
      }));
  }
  if (session.categoryId && session.subcategoryId) {
    return [
      {
        categoryId: session.categoryId,
        subcategoryId: session.subcategoryId,
      },
    ];
  }
  return [];
}

/**
 * Formats a clean compact tag label such as:
 * "Fuerza / Hipertrofia + Potencia / Pliometría · Tren superior · Saltos · 75m"
 * "Boxeo para MMA · 90m"
 * "BJJ No-Gi para MMA · 75m"
 */
export function formatSessionTag(session, taxonomy = DEFAULT_TRAINING_TAXONOMY) {
  const items = getSessionItems(session);
  const labels = items.map((item) => {
    const sub = findTaxonomySubcategory(
      taxonomy,
      item.categoryId,
      item.subcategoryId
    );
    return sub?.label || item.subcategoryId || 'Sesión';
  });

  const d = session.details || {};
  let mainLabel = labels.length > 0 ? labels.join(' + ') : 'Sesión';
  if (d.forMma && !items.some((i) => i.subcategoryId === 'mma')) {
    mainLabel = `${mainLabel} para MMA`;
  }

  const parts = [mainLabel];
  if (d.zone) parts.push(d.zone);
  if (d.modality) parts.push(d.modality);
  if (d.strengthFocus) parts.push(d.strengthFocus);
  if (d.powerFocus) parts.push(d.powerFocus);
  if (d.focus && !d.strengthFocus && !d.powerFocus) parts.push(d.focus);
  if (d.enduranceType) parts.push(d.enduranceType);
  if (session.durationMin) parts.push(`${session.durationMin}m`);

  return parts.join(' · ');
}
