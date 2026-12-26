import * as XLSX from 'xlsx';
import { createId, offsetDaysISO, toLocalISO } from './storage.js';
import { getDaySessions } from '../data/trainingTaxonomy.js';

function normHeader(raw) {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function parseNumber(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : NaN;
  if (val === null || val === undefined || val === '') return NaN;
  const cleaned = String(val).trim().replace(',', '.');
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

function normalizeAnyDate(raw) {
  if (raw === null || raw === undefined || raw === '') return null;

  // Excel serial number (e.g. 46016)
  if (typeof raw === 'number' && raw > 20000 && raw < 90000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return toLocalISO(raw);
  }

  const cleaned = String(raw).trim().replace(/^["']|["']$/g, '');
  if (!cleaned) return null;

  // ISO prefix: YYYY-MM-DD or YYYY/MM/DD (optionally with timestamp)
  const isoMatch = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${String(Number(isoMatch[2])).padStart(2, '0')}-${String(
      Number(isoMatch[3])
    ).padStart(2, '0')}`;
  }

  // Slash or dash date: MM/DD/YYYY or DD/MM/YYYY
  const slashMatch = cleaned.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    let y = Number(slashMatch[3]);
    if (y < 100) y += 2000;
    const month = a > 12 ? b : a;
    const day = a > 12 ? a : b;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // Fallback JS Date parse (e.g. "Dec 20, 2026")
  const jsDate = new Date(cleaned);
  if (!Number.isNaN(jsDate.getTime())) {
    return toLocalISO(jsDate);
  }

  return null;
}

function findHeaderIndex(headers, matchers) {
  for (const matcher of matchers) {
    const idx = headers.findIndex((h) => matcher(h));
    if (idx !== -1) return idx;
  }
  return -1;
}

function inferActivitiesFromText(text = '') {
  const norm = normHeader(text);
  const found = [];
  if (
    /(gym|fuerza|pesas|upper|lower|push|pull|legs|full\s*body|sentadilla|press|bench|squat|deadlift|hypertrophy|muscul|workout|rutina|barbell|dumbbell|cable|row|pull-?up|dominad)/.test(
      norm
    )
  ) {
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

function inspectSheetColumns(headers) {
  const dateIdx = findHeaderIndex(headers, [
    (h) => h === 'date' || h === 'fecha',
    (h) => h.includes('date') || h.includes('fecha') || h.includes('start time') || h.includes('day'),
  ]);

  // Nutrition column matchers (flexible for MacroFactor & Spanish exports)
  const scaleWeightIdx = findHeaderIndex(headers, [
    (h) => (h.includes('scale weight') || h === 'weight' || h.startsWith('weight (')) && !h.includes('trend'),
    (h) => (h.includes('body weight') || h.includes('peso corporal') || h === 'peso' || h.startsWith('peso (')) && !h.includes('trend'),
  ]);
  const trendWeightIdx = findHeaderIndex(headers, [
    (h) => h.includes('trend') && (h.includes('weight') || h.includes('peso')),
    (h) => h === 'trend' || h.includes('peso tendencia'),
  ]);
  const caloriesIdx = findHeaderIndex(headers, [
    (h) => h.includes('calor') || h.includes('kcal') || h.includes('energy') || h.includes('energia'),
  ]);
  const proteinIdx = findHeaderIndex(headers, [
    (h) => h.includes('protein') || h.includes('prote'),
  ]);
  const carbsIdx = findHeaderIndex(headers, [
    (h) => h.includes('carb') || h.includes('hidrato') || h === 'c',
  ]);
  const fatIdx = findHeaderIndex(headers, [
    (h) => (h.includes('fat') && !h.includes('body')) || h.includes('grasa') || h === 'g',
  ]);

  // Workouts column matchers (flexible for MF Workouts, Strong, Hevy, generic CSV/XLSX)
  const workoutIdx = findHeaderIndex(headers, [
    (h) => h.includes('workout') && !h.includes('note') && !h.includes('duration'),
    (h) => h.includes('routine') || h.includes('rutina') || h.includes('sesion') || h.includes('session'),
    (h) => h.includes('actividad') || h === 'tipo' || h === 'title',
  ]);
  const exerciseIdx = findHeaderIndex(headers, [
    (h) => h.includes('exercise') && !h.includes('note'),
    (h) => h.includes('ejercicio') || h.includes('movement') || h.includes('movimiento'),
  ]);
  const setsIdx = findHeaderIndex(headers, [
    (h) => h === 'sets' || h === 'series' || h.includes('set order') || h.includes('set number') || h === 'set',
  ]);
  const repsIdx = findHeaderIndex(headers, [
    (h) => h === 'reps' || h.includes('rep'),
  ]);
  const loadIdx = findHeaderIndex(headers, [
    (h) =>
      (h.includes('load') || h.includes('carga') || h === 'weight' || h.startsWith('weight (')) &&
      !h.includes('body') &&
      !h.includes('scale') &&
      !h.includes('trend'),
  ]);
  const durationIdx = findHeaderIndex(headers, [
    (h) => h.includes('duration') || h.includes('duracion') || h.includes('minutes') || h.includes('min'),
  ]);
  const rpeIdx = findHeaderIndex(headers, [
    (h) => h === 'rpe' || h.includes('rpe') || h.includes('esfuerzo'),
  ]);
  const notesIdx = findHeaderIndex(headers, [
    (h) =>
      h.includes('note') ||
      h.includes('nota') ||
      h.includes('detalle') ||
      h.includes('comment') ||
      h.includes('tecnica'),
  ]);

  const hasWorkoutSignals =
    exerciseIdx !== -1 ||
    repsIdx !== -1 ||
    setsIdx !== -1 ||
    workoutIdx !== -1;

  // Avoid misclassifying exercise load "Weight (kg)" as body scale weight when workout columns are present
  const effectiveScaleWeightIdx =
    hasWorkoutSignals &&
    scaleWeightIdx !== -1 &&
    !headers[scaleWeightIdx].includes('scale') &&
    !headers[scaleWeightIdx].includes('body') &&
    caloriesIdx === -1 &&
    proteinIdx === -1 &&
    trendWeightIdx === -1
      ? -1
      : scaleWeightIdx;

  const hasNutritionSignals =
    effectiveScaleWeightIdx !== -1 ||
    trendWeightIdx !== -1 ||
    caloriesIdx !== -1 ||
    proteinIdx !== -1 ||
    carbsIdx !== -1 ||
    fatIdx !== -1;

  return {
    dateIdx,
    scaleWeightIdx: effectiveScaleWeightIdx,
    trendWeightIdx,
    caloriesIdx,
    proteinIdx,
    carbsIdx,
    fatIdx,
    workoutIdx,
    exerciseIdx,
    setsIdx,
    repsIdx,
    loadIdx: hasWorkoutSignals ? loadIdx : -1,
    durationIdx,
    rpeIdx,
    notesIdx,
    hasNutritionSignals,
    hasWorkoutSignals,
  };
}

function isPoundsHeader(header = '') {
  return /\b(lb|lbs|pound|pounds)\b/.test(header);
}

function parseDurationToMinutes(raw) {
  if (raw === null || raw === undefined || raw === '') return NaN;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return NaN;
    // If value looks like seconds (e.g. > 300), convert to minutes
    return raw > 300 ? Math.round(raw / 60) : Math.round(raw);
  }
  const str = String(raw).trim().toLowerCase();
  // Format "1h 15m" or "75m"
  const hmMatch = str.match(/(?:(\d+)\s*h)?\s*(\d+)\s*m/);
  if (hmMatch) {
    const h = Number(hmMatch[1] || 0);
    const m = Number(hmMatch[2] || 0);
    return h * 60 + m;
  }
  // Format "01:15:00"
  const colonMatch = str.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (colonMatch) {
    if (colonMatch[3] !== undefined) {
      return Number(colonMatch[1]) * 60 + Number(colonMatch[2]);
    }
    return Number(colonMatch[1]);
  }
  const n = parseNumber(str);
  if (!Number.isFinite(n) || n <= 0) return NaN;
  return n > 300 ? Math.round(n / 60) : Math.round(n);
}

function extractNutritionRows(rows, headers, cols, nutritionMap) {
  const scaleIsLb = cols.scaleWeightIdx !== -1 && isPoundsHeader(headers[cols.scaleWeightIdx]);
  const trendIsLb = cols.trendWeightIdx !== -1 && isPoundsHeader(headers[cols.trendWeightIdx]);

  let count = 0;
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;
    const date = normalizeAnyDate(row[cols.dateIdx]);
    if (!date) continue;

    const rawScale = cols.scaleWeightIdx !== -1 ? parseNumber(row[cols.scaleWeightIdx]) : NaN;
    const rawTrend = cols.trendWeightIdx !== -1 ? parseNumber(row[cols.trendWeightIdx]) : NaN;
    const rawCal = cols.caloriesIdx !== -1 ? parseNumber(row[cols.caloriesIdx]) : NaN;
    const rawProt = cols.proteinIdx !== -1 ? parseNumber(row[cols.proteinIdx]) : NaN;
    const rawCarbs = cols.carbsIdx !== -1 ? parseNumber(row[cols.carbsIdx]) : NaN;
    const rawFat = cols.fatIdx !== -1 ? parseNumber(row[cols.fatIdx]) : NaN;

    const validScale = Number.isFinite(rawScale) && rawScale > 20 && rawScale < 500;
    const validTrend = Number.isFinite(rawTrend) && rawTrend > 20 && rawTrend < 500;

    if (
      !validScale &&
      !validTrend &&
      !Number.isFinite(rawCal) &&
      !Number.isFinite(rawProt) &&
      !Number.isFinite(rawCarbs) &&
      !Number.isFinite(rawFat)
    ) {
      continue;
    }

    const existing = nutritionMap.get(date) || { date };

    if (validScale) {
      const kg = scaleIsLb ? rawScale * 0.45359237 : rawScale;
      existing.weight = Number(kg.toFixed(1));
    }
    if (validTrend) {
      const tKg = trendIsLb ? rawTrend * 0.45359237 : rawTrend;
      existing.trendWeight = Number(tKg.toFixed(1));
      if (existing.weight === undefined) {
        existing.weight = existing.trendWeight;
      }
    }
    if (Number.isFinite(rawCal) && rawCal > 0) existing.calories = Math.round(rawCal);
    if (Number.isFinite(rawProt) && rawProt >= 0) {
      existing.protein = Math.round(rawProt);
      existing.macrosHit = rawProt >= 140;
    }
    if (Number.isFinite(rawCarbs) && rawCarbs >= 0) existing.carbs = Math.round(rawCarbs);
    if (Number.isFinite(rawFat) && rawFat >= 0) existing.fat = Math.round(rawFat);

    nutritionMap.set(date, existing);
    count += 1;
  }
  return count;
}

function extractWorkoutRows(rows, headers, cols, workoutBuckets) {
  const loadIsLb = cols.loadIdx !== -1 && isPoundsHeader(headers[cols.loadIdx]);
  const isSetOrderCol =
    cols.setsIdx !== -1 &&
    (headers[cols.setsIdx].includes('order') ||
      headers[cols.setsIdx].includes('number') ||
      headers[cols.setsIdx] === 'set');

  let count = 0;
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;
    const date = normalizeAnyDate(row[cols.dateIdx]);
    if (!date) continue;

    const workoutName =
      cols.workoutIdx !== -1 ? String(row[cols.workoutIdx] ?? '').trim() : '';
    const exerciseName =
      cols.exerciseIdx !== -1 ? String(row[cols.exerciseIdx] ?? '').trim() : '';
    const rawNotes =
      cols.notesIdx !== -1 ? String(row[cols.notesIdx] ?? '').trim() : '';
    const setsVal = cols.setsIdx !== -1 ? parseNumber(row[cols.setsIdx]) : NaN;
    const repsVal = cols.repsIdx !== -1 ? parseNumber(row[cols.repsIdx]) : NaN;
    const rawLoad = cols.loadIdx !== -1 ? parseNumber(row[cols.loadIdx]) : NaN;
    const durVal = cols.durationIdx !== -1 ? parseDurationToMinutes(row[cols.durationIdx]) : NaN;
    const rpeVal = cols.rpeIdx !== -1 ? parseNumber(row[cols.rpeIdx]) : NaN;

    if (!workoutName && !exerciseName && !rawNotes && !Number.isFinite(durVal)) {
      continue;
    }

    if (!workoutBuckets.has(date)) {
      workoutBuckets.set(date, {
        date,
        workoutNames: new Set(),
        activitiesSet: new Set(),
        durations: [],
        rpes: [],
        exercises: new Map(), // exerciseName -> { setCount, repsList, maxLoadKg, notes: Set }
        sessionNotes: new Set(),
      });
    }

    const bucket = workoutBuckets.get(date);
    if (workoutName) bucket.workoutNames.add(workoutName);

    const inferred = inferActivitiesFromText(`${workoutName} ${exerciseName} ${rawNotes}`);
    for (const act of inferred) bucket.activitiesSet.add(act);

    if (Number.isFinite(durVal) && durVal > 0) bucket.durations.push(durVal);
    if (Number.isFinite(rpeVal) && rpeVal >= 1 && rpeVal <= 10) {
      bucket.rpes.push(rpeVal);
    }

    if (exerciseName) {
      if (!bucket.exercises.has(exerciseName)) {
        bucket.exercises.set(exerciseName, {
          name: exerciseName,
          explicitSets: 0,
          rowCount: 0,
          repsList: [],
          maxLoadKg: 0,
          notes: new Set(),
        });
      }
      const ex = bucket.exercises.get(exerciseName);
      ex.rowCount += 1;
      if (!isSetOrderCol && Number.isFinite(setsVal) && setsVal > 0) {
        ex.explicitSets = Math.max(ex.explicitSets, Math.round(setsVal));
      }
      if (Number.isFinite(repsVal) && repsVal > 0) {
        ex.repsList.push(Math.round(repsVal));
      }
      if (Number.isFinite(rawLoad) && rawLoad > 0) {
        const kg = loadIsLb ? rawLoad * 0.45359237 : rawLoad;
        ex.maxLoadKg = Math.max(ex.maxLoadKg, Number(kg.toFixed(1)));
      }
      if (rawNotes) ex.notes.add(rawNotes);
    } else if (rawNotes) {
      bucket.sessionNotes.add(rawNotes);
    }

    count += 1;
  }
  return count;
}

function finalizeWorkoutBuckets(workoutBuckets) {
  return Array.from(workoutBuckets.values()).map((b) => {
    const parts = [];
    const workoutHeader = Array.from(b.workoutNames).join(' / ');

    if (b.exercises.size > 0) {
      for (const ex of b.exercises.values()) {
        const sets = ex.explicitSets > 0 ? ex.explicitSets : ex.rowCount;
        let line = ex.name;
        if (ex.repsList.length > 0) {
          const minR = Math.min(...ex.repsList);
          const maxR = Math.max(...ex.repsList);
          const repsStr = minR === maxR ? String(minR) : `${minR}-${maxR}`;
          line += ` ${sets}x${repsStr}`;
        } else if (sets > 1) {
          line += ` (${sets} series)`;
        }
        if (ex.maxLoadKg > 0) {
          line += ` @ ${String(ex.maxLoadKg).replace('.', ',')}kg`;
        }
        const exNote = Array.from(ex.notes).join('; ');
        if (exNote) line += ` — ${exNote}`;
        parts.push(line);
      }
    }

    for (const sn of b.sessionNotes) {
      parts.push(sn);
    }

    let notes = parts.join(' · ');
    if (workoutHeader && notes && !notes.toLowerCase().includes(workoutHeader.toLowerCase())) {
      notes = `${workoutHeader}: ${notes}`;
    } else if (!notes && workoutHeader) {
      notes = workoutHeader;
    }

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
      notes,
    };
  });
}

/**
 * Unified parser for .xlsx, .xls, and .csv files from MacroFactor & MF Workouts.
 * Accepts an ArrayBuffer or UTF-8 string + filename.
 */
export function parseSmartSpreadsheet(input, filename = 'archivo.xlsx') {
  try {
    const isString = typeof input === 'string';
    const workbook = XLSX.read(input, {
      type: isString ? 'string' : 'array',
      raw: false,
      cellDates: false,
    });

    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      return {
        nutritionEntries: [],
        workoutEntries: [],
        detectedSources: [],
        sheetsUsed: [],
        error: 'El archivo no contiene hojas ni datos legibles.',
      };
    }

    // Prioritize summary sheets over granular per-item "Food Log" sheets in multi-sheet MacroFactor XLSX
    const normalizedSheetNames = workbook.SheetNames.map((n) => normHeader(n));
    const hasSummaryNutritionSheet = normalizedSheetNames.some(
      (n) =>
        n.includes('quick export') ||
        n.includes('calories') ||
        n.includes('macro') ||
        n.includes('scale weight') ||
        n.includes('weight trend')
    );

    const nutritionMap = new Map();
    const workoutBuckets = new Map();
    const sheetsUsed = [];

    for (const sheetName of workbook.SheetNames) {
      const sheetNorm = normHeader(sheetName);
      // Skip per-food-item log when daily summary sheets exist (avoids overwriting daily totals with single meal rows)
      if (hasSummaryNutritionSheet && sheetNorm.includes('food log')) {
        continue;
      }

      const sheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(sheet, {
        header: 1,
        defval: '',
        blankrows: false,
      });

      if (!rows || rows.length < 2) continue;

      const headers = rows[0].map((h) => normHeader(h));
      const cols = inspectSheetColumns(headers);
      if (cols.dateIdx === -1) continue;

      let sheetMatched = false;

      if (cols.hasNutritionSignals) {
        const added = extractNutritionRows(rows, headers, cols, nutritionMap);
        if (added > 0) sheetMatched = true;
      }

      if (cols.hasWorkoutSignals) {
        const added = extractWorkoutRows(rows, headers, cols, workoutBuckets);
        if (added > 0) sheetMatched = true;
      }

      if (sheetMatched) {
        sheetsUsed.push(sheetName);
      }
    }

    const nutritionEntries = Array.from(nutritionMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    const workoutEntries = finalizeWorkoutBuckets(workoutBuckets).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    const detectedSources = [];
    if (nutritionEntries.length > 0) detectedSources.push('MacroFactor Nutrición');
    if (workoutEntries.length > 0) detectedSources.push('MF Workouts');

    if (nutritionEntries.length === 0 && workoutEntries.length === 0) {
      return {
        nutritionEntries: [],
        workoutEntries: [],
        detectedSources: [],
        sheetsUsed: [],
        error: `No se detectaron columnas de MacroFactor (peso/macros) ni de entrenamientos en "${filename}".`,
      };
    }

    return {
      nutritionEntries,
      workoutEntries,
      detectedSources,
      sheetsUsed,
      error: null,
    };
  } catch (err) {
    return {
      nutritionEntries: [],
      workoutEntries: [],
      detectedSources: [],
      sheetsUsed: [],
      error: `No se pudo leer "${filename}". Verificá que sea un archivo .xlsx o .csv válido.`,
    };
  }
}

export async function parseUploadedFile(file) {
  const name = file?.name || 'export.xlsx';
  const lower = name.toLowerCase();
  if (lower.endsWith('.csv') || file.type === 'text/csv') {
    const text = await file.text();
    return parseSmartSpreadsheet(text, name);
  }
  const buffer = await file.arrayBuffer();
  return parseSmartSpreadsheet(new Uint8Array(buffer), name);
}

/**
 * Smart deduplication merge into localStorage trainingLogs map (keyed by YYYY-MM-DD).
 * Updates existing dates cleanly without creating duplicate records.
 */
function inferHierarchySession(text = '') {
  const n = normHeader(text);
  if (/(sparring|guanteo)/.test(n)) {
    return { categoryId: 'artes_marciales', subcategoryId: 'sparring', details: {} };
  }
  if (/(bjj\s*gi|\bgi\b)/.test(n) && !/(no-?gi)/.test(n)) {
    return { categoryId: 'artes_marciales', subcategoryId: 'bjj_gi', details: {} };
  }
  if (/(bjj|jiu|grappling|no-?gi|guardia)/.test(n)) {
    return { categoryId: 'artes_marciales', subcategoryId: 'bjj_nogi', details: {} };
  }
  if (/(wrestling|lucha|takedown|jaula)/.test(n)) {
    return { categoryId: 'artes_marciales', subcategoryId: 'wrestling', details: {} };
  }
  if (/(kickboxing|muay\s*thai)/.test(n)) {
    return { categoryId: 'artes_marciales', subcategoryId: 'kickboxing', details: {} };
  }
  if (/(boxeo|boxing)/.test(n)) {
    return { categoryId: 'artes_marciales', subcategoryId: 'boxeo', details: {} };
  }
  if (/\bmma\b/.test(n)) {
    return { categoryId: 'artes_marciales', subcategoryId: 'mma', details: {} };
  }
  if (/(cardio|correr|running|bici|ciclismo|soga|zona\s*[1-5]|z[1-5])/.test(n)) {
    return { categoryId: 'gym', subcategoryId: 'cardio', details: {} };
  }
  if (/(hiit|resistencia|sprint|circuito)/.test(n)) {
    return { categoryId: 'gym', subcategoryId: 'resistencia', details: {} };
  }
  if (/(potencia|pliometr|salto)/.test(n)) {
    return { categoryId: 'gym', subcategoryId: 'potencia', details: {} };
  }
  if (/(descanso|rest|movilidad|estiramiento)/.test(n)) {
    return { categoryId: 'recuperacion', subcategoryId: 'movilidad', details: {} };
  }
  const focus = /(upper|superior|pecho|espalda|press\s*banca|dominad)/.test(n)
    ? 'Tren superior'
    : /(lower|inferior|pierna|sentadilla|squat|deadlift|peso\s*muerto)/.test(n)
    ? 'Tren inferior'
    : /(full\s*body)/.test(n)
    ? 'Full body'
    : undefined;
  return {
    categoryId: 'gym',
    subcategoryId: 'fuerza',
    details: focus ? { focus } : {},
  };
}

export function mergeImportedIntoLogs(prevLogs, parsed) {
  const next = { ...prevLogs };
  let nutritionAdded = 0;
  let nutritionUpdated = 0;
  let workoutsAdded = 0;
  let workoutsUpdated = 0;

  for (const entry of parsed.nutritionEntries || []) {
    const existing = next[entry.date];
    const hadNutrition = Boolean(
      existing &&
        (typeof existing.weight === 'number' ||
          existing.calories !== undefined ||
          existing.protein !== undefined)
    );
    if (hadNutrition) nutritionUpdated += 1;
    else nutritionAdded += 1;

    next[entry.date] = {
      date: entry.date,
      sessions: existing ? getDaySessions(existing) : [],
      ...existing,
      weight: entry.weight !== undefined ? entry.weight : existing?.weight ?? null,
      trendWeight:
        entry.trendWeight !== undefined
          ? entry.trendWeight
          : existing?.trendWeight,
      calories: entry.calories ?? existing?.calories,
      protein: entry.protein ?? existing?.protein,
      carbs: entry.carbs ?? existing?.carbs,
      fat: entry.fat ?? existing?.fat,
      macrosHit:
        entry.macrosHit !== undefined
          ? entry.macrosHit
          : existing?.macrosHit ?? false,
    };
  }

  for (const entry of parsed.workoutEntries || []) {
    const existing = next[entry.date];
    const existingSessions = existing ? getDaySessions(existing) : [];
    const inferred = inferHierarchySession(entry.notes || '');
    const importedSession = {
      id: `mf_${entry.date}`,
      categoryId: inferred.categoryId,
      subcategoryId: inferred.subcategoryId,
      details: inferred.details,
      durationMin: entry.durationMin ?? null,
      rpe: entry.rpe ?? null,
      notes: entry.notes || '',
      source: 'mf_import',
    };

    const existingImportIdx = existingSessions.findIndex(
      (s) => s.id === importedSession.id || s.notes === importedSession.notes
    );
    let nextSessions;
    if (existingImportIdx !== -1) {
      workoutsUpdated += 1;
      nextSessions = existingSessions.map((s, idx) =>
        idx === existingImportIdx ? { ...s, ...importedSession } : s
      );
    } else if (existingSessions.length > 0 && !existing?.sessions) {
      workoutsUpdated += 1;
      nextSessions = [importedSession];
    } else {
      workoutsAdded += 1;
      nextSessions = [...existingSessions, importedSession];
    }

    next[entry.date] = {
      date: entry.date,
      weight: existing?.weight ?? null,
      macrosHit: existing?.macrosHit ?? false,
      ...existing,
      sessions: nextSessions,
    };
  }

  // Build crisp human summary
  const summaryParts = [];
  if (nutritionAdded > 0 && nutritionUpdated > 0) {
    summaryParts.push(
      `${nutritionAdded} días de nutrición agregados y ${nutritionUpdated} actualizados`
    );
  } else if (nutritionUpdated > 0) {
    summaryParts.push(
      `${nutritionUpdated} ${
        nutritionUpdated === 1 ? 'día de nutrición actualizado' : 'días de nutrición actualizados'
      }`
    );
  } else if (nutritionAdded > 0) {
    summaryParts.push(
      `${nutritionAdded} ${
        nutritionAdded === 1 ? 'día de nutrición agregado' : 'días de nutrición agregados'
      }`
    );
  }

  if (workoutsAdded > 0 && workoutsUpdated > 0) {
    summaryParts.push(
      `${workoutsAdded} sesiones agregadas y ${workoutsUpdated} actualizadas`
    );
  } else if (workoutsAdded > 0) {
    summaryParts.push(
      `${workoutsAdded} ${
        workoutsAdded === 1 ? 'sesión de entreno agregada' : 'sesiones de entreno agregadas'
      }`
    );
  } else if (workoutsUpdated > 0) {
    summaryParts.push(
      `${workoutsUpdated} ${
        workoutsUpdated === 1 ? 'sesión de entreno actualizada' : 'sesiones de entreno actualizadas'
      }`
    );
  }

  return {
    nextLogs: next,
    stats: {
      nutritionAdded,
      nutritionUpdated,
      workoutsAdded,
      workoutsUpdated,
    },
    summary: summaryParts.join(' · ') || 'Archivo procesado sin cambios nuevos.',
  };
}

/**
 * Generates a realistic multi-sheet MacroFactor .xlsx workbook (ArrayBuffer) for testing
 * the exact multi-sheet Excel flow in the browser.
 */
export function buildSampleMacroFactorXLSX() {
  const wb = XLSX.utils.book_new();
  const baseWeights = [
    79.4, 79.2, 79.3, 79.0, 78.8, 78.9, 78.7, 78.6, 78.5, 78.7,
    78.4, 78.2, 78.3, 78.1, 78.0, 77.9, 78.1, 77.8, 77.7, 77.6,
    77.7, 77.5, 77.4, 77.5, 77.3, 77.2, 77.1, 77.2, 77.0, 76.9,
  ];

  const scaleRows = [['Date', 'Weight (kg)']];
  const macroRows = [['Date', 'Calories (kcal)', 'Protein (g)', 'Carbs (g)', 'Fat (g)']];
  const trendRows = [['Date', 'Trend Weight (kg)']];

  let trend = 79.4;
  for (let i = 0; i < baseWeights.length; i++) {
    const date = offsetDaysISO(-(baseWeights.length - 1 - i));
    const w = baseWeights[i];
    trend = Number((trend * 0.85 + w * 0.15).toFixed(2));
    const kcal = 2280 + ((i * 73) % 240) - 100;
    const prot = 154 + ((i * 19) % 26);
    const fat = 62 + ((i * 11) % 14);
    const carbs = Math.round((kcal - prot * 4 - fat * 9) / 4);

    scaleRows.push([date, w]);
    trendRows.push([date, trend]);
    macroRows.push([date, kcal, prot, carbs, fat]);
  }

  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(scaleRows), 'Scale Weight');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(trendRows), 'Weight Trend');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(macroRows), 'Calories & Macros');

  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
}

/**
 * Generates a realistic MacroFactor Workouts .xlsx workbook (per-set rows) for testing.
 */
export function buildSampleWorkoutsXLSX() {
  const wb = XLSX.utils.book_new();
  const d1 = offsetDaysISO(-16);
  const d2 = offsetDaysISO(-15);
  const d3 = offsetDaysISO(-14);
  const d4 = offsetDaysISO(-2);

  const rows = [
    ['Date', 'Workout Name', 'Exercise', 'Set Order', 'Reps', 'Weight (kg)', 'Duration (min)', 'RPE', 'Notes'],
    [d1, 'Upper Fuerza', 'Press banca plano', 1, 6, 82.5, 65, 8, 'Pausa controlada'],
    [d1, 'Upper Fuerza', 'Press banca plano', 2, 6, 82.5, 65, 8, ''],
    [d1, 'Upper Fuerza', 'Press banca plano', 3, 6, 85, 65, 8.5, ''],
    [d1, 'Upper Fuerza', 'Press banca plano', 4, 6, 85, 65, 9, ''],
    [d1, 'Upper Fuerza', 'Dominadas lastradas', 1, 8, 12.5, 65, 8, ''],
    [d1, 'Upper Fuerza', 'Dominadas lastradas', 2, 8, 12.5, 65, 8, ''],
    [d1, 'Upper Fuerza', 'Dominadas lastradas', 3, 8, 12.5, 65, 8.5, ''],
    [d2, 'BJJ No-Gi', '', '', '', '', 75, 7, 'Drills de pasaje knee-cut + 5 rounds desde media guardia'],
    [d3, 'Lower Fuerza', 'Sentadilla trasera', 1, 5, 115, 70, 8, 'Profundidad sólida'],
    [d3, 'Lower Fuerza', 'Sentadilla trasera', 2, 5, 115, 70, 8, ''],
    [d3, 'Lower Fuerza', 'Sentadilla trasera', 3, 5, 117.5, 70, 8.5, ''],
    [d3, 'Lower Fuerza', 'Peso muerto rumano', 1, 8, 100, 70, 8, ''],
    [d3, 'Lower Fuerza', 'Peso muerto rumano', 2, 8, 100, 70, 8, ''],
    [d3, 'Lower Fuerza', 'Peso muerto rumano', 3, 8, 100, 70, 8, ''],
    [d4, 'Sparring MMA', '', '', '', '', 60, 9, '4 rounds de 5 min combinando jab-cross con entrada a jaula y underhook'],
  ];

  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Workouts');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
}
