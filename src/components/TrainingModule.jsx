import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileSpreadsheet,
  Flame,
  Scale,
  Share2,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  Area,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ACTIVITY_OPTIONS } from '../data/initialData.js';
import {
  downloadFile,
  formatDateHeading,
  formatShortDate,
  getTodayISO,
} from '../utils/storage.js';
import {
  buildSampleMacroFactorXLSX,
  buildSampleWorkoutsXLSX,
  mergeImportedIntoLogs,
  parseSmartSpreadsheet,
  parseUploadedFile,
} from '../utils/macroFactorImporter.js';

const RPE_SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function getRpeBadgeClass(rpe) {
  if (!rpe) return 'border-[#24242A] bg-[#141418] text-zinc-400';
  if (rpe <= 4) return 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300';
  if (rpe <= 7) return 'border-sky-500/25 bg-sky-500/10 text-sky-300';
  if (rpe <= 8) return 'border-amber-500/25 bg-amber-500/10 text-amber-300';
  return 'border-rose-500/25 bg-rose-500/10 text-rose-300';
}

function WeightTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-xl border border-[#26262C] bg-[#0C0C0E]/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-md">
      <p className="text-xs text-zinc-400 mb-1.5">{formatShortDate(row.date)}</p>
      <div className="space-y-1 text-xs">
        <div className="flex items-center justify-between gap-4">
          <span className="text-zinc-300">Peso</span>
          <span className="mono-num font-medium text-white">
            {String(row.weight).replace('.', ',')} kg
          </span>
        </div>
        {row.trend !== null && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-zinc-500">Tendencia 7d</span>
            <span className="mono-num text-zinc-300">
              {String(row.trend).replace('.', ',')} kg
            </span>
          </div>
        )}
        {row.activitiesLabel && (
          <p className="pt-1 mt-1 border-t border-[#1C1C20] text-[11px] text-zinc-400">
            {row.activitiesLabel}
          </p>
        )}
      </div>
    </div>
  );
}

export default function TrainingModule({
  trainingLogs,
  setTrainingLogs,
  activityOptions = ACTIVITY_OPTIONS,
  incomingSharedFile = null,
  onConsumeSharedFile,
}) {
  const todayISO = getTodayISO();
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const currentLog = trainingLogs[selectedDate] || {
    date: selectedDate,
    weight: '',
    activities: [],
    macrosHit: false,
    durationMin: '',
    rpe: null,
    notes: '',
  };

  const [weightInput, setWeightInput] = useState(
    typeof currentLog.weight === 'number' ? String(currentLog.weight) : ''
  );
  const [expandedDate, setExpandedDate] = useState(null);

  // Unified importer state
  const [isDragging, setIsDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [syncResult, setSyncResult] = useState(null);
  const fileInputRef = useRef(null);

  const handleDateChange = (nextDate) => {
    setSelectedDate(nextDate);
    const existing = trainingLogs[nextDate];
    setWeightInput(
      existing && typeof existing.weight === 'number' ? String(existing.weight) : ''
    );
  };

  const updateLogForDate = (dateISO, updater) => {
    setTrainingLogs((prev) => {
      const existing = prev[dateISO] || {
        date: dateISO,
        weight: null,
        activities: [],
        macrosHit: false,
        durationMin: null,
        rpe: null,
        notes: '',
      };
      return {
        ...prev,
        [dateISO]: updater(existing),
      };
    });
  };

  const handleSaveWeight = (e) => {
    e.preventDefault();
    const parsed = Number.parseFloat(weightInput.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 25 || parsed > 300) return;
    const rounded = Number(parsed.toFixed(1));
    updateLogForDate(selectedDate, (cur) => ({ ...cur, weight: rounded }));
    setWeightInput(String(rounded));
  };

  const handleToggleActivity = (activityId) => {
    updateLogForDate(selectedDate, (cur) => {
      const list = cur.activities || [];
      const exists = list.includes(activityId);
      return {
        ...cur,
        activities: exists
          ? list.filter((id) => id !== activityId)
          : [...list, activityId],
      };
    });
  };

  const handleToggleMacros = () => {
    updateLogForDate(selectedDate, (cur) => ({
      ...cur,
      macrosHit: !cur.macrosHit,
    }));
  };

  const handleNotesChange = (notes) => {
    updateLogForDate(selectedDate, (cur) => ({ ...cur, notes }));
  };

  const handleDurationChange = (raw) => {
    const parsed = raw === '' ? null : Math.max(0, Number.parseInt(raw, 10) || 0);
    updateLogForDate(selectedDate, (cur) => ({ ...cur, durationMin: parsed }));
  };

  const handleSelectRpe = (value) => {
    updateLogForDate(selectedDate, (cur) => ({
      ...cur,
      rpe: cur.rpe === value ? null : value,
    }));
  };

  // --- Unified Smart Importer (XLSX + CSV, MacroFactor + MF Workouts) ---
  const commitParsedResult = (parsed, filename, fromShare = false) => {
    if (parsed.error) {
      setSyncResult({
        type: 'error',
        filename,
        message: parsed.error,
      });
      return;
    }

    let computedSummary = '';
    setTrainingLogs((prev) => {
      const merged = mergeImportedIntoLogs(prev, parsed);
      computedSummary = merged.summary;
      return merged.nextLogs;
    });

    // Update visible weight input if selectedDate received a new weight
    const updatedSelected = parsed.nutritionEntries?.find(
      (e) => e.date === selectedDate && typeof e.weight === 'number'
    );
    if (updatedSelected) {
      setWeightInput(String(updatedSelected.weight));
    }

    // Fallback summary computation in case React batches updater asynchronously
    const fallbackMerge = mergeImportedIntoLogs(trainingLogs, parsed);
    setSyncResult({
      type: 'success',
      filename,
      fromShare,
      detectedSources: parsed.detectedSources,
      sheetsUsed: parsed.sheetsUsed,
      summary: computedSummary || fallbackMerge.summary,
    });
  };

  const processFile = async (file, fromShare = false) => {
    if (!file) return;
    setIsImporting(true);
    try {
      const parsed = await parseUploadedFile(file);
      commitParsedResult(parsed, file.name || 'archivo-compartido.xlsx', fromShare);
    } finally {
      setIsImporting(false);
    }
  };

  // Handle files arriving from Android PWA Web Share Target
  useEffect(() => {
    if (!incomingSharedFile) return;
    processFile(incomingSharedFile, true);
    onConsumeSharedFile?.();
  }, [incomingSharedFile]);

  const handleFileInputChange = (e) => {
    const file = e.target.files?.[0];
    if (file) processFile(file, false);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file, false);
  };

  const handleTestSampleNutrition = () => {
    const buffer = buildSampleMacroFactorXLSX();
    const parsed = parseSmartSpreadsheet(
      new Uint8Array(buffer),
      'MacroFactor-Ejemplo-30d.xlsx'
    );
    commitParsedResult(parsed, 'MacroFactor-Ejemplo-30d.xlsx', false);
  };

  const handleTestSampleWorkouts = () => {
    const buffer = buildSampleWorkoutsXLSX();
    const parsed = parseSmartSpreadsheet(
      new Uint8Array(buffer),
      'MF-Workouts-Ejemplo.xlsx'
    );
    commitParsedResult(parsed, 'MF-Workouts-Ejemplo.xlsx', false);
  };

  // --- Export Helpers (Nutrition & Workouts) ---
  const handleExportNutritionCSV = () => {
    const rows = Object.values(trainingLogs)
      .filter(
        (r) =>
          typeof r.weight === 'number' ||
          r.calories !== undefined ||
          r.protein !== undefined ||
          r.macrosHit
      )
      .sort((a, b) => a.date.localeCompare(b.date));

    const header =
      'Fecha,Peso (kg),Calorías (kcal),Proteína (g),Carbohidratos (g),Grasas (g),Macros cumplidos';
    const lines = rows.map((r) =>
      [
        r.date,
        r.weight ?? '',
        r.calories ?? '',
        r.protein ?? '',
        r.carbs ?? '',
        r.fat ?? '',
        r.macrosHit ? 'Si' : 'No',
      ].join(',')
    );
    downloadFile(
      `personal-os-nutricion-${todayISO}.csv`,
      [header, ...lines].join('\n'),
      'text/csv;charset=utf-8'
    );
  };

  const handleExportNutritionJSON = () => {
    const rows = Object.values(trainingLogs)
      .filter(
        (r) =>
          typeof r.weight === 'number' ||
          r.calories !== undefined ||
          r.protein !== undefined ||
          r.macrosHit
      )
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((r) => ({
        date: r.date,
        weightKg: r.weight ?? null,
        calories: r.calories ?? null,
        proteinG: r.protein ?? null,
        carbsG: r.carbs ?? null,
        fatG: r.fat ?? null,
        macrosHit: Boolean(r.macrosHit),
      }));
    downloadFile(
      `personal-os-nutricion-${todayISO}.json`,
      JSON.stringify(rows, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const handleExportWorkoutsCSV = () => {
    const rows = Object.values(trainingLogs)
      .filter(
        (r) =>
          (r.activities && r.activities.length > 0) ||
          r.durationMin ||
          r.rpe ||
          (r.notes && r.notes.trim())
      )
      .sort((a, b) => a.date.localeCompare(b.date));

    const header = 'Fecha,Actividades,Duración (min),RPE,Detalle técnico';
    const lines = rows.map((r) => {
      const acts = (r.activities || []).join('|');
      const safeNotes = (r.notes || '').replace(/"/g, '""');
      return [
        r.date,
        `"${acts}"`,
        r.durationMin ?? '',
        r.rpe ?? '',
        `"${safeNotes}"`,
      ].join(',');
    });
    downloadFile(
      `personal-os-entrenos-${todayISO}.csv`,
      [header, ...lines].join('\n'),
      'text/csv;charset=utf-8'
    );
  };

  const handleExportWorkoutsJSON = () => {
    const rows = Object.values(trainingLogs)
      .filter(
        (r) =>
          (r.activities && r.activities.length > 0) ||
          r.durationMin ||
          r.rpe ||
          (r.notes && r.notes.trim())
      )
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((r) => ({
        date: r.date,
        activities: r.activities || [],
        durationMin: r.durationMin ?? null,
        rpe: r.rpe ?? null,
        notes: r.notes || '',
      }));
    downloadFile(
      `personal-os-entrenos-${todayISO}.json`,
      JSON.stringify(rows, null, 2),
      'application/json;charset=utf-8'
    );
  };

  // Derived metrics, chart & session history
  const {
    chartData,
    yDomain,
    latestWeight,
    weightDelta,
    macrosRate7d,
    recentSessions,
    avgMacros7d,
  } = useMemo(() => {
    const allLogs = Object.values(trainingLogs);
    const sortedByWeight = allLogs
      .filter((l) => typeof l.weight === 'number')
      .sort((a, b) => a.date.localeCompare(b.date));

    const recent = sortedByWeight.slice(-45);
    const data = recent.map((item, idx) => {
      const windowSlice = recent.slice(Math.max(0, idx - 6), idx + 1);
      const avg =
        windowSlice.reduce((s, r) => s + r.weight, 0) / windowSlice.length;
      const activitiesLabel = (item.activities || [])
        .map((id) => activityOptions.find((o) => o.id === id)?.label)
        .filter(Boolean)
        .join(' · ');

      return {
        date: item.date,
        label: formatShortDate(item.date),
        weight: item.weight,
        trend: Number(avg.toFixed(1)),
        activitiesLabel,
      };
    });

    const weights = data.map((d) => d.weight);
    const minW = weights.length
      ? Math.floor((Math.min(...weights) - 0.6) * 2) / 2
      : 70;
    const maxW = weights.length
      ? Math.ceil((Math.max(...weights) + 0.6) * 2) / 2
      : 85;

    const latest = sortedByWeight[sortedByWeight.length - 1] || null;
    const prev = sortedByWeight[sortedByWeight.length - 2] || null;
    const delta =
      latest && prev ? Number((latest.weight - prev.weight).toFixed(1)) : null;

    const last7 = [...allLogs]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 7);
    const mRate = last7.length
      ? Math.round((last7.filter((d) => d.macrosHit).length / last7.length) * 100)
      : 0;

    const macroDays = last7.filter((d) => Number.isFinite(d.calories));
    const avgMacros =
      macroDays.length > 0
        ? {
            calories: Math.round(
              macroDays.reduce((s, d) => s + (d.calories || 0), 0) /
                macroDays.length
            ),
            protein: Math.round(
              macroDays.reduce((s, d) => s + (d.protein || 0), 0) /
                macroDays.length
            ),
            carbs: Math.round(
              macroDays.reduce((s, d) => s + (d.carbs || 0), 0) / macroDays.length
            ),
            fat: Math.round(
              macroDays.reduce((s, d) => s + (d.fat || 0), 0) / macroDays.length
            ),
          }
        : null;

    const sessions = [...allLogs]
      .filter(
        (l) =>
          (l.activities && l.activities.length > 0) ||
          l.durationMin ||
          l.rpe ||
          (l.notes && l.notes.trim())
      )
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 12);

    return {
      chartData: data,
      yDomain: [minW, maxW],
      latestWeight: latest,
      weightDelta: delta,
      macrosRate7d: mRate,
      recentSessions: sessions,
      avgMacros7d: avgMacros,
    };
  }, [trainingLogs, activityOptions]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Entreno y nutrición
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Peso corporal, detalle de sesiones y sincronización con MacroFactor
          </p>
        </div>

        <input
          type="date"
          value={selectedDate}
          onChange={(e) => handleDateChange(e.target.value)}
          className="mono-num self-start sm:self-auto rounded-xl border border-[#1C1C20] bg-[#0C0C0E] px-3 py-2 text-xs text-zinc-200 outline-none focus:border-zinc-500"
        />
      </header>

      {/* Top Grid: Weight + Session Controls */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Weight + Macros */}
        <div className="lg:col-span-5 space-y-4">
          <div className="surface-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-zinc-400" />
                <span className="text-sm font-medium text-zinc-100">
                  Peso corporal
                </span>
              </div>
              {weightDelta !== null && (
                <span
                  className={`mono-num rounded-full border px-2 py-0.5 text-[11px] ${
                    weightDelta <= 0
                      ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                      : 'border-amber-500/25 bg-amber-500/10 text-amber-300'
                  }`}
                >
                  {weightDelta > 0 ? '+' : ''}
                  {String(weightDelta).replace('.', ',')} kg
                </span>
              )}
            </div>

            <form onSubmit={handleSaveWeight} className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type="number"
                  step="0.1"
                  inputMode="decimal"
                  placeholder={latestWeight ? String(latestWeight.weight) : '77.5'}
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] pl-3.5 pr-11 py-2.5 text-lg font-medium text-white placeholder:text-zinc-600 outline-none focus:border-zinc-400"
                />
                <span className="mono-num pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-zinc-500">
                  kg
                </span>
              </div>
              <button
                type="submit"
                className="rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-black hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
              >
                Guardar
              </button>
            </form>

            <p className="text-xs text-zinc-500">
              Último registro:{' '}
              <span className="mono-num text-zinc-300">
                {latestWeight
                  ? `${String(latestWeight.weight).replace('.', ',')} kg (${formatShortDate(
                      latestWeight.date
                    )})`
                  : 'Sin datos'}
              </span>
            </p>
          </div>

          <div className="surface-card p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-zinc-100">
                  Macros cumplidos
                </p>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Últimos 7 días:{' '}
                  <span className="mono-num text-zinc-300">{macrosRate7d}%</span>
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(currentLog.macrosHit)}
                onClick={handleToggleMacros}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                  currentLog.macrosHit
                    ? 'border-emerald-400/50 bg-emerald-500/25'
                    : 'border-[#282830] bg-[#141418]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full transition-transform ${
                    currentLog.macrosHit
                      ? 'translate-x-6 bg-emerald-400'
                      : 'translate-x-1 bg-zinc-500'
                  }`}
                />
              </button>
            </div>

            {avgMacros7d && (
              <div className="grid grid-cols-4 gap-2 rounded-xl border border-[#19191E] bg-[#08080A] px-3 py-2.5 text-center">
                <div>
                  <p className="text-[10px] text-zinc-500">Kcal 7d</p>
                  <p className="mono-num text-xs font-medium text-zinc-100 mt-0.5">
                    {avgMacros7d.calories}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-zinc-500">Prot</p>
                  <p className="mono-num text-xs font-medium text-emerald-300 mt-0.5">
                    {avgMacros7d.protein}g
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-zinc-500">Carbs</p>
                  <p className="mono-num text-xs font-medium text-sky-300 mt-0.5">
                    {avgMacros7d.carbs}g
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-zinc-500">Grasas</p>
                  <p className="mono-num text-xs font-medium text-amber-300 mt-0.5">
                    {avgMacros7d.fat}g
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Session Selector + Specific Detail + Duration + RPE */}
        <div className="surface-card p-5 lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-sm font-medium text-zinc-100">
                Sesión de {formatDateHeading(selectedDate).toLowerCase()}
              </span>
              <p className="text-xs text-zinc-500 mt-0.5">
                Tocá las disciplinas y anotá el foco técnico o ejercicios clave
              </p>
            </div>
            {currentLog.rpe && (
              <span
                className={`mono-num rounded-full border px-2.5 py-0.5 text-xs ${getRpeBadgeClass(
                  currentLog.rpe
                )}`}
              >
                RPE {currentLog.rpe}/10
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {activityOptions.map((opt) => {
              const selected = (currentLog.activities || []).includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleToggleActivity(opt.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 px-3 text-xs font-medium transition-all active:scale-[0.98] cursor-pointer ${
                    selected
                      ? opt.accent
                      : 'border-[#1E1E24] bg-[#08080A] text-zinc-400 hover:border-[#2C2C36] hover:text-zinc-200'
                  }`}
                >
                  {selected && <Check className="h-3.5 w-3.5" strokeWidth={2.4} />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            <label htmlFor="session-notes" className="block text-xs text-zinc-400">
              ¿Qué hiciste específicamente?
            </label>
            <textarea
              id="session-notes"
              rows={3}
              value={currentLog.notes || ''}
              onChange={(e) => handleNotesChange(e.target.value)}
              placeholder="Ej. Sentadilla 4x5 @ 110 kg, 4 rounds posicionales de media guardia buscando underhook, foco en defensa de derribo..."
              className="w-full resize-none rounded-xl border border-[#222228] bg-[#060608] px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500 leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 items-end">
            <div className="sm:col-span-4 space-y-1.5">
              <label
                htmlFor="session-duration"
                className="flex items-center gap-1.5 text-xs text-zinc-400"
              >
                <Clock className="h-3.5 w-3.5 text-zinc-500" />
                <span>Duración</span>
              </label>
              <div className="relative">
                <input
                  id="session-duration"
                  type="number"
                  min="0"
                  max="480"
                  inputMode="numeric"
                  placeholder="60"
                  value={currentLog.durationMin ?? ''}
                  onChange={(e) => handleDurationChange(e.target.value)}
                  className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] pl-3.5 pr-11 py-2 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                />
                <span className="mono-num pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-500">
                  min
                </span>
              </div>
            </div>

            <div className="sm:col-span-8 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span className="flex items-center gap-1.5">
                  <Flame className="h-3.5 w-3.5 text-zinc-500" />
                  Esfuerzo / RPE (1 a 10)
                </span>
                <span className="text-[11px] text-zinc-500">
                  Guardado automático
                </span>
              </div>
              <div className="grid grid-cols-10 gap-1">
                {RPE_SCALE.map((val) => {
                  const selected = currentLog.rpe === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => handleSelectRpe(val)}
                      className={`mono-num h-9 rounded-lg border text-xs transition-all cursor-pointer ${
                        selected
                          ? `${getRpeBadgeClass(val)} font-semibold`
                          : 'border-[#1E1E24] bg-[#08080A] text-zinc-500 hover:border-[#2E2E38] hover:text-zinc-200'
                      }`}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Unified Smart Sync Card: MacroFactor / MF Workouts (.xlsx & .csv) */}
      <section className="surface-card p-5 space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-medium text-zinc-100">
              Sincronizar MacroFactor / MF Workouts
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Importación inteligente de archivos .xlsx multi-hoja o .csv con
              auto-detección y deduplicación por fecha
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-full border border-[#24242C] bg-[#121216] px-2.5 py-1 text-[11px] text-zinc-400">
            <Share2 className="h-3 w-3 text-emerald-400" />
            <span>Listo para compartir desde Android</span>
          </span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
          onChange={handleFileInputChange}
          className="hidden"
        />

        {/* Drag & Drop / 1-Tap Dropzone */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed px-5 py-7 text-center transition-all cursor-pointer ${
            isDragging
              ? 'border-white bg-white/5 scale-[0.995]'
              : 'border-[#282832] bg-[#070709] hover:border-zinc-500 hover:bg-[#0B0B0F]'
          }`}
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#262630] bg-[#121216] text-zinc-200">
            <Upload className="h-4.5 w-4.5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-zinc-100">
              {isImporting
                ? 'Analizando hojas y columnas...'
                : 'Arrastrá o tocá para elegir un archivo .xlsx o .csv'}
            </p>
            <p className="text-xs text-zinc-500">
              Detecta automáticamente Nutrición y Peso (MacroFactor), Sesiones
              (MF Workouts) o ambos en el mismo archivo
            </p>
          </div>
        </div>

        {/* Sync Feedback Banner */}
        {syncResult && (
          <div
            className={`rounded-xl border px-4 py-3 space-y-1.5 ${
              syncResult.type === 'success'
                ? 'border-emerald-500/25 bg-emerald-500/10'
                : 'border-rose-500/25 bg-rose-500/10'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium">
                {syncResult.type === 'success' && (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                )}
                <span
                  className={
                    syncResult.type === 'success'
                      ? 'text-emerald-200'
                      : 'text-rose-200'
                  }
                >
                  {syncResult.type === 'success'
                    ? syncResult.summary
                    : syncResult.message}
                </span>
              </div>
              {syncResult.detectedSources?.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {syncResult.detectedSources.map((src) => (
                    <span
                      key={src}
                      className="rounded-full border border-emerald-400/25 bg-black/30 px-2 py-0.5 text-[10px] text-emerald-300"
                    >
                      {src}
                    </span>
                  ))}
                </div>
              )}
            </div>
            {syncResult.type === 'success' && (
              <p className="text-[11px] text-emerald-300/75">
                {syncResult.fromShare ? 'Recibido al compartir · ' : ''}
                Archivo: <span className="mono-num">{syncResult.filename}</span>
                {syncResult.sheetsUsed?.length > 0
                  ? ` · Hojas: ${syncResult.sheetsUsed.join(', ')}`
                  : ''}
              </p>
            )}
          </div>
        )}

        {/* Discreet Sample Test Buttons + Export Controls */}
        <div className="flex flex-col gap-3 pt-2 border-t border-[#17171C] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-zinc-500">
              Probar con datos de ejemplo:
            </span>
            <button
              type="button"
              onClick={handleTestSampleNutrition}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#22222A] bg-[#101014] px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white transition-colors cursor-pointer"
            >
              <Sparkles className="h-3 w-3 text-emerald-400" />
              <span>Nutrición (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handleTestSampleWorkouts}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#22222A] bg-[#101014] px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white transition-colors cursor-pointer"
            >
              <Sparkles className="h-3 w-3 text-sky-400" />
              <span>Workouts (.xlsx)</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-zinc-500 mr-0.5">Exportar:</span>
            <button
              type="button"
              onClick={handleExportNutritionCSV}
              className="inline-flex items-center gap-1 rounded-lg border border-[#1E1E24] bg-[#08080A] px-2 py-1 text-zinc-400 hover:border-[#2C2C34] hover:text-white cursor-pointer"
              title="Exportar historial nutricional en CSV"
            >
              <FileSpreadsheet className="h-3 w-3" />
              <span>Nutrición CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportNutritionJSON}
              className="inline-flex items-center gap-1 rounded-lg border border-[#1E1E24] bg-[#08080A] px-2 py-1 text-zinc-400 hover:border-[#2C2C34] hover:text-white cursor-pointer"
              title="Exportar historial nutricional en JSON"
            >
              <Download className="h-3 w-3" />
              <span>JSON</span>
            </button>
            <span className="text-zinc-700 mx-0.5">·</span>
            <button
              type="button"
              onClick={handleExportWorkoutsCSV}
              className="inline-flex items-center gap-1 rounded-lg border border-[#1E1E24] bg-[#08080A] px-2 py-1 text-zinc-400 hover:border-[#2C2C34] hover:text-white cursor-pointer"
              title="Exportar sesiones físicas y notas en CSV"
            >
              <FileSpreadsheet className="h-3 w-3" />
              <span>Entreno CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportWorkoutsJSON}
              className="inline-flex items-center gap-1 rounded-lg border border-[#1E1E24] bg-[#08080A] px-2 py-1 text-zinc-400 hover:border-[#2C2C34] hover:text-white cursor-pointer"
              title="Exportar sesiones físicas y notas en JSON"
            >
              <Download className="h-3 w-3" />
              <span>JSON</span>
            </button>
          </div>
        </div>
      </section>

      {/* Weight Trend Chart (Recharts) */}
      <section className="surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-medium text-zinc-100">
              Tendencia de peso
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Peso diario vs. media móvil de 7 días
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-zinc-400">
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-3.5 rounded-full bg-white" />
              Peso
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-3.5 border-t border-dashed border-zinc-500" />
              Tendencia 7d
            </span>
          </div>
        </div>

        <div className="h-[210px] w-full">
          {chartData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-zinc-500">
              Registrá tu peso o sincronizá un export de MacroFactor para ver la
              curva.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={chartData}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="weightFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity={0.12} />
                    <stop offset="100%" stopColor="#ffffff" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fill: '#52525b',
                    fontSize: 11,
                    fontFamily: 'var(--font-mono)',
                  }}
                  minTickGap={26}
                />
                <YAxis
                  domain={yDomain}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}`}
                  tick={{
                    fill: '#52525b',
                    fontSize: 11,
                    fontFamily: 'var(--font-mono)',
                  }}
                  width={46}
                />
                <Tooltip
                  content={<WeightTooltip />}
                  cursor={{ stroke: '#27272a', strokeWidth: 1 }}
                />
                <Line
                  type="monotone"
                  dataKey="trend"
                  stroke="#71717a"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                  activeDot={false}
                />
                <Area
                  type="monotone"
                  dataKey="weight"
                  stroke="#ffffff"
                  strokeWidth={2}
                  fill="url(#weightFill)"
                  dot={{ r: 2.5, fill: '#ffffff', strokeWidth: 0 }}
                  activeDot={{
                    r: 4.5,
                    fill: '#ffffff',
                    stroke: '#000000',
                    strokeWidth: 2,
                  }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Compact Expandable Recent Sessions History */}
      <section className="surface-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#16161A]">
          <div>
            <h2 className="text-sm font-medium text-zinc-100">
              Historial de sesiones
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Tocá cualquier sesión para desplegar el detalle técnico
            </p>
          </div>
          <span className="mono-num text-xs text-zinc-500">
            Últimas {recentSessions.length}
          </span>
        </div>

        {recentSessions.length === 0 ? (
          <div className="p-6 text-center text-xs text-zinc-500">
            Todavía no hay sesiones registradas.
          </div>
        ) : (
          <div className="divide-y divide-[#16161A]">
            {recentSessions.map((session) => {
              const isExpanded = expandedDate === session.date;
              const actObjects = (session.activities || [])
                .map((id) => activityOptions.find((o) => o.id === id))
                .filter(Boolean);

              return (
                <div
                  key={session.date}
                  className="transition-colors hover:bg-[#101014]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedDate(isExpanded ? null : session.date)
                    }
                    className="w-full flex items-center justify-between gap-3 px-5 py-3.5 text-left cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="text-xs font-medium text-zinc-200 w-20 shrink-0">
                        {formatDateHeading(session.date)}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {actObjects.length > 0 ? (
                          actObjects.map((opt) => (
                            <span
                              key={opt.id}
                              className={`rounded-md border px-2 py-0.5 text-[11px] ${opt.accent}`}
                            >
                              {opt.label}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-zinc-500">Sesión</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {session.durationMin ? (
                        <span className="mono-num text-xs text-zinc-400">
                          {session.durationMin}m
                        </span>
                      ) : null}
                      {session.rpe ? (
                        <span
                          className={`mono-num rounded-md border px-1.5 py-0.5 text-[11px] ${getRpeBadgeClass(
                            session.rpe
                          )}`}
                        >
                          RPE {session.rpe}
                        </span>
                      ) : null}
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 text-zinc-500" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-zinc-500" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-5 pb-4 pt-0.5 space-y-2.5">
                      <div className="rounded-xl border border-[#1C1C22] bg-[#070709] p-3.5 space-y-2">
                        <p className="text-xs text-zinc-200 leading-relaxed whitespace-pre-wrap">
                          {session.notes?.trim()
                            ? session.notes
                            : 'Sin notas específicas registradas para este día.'}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#16161B] text-[11px] text-zinc-500">
                          <div className="flex flex-wrap items-center gap-3 mono-num">
                            {typeof session.weight === 'number' && (
                              <span>
                                Peso: {String(session.weight).replace('.', ',')} kg
                              </span>
                            )}
                            {session.calories && (
                              <span>{session.calories} kcal</span>
                            )}
                            {session.protein && (
                              <span>
                                P {session.protein}g · C {session.carbs ?? '—'}g · G{' '}
                                {session.fat ?? '—'}g
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDateChange(session.date)}
                            className="text-zinc-300 hover:text-white underline underline-offset-2 cursor-pointer"
                          >
                            Editar este día
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
