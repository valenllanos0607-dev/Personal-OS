import { useEffect, useState } from 'react';

export function useLocalStorage(key, initialValue) {
  const [value, setValue] = useState(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) {
        return JSON.parse(raw);
      }
    } catch {
      // Ignore storage read errors and fall back to initialValue
    }
    return typeof initialValue === 'function' ? initialValue() : initialValue;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota/storage errors
    }
  }, [key, value]);

  return [value, setValue];
}

export function toLocalISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getTodayISO() {
  return toLocalISO(new Date());
}

export function offsetDaysISO(daysOffset, fromDate = new Date()) {
  const d = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  d.setDate(d.getDate() + daysOffset);
  return toLocalISO(d);
}

export function capitalizeFirst(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export function formatFullDateAR(date = new Date()) {
  const formatted = new Intl.DateTimeFormat('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
  return capitalizeFirst(formatted);
}

export function formatDateHeading(iso) {
  const today = getTodayISO();
  const yesterday = offsetDaysISO(-1);
  if (iso === today) return 'Hoy';
  if (iso === yesterday) return 'Ayer';

  const date = parseLocalISO(iso);
  const formatted = new Intl.DateTimeFormat('es-AR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(date);
  return capitalizeFirst(formatted.replace('.', ''));
}

export function formatShortDate(iso) {
  const date = parseLocalISO(iso);
  return new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'short',
  })
    .format(date)
    .replace('.', '');
}

export function getCurrentWeekDays(refDate = new Date()) {
  const d = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  const day = d.getDay(); // 0 = Sun, 1 = Mon
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMonday);

  const labels = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  return labels.map((label, idx) => {
    const cur = new Date(monday);
    cur.setDate(monday.getDate() + idx);
    return {
      label,
      iso: toLocalISO(cur),
      dayNum: cur.getDate(),
      isToday: toLocalISO(cur) === getTodayISO(),
    };
  });
}

export function getCurrentMonthDays(refDate = new Date()) {
  const year = refDate.getFullYear();
  const month = refDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = new Date(year, month, 1).getDay();
  const leadingBlanks = firstWeekday === 0 ? 6 : firstWeekday - 1;

  const days = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const iso = toLocalISO(new Date(year, month, day));
    days.push({
      day,
      iso,
      isToday: iso === getTodayISO(),
    });
  }
  return {
    year,
    month,
    daysInMonth,
    leadingBlanks,
    monthName: capitalizeFirst(
      new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(refDate)
    ),
    days,
  };
}

export function formatARS(amount, { showDecimals = false } = {}) {
  const value = Number(amount) || 0;
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(value);
}

export function formatUSD(amount, { showDecimals = true } = {}) {
  const value = Number(amount) || 0;
  const formatted = new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(value);
  return `US$ ${formatted}`;
}

export function formatCompactARS(amount) {
  const value = Number(amount) || 0;
  if (Math.abs(value) >= 1_000_000) {
    return `$${(value / 1_000_000).toFixed(1).replace('.', ',')}M`;
  }
  if (Math.abs(value) >= 1_000) {
    return `$${Math.round(value / 1_000)}k`;
  }
  return `$${Math.round(value)}`;
}

export function getHabitStreak(completedDates = [], todayISO = getTodayISO()) {
  const set = new Set(completedDates);
  let streak = 0;
  let offset = set.has(todayISO) ? 0 : -1;

  while (true) {
    const iso = offsetDaysISO(offset);
    if (set.has(iso)) {
      streak += 1;
      offset -= 1;
    } else {
      break;
    }
  }
  return streak;
}

export function createId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function downloadFile(filename, content, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function splitCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === ',' || ch === ';') && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeCSVDate(raw) {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^["']|["']$/g, '');
  if (/^\d{4}-\d{2}-\d{2}/.test(cleaned)) {
    return cleaned.slice(0, 10);
  }
  const slashMatch = cleaned.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    const y = Number(slashMatch[3]);
    const month = a > 12 ? b : a;
    const day = a > 12 ? a : b;
    return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  const parsed = new Date(cleaned);
  if (!Number.isNaN(parsed.getTime())) {
    return toLocalISO(parsed);
  }
  return null;
}

// ------------------------------------------------------------
// MacroFactor Nutrition CSV Parser (Weight + Calories + P/C/G)
// ------------------------------------------------------------
export function parseMacroFactorCSV(csvText) {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { entries: [], error: 'El archivo CSV está vacío o no tiene filas de datos.' };
  }

  const headers = splitCSVLine(lines[0]).map((h) => h.toLowerCase());
  const dateIdx = headers.findIndex((h) => h.includes('date') || h.includes('fecha'));
  const weightKgIdx = headers.findIndex(
    (h) =>
      (h.includes('weight') || h.includes('peso')) &&
      (h.includes('kg') || (!h.includes('lb') && !h.includes('trend')))
  );
  const weightLbIdx = headers.findIndex(
    (h) => (h.includes('weight') || h.includes('peso')) && h.includes('lb') && !h.includes('trend')
  );
  const trendIdx = headers.findIndex(
    (h) => h.includes('trend') && (h.includes('weight') || h.includes('peso'))
  );
  const caloriesIdx = headers.findIndex(
    (h) => h.includes('calor') || h.includes('kcal') || h.includes('energy')
  );
  const proteinIdx = headers.findIndex((h) => h.includes('protein') || h.includes('prote'));
  const carbsIdx = headers.findIndex(
    (h) => h.includes('carb') || h.includes('hidrato') || h === 'c'
  );
  const fatIdx = headers.findIndex(
    (h) => h.includes('fat') || h.includes('grasa') || h === 'g'
  );

  if (dateIdx === -1) {
    return { entries: [], error: 'No se encontró la columna "Date" o "Fecha" en el CSV.' };
  }

  const activeWeightIdx = weightKgIdx !== -1 ? weightKgIdx : weightLbIdx !== -1 ? weightLbIdx : trendIdx;
  const isPounds = weightKgIdx === -1 && weightLbIdx !== -1;

  if (activeWeightIdx === -1 && caloriesIdx === -1 && proteinIdx === -1) {
    return {
      entries: [],
      error: 'No se encontraron columnas de peso, calorías o macros en el CSV.',
    };
  }

  const entries = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCSVLine(lines[i]);
    const date = normalizeCSVDate(cols[dateIdx]);
    if (!date) continue;

    const rawWeight =
      activeWeightIdx !== -1 ? cols[activeWeightIdx]?.replace(',', '.') : '';
    const parsedWeight = Number.parseFloat(rawWeight);
    const hasWeight = Number.isFinite(parsedWeight) && parsedWeight > 20 && parsedWeight < 400;
    const weight = hasWeight
      ? Number((isPounds ? parsedWeight * 0.45359237 : parsedWeight).toFixed(1))
      : null;

    const rawCalories =
      caloriesIdx !== -1 ? Number.parseFloat(cols[caloriesIdx]?.replace(',', '.')) : NaN;
    const rawProtein =
      proteinIdx !== -1 ? Number.parseFloat(cols[proteinIdx]?.replace(',', '.')) : NaN;
    const rawCarbs =
      carbsIdx !== -1 ? Number.parseFloat(cols[carbsIdx]?.replace(',', '.')) : NaN;
    const rawFat =
      fatIdx !== -1 ? Number.parseFloat(cols[fatIdx]?.replace(',', '.')) : NaN;

    if (
      weight === null &&
      !Number.isFinite(rawCalories) &&
      !Number.isFinite(rawProtein)
    ) {
      continue;
    }

    entries.push({
      date,
      weight,
      calories: Number.isFinite(rawCalories) ? Math.round(rawCalories) : undefined,
      protein: Number.isFinite(rawProtein) ? Math.round(rawProtein) : undefined,
      carbs: Number.isFinite(rawCarbs) ? Math.round(rawCarbs) : undefined,
      fat: Number.isFinite(rawFat) ? Math.round(rawFat) : undefined,
      macrosHit: Number.isFinite(rawProtein) ? rawProtein >= 140 : undefined,
    });
  }

  if (entries.length === 0) {
    return { entries: [], error: 'No se encontraron registros nutricionales válidos en el archivo.' };
  }

  return { entries, error: null };
}

export function buildSampleMacroFactorCSV() {
  const rows = ['Date,Weight (kg),Trend Weight (kg),Calories (kcal),Protein (g),Carbs (g),Fat (g)'];
  const baseWeights = [
    79.4, 79.2, 79.3, 79.0, 78.8, 78.9, 78.7, 78.6, 78.5, 78.7,
    78.4, 78.2, 78.3, 78.1, 78.0, 77.9, 78.1, 77.8, 77.7, 77.6,
    77.7, 77.5, 77.4, 77.5, 77.3, 77.2, 77.1, 77.2, 77.0, 76.9,
  ];
  let trend = 79.4;
  for (let i = 0; i < baseWeights.length; i++) {
    const daysAgo = baseWeights.length - 1 - i;
    const date = offsetDaysISO(-daysAgo);
    const w = baseWeights[i];
    trend = Number((trend * 0.85 + w * 0.15).toFixed(2));
    const kcal = 2280 + ((i * 73) % 240) - 100;
    const prot = 152 + ((i * 19) % 28);
    const fat = 62 + ((i * 11) % 14);
    const carbs = Math.round((kcal - prot * 4 - fat * 9) / 4);
    rows.push(`${date},${w},${trend},${kcal},${prot},${carbs},${fat}`);
  }
  return rows.join('\n');
}

// ------------------------------------------------------------
// Workouts CSV Parser (MacroFactor Workouts & Generic Sessions)
// ------------------------------------------------------------
function inferActivitiesFromText(text = '') {
  const norm = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const found = [];
  if (/(gym|fuerza|pesas|upper|lower|push|pull|legs|sentadilla|press|bench|squat|deadlift|muscul)/.test(norm)) {
    found.push('gym');
  }
  if (/(bjj|jiu|lucha|grappling|nogi|no-gi|gi|wrestling|guardia|takedown)/.test(norm)) {
    found.push('bjj');
  }
  if (/(sparring|guanteo|mma|boxing|boxeo|striking|rounds?)/.test(norm)) {
    found.push('sparring');
  }
  if (/(descanso|rest|movilidad|recovery)/.test(norm)) {
    found.push('descanso');
  }
  return found.length > 0 ? found : ['gym'];
}

export function parseWorkoutsCSV(csvText) {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { entries: [], error: 'El CSV de entrenamientos está vacío o no tiene filas.' };
  }

  const headers = splitCSVLine(lines[0]).map((h) => h.toLowerCase());
  const dateIdx = headers.findIndex((h) => h.includes('date') || h.includes('fecha'));
  const workoutIdx = headers.findIndex(
    (h) =>
      h.includes('workout') ||
      h.includes('session') ||
      h.includes('sesion') ||
      h.includes('actividad') ||
      h.includes('tipo') ||
      h.includes('title')
  );
  const exerciseIdx = headers.findIndex(
    (h) => h.includes('exercise') || h.includes('ejercicio')
  );
  const setsIdx = headers.findIndex((h) => h.includes('set') || h.includes('serie'));
  const repsIdx = headers.findIndex((h) => h.includes('rep'));
  const loadIdx = headers.findIndex(
    (h) =>
      (h.includes('weight') || h.includes('load') || h.includes('carga') || h.includes('peso')) &&
      !h.includes('body')
  );
  const durationIdx = headers.findIndex(
    (h) => h.includes('duration') || h.includes('duracion') || h.includes('duración') || h.includes('min')
  );
  const rpeIdx = headers.findIndex(
    (h) => h.includes('rpe') || h.includes('esfuerzo') || h.includes('rir')
  );
  const notesIdx = headers.findIndex(
    (h) =>
      h.includes('note') ||
      h.includes('nota') ||
      h.includes('detalle') ||
      h.includes('comment') ||
      h.includes('tecnica') ||
      h.includes('técnica')
  );

  if (dateIdx === -1) {
    return { entries: [], error: 'No se encontró la columna "Date" o "Fecha" en el CSV de entrenos.' };
  }

  const groupedByDate = new Map();

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCSVLine(lines[i]);
    const date = normalizeCSVDate(cols[dateIdx]);
    if (!date) continue;

    if (!groupedByDate.has(date)) {
      groupedByDate.set(date, {
        date,
        activitiesSet: new Set(),
        durations: [],
        rpes: [],
        noteParts: [],
      });
    }
    const bucket = groupedByDate.get(date);

    const workoutName = workoutIdx !== -1 ? cols[workoutIdx] : '';
    const exerciseName = exerciseIdx !== -1 ? cols[exerciseIdx] : '';
    const rawNotes = notesIdx !== -1 ? cols[notesIdx] : '';

    const inferred = inferActivitiesFromText(`${workoutName} ${exerciseName} ${rawNotes}`);
    for (const act of inferred) bucket.activitiesSet.add(act);

    if (durationIdx !== -1) {
      const dur = Number.parseFloat(cols[durationIdx]?.replace(',', '.'));
      if (Number.isFinite(dur) && dur > 0) bucket.durations.push(Math.round(dur));
    }

    if (rpeIdx !== -1) {
      const rpeVal = Number.parseFloat(cols[rpeIdx]?.replace(',', '.'));
      if (Number.isFinite(rpeVal) && rpeVal >= 1 && rpeVal <= 10) {
        bucket.rpes.push(rpeVal);
      }
    }

    if (exerciseName) {
      const sets = setsIdx !== -1 ? cols[setsIdx] : '';
      const reps = repsIdx !== -1 ? cols[repsIdx] : '';
      const load = loadIdx !== -1 ? cols[loadIdx] : '';
      let piece = exerciseName;
      if (sets && reps) piece += ` ${sets}x${reps}`;
      else if (reps) piece += ` (${reps} reps)`;
      if (load && Number.parseFloat(load) > 0) piece += ` @ ${load}kg`;
      if (rawNotes) piece += ` — ${rawNotes}`;
      bucket.noteParts.push(piece);
    } else if (rawNotes) {
      bucket.noteParts.push(
        workoutName && !rawNotes.toLowerCase().includes(workoutName.toLowerCase())
          ? `${workoutName}: ${rawNotes}`
          : rawNotes
      );
    } else if (workoutName) {
      bucket.noteParts.push(workoutName);
    }
  }

  const entries = Array.from(groupedByDate.values()).map((b) => {
    const avgRpe =
      b.rpes.length > 0
        ? Math.round(b.rpes.reduce((s, v) => s + v, 0) / b.rpes.length)
        : undefined;
    const durationMin =
      b.durations.length > 0 ? Math.max(...b.durations) : undefined;
    return {
      date: b.date,
      activities: Array.from(b.activitiesSet),
      durationMin,
      rpe: avgRpe,
      notes: b.noteParts.join(' · '),
    };
  });

  if (entries.length === 0) {
    return { entries: [], error: 'No se encontraron sesiones válidas en el CSV de entrenamientos.' };
  }

  return { entries, error: null };
}

export function buildSampleWorkoutsCSV() {
  const rows = [
    'Date,Workout Name,Exercise,Sets,Reps,Weight (kg),Duration (min),RPE,Notes',
    `${offsetDaysISO(-10)},Upper Fuerza,Press banca plano,4,6,82.5,65,8,Última serie con pausa de 1s`,
    `${offsetDaysISO(-10)},Upper Fuerza,Dominadas lastradas,4,8,12.5,65,8,Buen control excéntrico`,
    `${offsetDaysISO(-8)},BJJ No-Gi,,0,0,0,75,7,"Drills de pasaje knee-cut + 5 rounds de 5 min arrancando desde media guardia"`,
    `${offsetDaysISO(-6)},Lower Fuerza,Sentadilla trasera,4,5,115,70,8.5,Profundidad sólida sin fatiga lumbar`,
    `${offsetDaysISO(-6)},Lower Fuerza,Peso muerto rumano,3,8,100,70,8,Foco en bisagra de cadera`,
    `${offsetDaysISO(-4)},Sparring MMA,,0,0,0,60,9,"4 rounds de 5 min combinando jab-cross con entrada a la jaula y underhook"`,
    `${offsetDaysISO(-2)},Full Body + BJJ,,0,0,0,85,8,"Press militar 4x6 @ 55kg + clase técnica de escapes de espalda"`,
  ];
  return rows.join('\n');
}
