import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileSpreadsheet,
  Flame,
  Pencil,
  Plus,
  Scale,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  Area,
  Bar,
  BarChart,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CARDIO_MODALITIES,
  CARDIO_ZONES,
  DEFAULT_TRAINING_TAXONOMY,
  ENDURANCE_TYPES,
  POWER_FOCUS_OPTIONS,
  STRENGTH_FOCUS_OPTIONS,
  findTaxonomyCategory,
  findTaxonomySubcategory,
  formatSessionTag,
  getDaySessions,
  getSessionItems,
} from '../data/trainingTaxonomy.js';
import {
  createId,
  downloadFile,
  formatDateHeading,
  formatShortDate,
  getTodayISO,
  offsetDaysISO,
} from '../utils/storage.js';
import {
  buildSampleMacroFactorXLSX,
  buildSampleWorkoutsXLSX,
  mergeImportedIntoLogs,
  parseSmartSpreadsheet,
  parseUploadedFile,
} from '../utils/macroFactorImporter.js';
import {
  computeSessionLoad,
  computeWeeklyLoadMetrics,
} from '../utils/trainingLoad.js';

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
        {row.sessionsLabel && (
          <p className="pt-1 mt-1 border-t border-[#1C1C20] text-[11px] text-zinc-400">
            {row.sessionsLabel}
          </p>
        )}
      </div>
    </div>
  );
}

function LoadTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-xl border border-[#26262C] bg-[#0C0C0E]/95 px-3 py-2 shadow-2xl backdrop-blur-md text-xs">
      <p className="text-zinc-400 mb-1">{formatShortDate(row.date)}</p>
      <div className="space-y-0.5">
        <p className="mono-num font-medium text-white">
          {row.load.toLocaleString('es-AR')} sRPE
        </p>
        <p className="mono-num text-[11px] text-zinc-400">
          {row.sessionsCount} {row.sessionsCount === 1 ? 'turno' : 'turnos'} ·{' '}
          {row.minutes}m
        </p>
      </div>
    </div>
  );
}

function createEmptyDraft(taxonomy) {
  const firstCat = taxonomy[0] || DEFAULT_TRAINING_TAXONOMY[0];
  return {
    activeCategoryId: firstCat?.id || 'artes_marciales',
    selectedItems: [],
    details: {},
    durationMin: '60',
    rpe: 7,
    notes: '',
  };
}

export default function TrainingModule({
  trainingLogs,
  setTrainingLogs,
  trainingTaxonomy = DEFAULT_TRAINING_TAXONOMY,
  incomingSharedFile = null,
  onConsumeSharedFile,
}) {
  const todayISO = getTodayISO();
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const currentLog = trainingLogs[selectedDate] || {
    date: selectedDate,
    weight: null,
    macrosHit: false,
    sessions: [],
  };
  const currentDaySessions = useMemo(
    () => getDaySessions(currentLog),
    [currentLog]
  );

  const [weightInput, setWeightInput] = useState(
    typeof currentLog.weight === 'number' ? String(currentLog.weight) : ''
  );
  const [expandedDate, setExpandedDate] = useState(null);

  // 2-level session composer state (supports adding multiple sessions/day & editing existing ones)
  const [editingSessionId, setEditingSessionId] = useState(null);
  const [draft, setDraft] = useState(() => createEmptyDraft(trainingTaxonomy));

  // Unified importer state
  const [isDragging, setIsDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [syncResult, setSyncResult] = useState(null);
  const [highlightLogger, setHighlightLogger] = useState(false);
  const fileInputRef = useRef(null);
  const sessionLoggerRef = useRef(null);

  const activeCategory = findTaxonomyCategory(
    trainingTaxonomy,
    draft.activeCategoryId
  );
  const selectedItems = draft.selectedItems || [];

  const activeContextTypes = useMemo(() => {
    const types = new Set();
    for (const item of selectedItems) {
      const sub = findTaxonomySubcategory(
        trainingTaxonomy,
        item.categoryId,
        item.subcategoryId
      );
      if (sub?.contextType && sub.contextType !== 'none') {
        types.add(sub.contextType);
      }
    }
    return types;
  }, [selectedItems, trainingTaxonomy]);

  const hasNonMmaMartialArt = useMemo(
    () =>
      selectedItems.some(
        (item) =>
          item.categoryId === 'artes_marciales' && item.subcategoryId !== 'mma'
      ) && !selectedItems.some((item) => item.subcategoryId === 'mma'),
    [selectedItems]
  );

  const handleDateChange = (nextDate) => {
    setSelectedDate(nextDate);
    setEditingSessionId(null);
    const existing = trainingLogs[nextDate];
    setWeightInput(
      existing && typeof existing.weight === 'number' ? String(existing.weight) : ''
    );
  };

  const handleJumpToEditDay = (dayLog, sessionToEdit = null) => {
    if (!dayLog?.date) return;
    setSelectedDate(dayLog.date);
    setWeightInput(
      typeof dayLog.weight === 'number' ? String(dayLog.weight) : ''
    );

    const daySessions = getDaySessions(dayLog);
    const targetSession =
      sessionToEdit || (daySessions.length === 1 ? daySessions[0] : null);

    if (targetSession) {
      handleEditSession(targetSession);
    } else {
      setEditingSessionId(null);
      setDraft(createEmptyDraft(trainingTaxonomy));
    }

    setHighlightLogger(true);
    window.setTimeout(() => setHighlightLogger(false), 1800);

    window.requestAnimationFrame(() => {
      sessionLoggerRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  };

  const updateLogForDate = (dateISO, updater) => {
    setTrainingLogs((prev) => {
      const existing = prev[dateISO] || {
        date: dateISO,
        weight: null,
        macrosHit: false,
        sessions: [],
      };
      const normalized = {
        ...existing,
        sessions: getDaySessions(existing),
      };
      return {
        ...prev,
        [dateISO]: updater(normalized),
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

  const handleToggleMacros = () => {
    updateLogForDate(selectedDate, (cur) => ({
      ...cur,
      macrosHit: !cur.macrosHit,
    }));
  };

  // Multi-category / multi-discipline selection handlers
  const handleSelectMainCategory = (catId) => {
    setDraft((prev) => ({
      ...prev,
      activeCategoryId: catId,
    }));
  };

  const handleToggleSubcategory = (catId, subId) => {
    setDraft((prev) => {
      const current = prev.selectedItems || [];
      const exists = current.some(
        (item) => item.categoryId === catId && item.subcategoryId === subId
      );
      let nextItems;
      if (exists) {
        nextItems = current.filter(
          (item) => !(item.categoryId === catId && item.subcategoryId === subId)
        );
      } else {
        nextItems = [...current, { categoryId: catId, subcategoryId: subId }];
      }

      const nextDetails = { ...(prev.details || {}) };
      const stillHasNonMma =
        nextItems.some(
          (i) => i.categoryId === 'artes_marciales' && i.subcategoryId !== 'mma'
        ) && !nextItems.some((i) => i.subcategoryId === 'mma');
      if (!stillHasNonMma) {
        delete nextDetails.forMma;
      }

      return {
        ...prev,
        selectedItems: nextItems,
        details: nextDetails,
      };
    });
  };

  const handleSaveSession = (e) => {
    e.preventDefault();
    const items = draft.selectedItems || [];
    if (items.length === 0) return;

    const primary = items[0];
    const durNum = Number.parseInt(String(draft.durationMin || ''), 10);
    const sessionObj = {
      id: editingSessionId || createId('ses'),
      categoryId: primary.categoryId,
      subcategoryId: primary.subcategoryId,
      subcategories: items,
      details: { ...(draft.details || {}) },
      durationMin: Number.isFinite(durNum) && durNum > 0 ? durNum : null,
      rpe: draft.rpe || null,
      notes: (draft.notes || '').trim(),
    };

    updateLogForDate(selectedDate, (cur) => {
      const list = cur.sessions || [];
      if (editingSessionId) {
        return {
          ...cur,
          sessions: list.map((s) => (s.id === editingSessionId ? sessionObj : s)),
        };
      }
      return {
        ...cur,
        sessions: [...list, sessionObj],
      };
    });

    setEditingSessionId(null);
    setDraft((prev) => ({
      ...prev,
      selectedItems: [],
      details: {},
      notes: '',
    }));
  };

  const handleEditSession = (session) => {
    const items = getSessionItems(session);
    const primaryCat =
      items[0]?.categoryId ||
      session.categoryId ||
      trainingTaxonomy[0]?.id ||
      'artes_marciales';
    setEditingSessionId(session.id);
    setDraft({
      activeCategoryId: primaryCat,
      selectedItems:
        items.length > 0
          ? items
          : [
              {
                categoryId: primaryCat,
                subcategoryId:
                  session.subcategoryId ||
                  findTaxonomyCategory(trainingTaxonomy, primaryCat)
                    ?.subcategories?.[0]?.id ||
                  'bjj_nogi',
              },
            ],
      details: { ...(session.details || {}) },
      durationMin: session.durationMin ? String(session.durationMin) : '',
      rpe: session.rpe || null,
      notes: session.notes || '',
    });
  };

  const handleDeleteSession = (sessionId) => {
    updateLogForDate(selectedDate, (cur) => ({
      ...cur,
      sessions: (cur.sessions || []).filter((s) => s.id !== sessionId),
    }));
    if (editingSessionId === sessionId) {
      setEditingSessionId(null);
      setDraft(createEmptyDraft(trainingTaxonomy));
    }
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

    const previewMerge = mergeImportedIntoLogs(trainingLogs, parsed);
    setTrainingLogs((prev) => mergeImportedIntoLogs(prev, parsed).nextLogs);

    const updatedSelected = parsed.nutritionEntries?.find(
      (e) => e.date === selectedDate && typeof e.weight === 'number'
    );
    if (updatedSelected) {
      setWeightInput(String(updatedSelected.weight));
    }

    setSyncResult({
      type: 'success',
      filename,
      fromShare,
      detectedSources: parsed.detectedSources,
      sheetsUsed: parsed.sheetsUsed,
      summary: previewMerge.summary,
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

  // --- Export Helpers ---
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
      `opus-nutricion-${todayISO}.csv`,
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
      `opus-nutricion-${todayISO}.json`,
      JSON.stringify(rows, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const handleExportWorkoutsCSV = () => {
    const header = 'Fecha,Categoría,Subcategoría,Detalle contextual,Duración (min),RPE,Notas técnicas';
    const lines = [];
    const sorted = Object.values(trainingLogs).sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    for (const r of sorted) {
      for (const s of getDaySessions(r)) {
        const items = getSessionItems(s);
        const catLabels = Array.from(
          new Set(
            items.map(
              (item) =>
                findTaxonomyCategory(trainingTaxonomy, item.categoryId)?.label ||
                item.categoryId
            )
          )
        ).join(' + ');
        const subLabels = items
          .map(
            (item) =>
              findTaxonomySubcategory(
                trainingTaxonomy,
                item.categoryId,
                item.subcategoryId
              )?.label || item.subcategoryId
          )
          .join(' + ');
        const finalSub =
          s.details?.forMma && !items.some((i) => i.subcategoryId === 'mma')
            ? `${subLabels} para MMA`
            : subLabels;
        const ctx = Object.entries(s.details || {})
          .filter(([k, v]) => k !== 'forMma' && Boolean(v))
          .map(([, v]) => v)
          .join(' · ');
        const safeNotes = (s.notes || '').replace(/"/g, '""');
        lines.push(
          [
            r.date,
            `"${catLabels || s.categoryId}"`,
            `"${finalSub || s.subcategoryId}"`,
            `"${ctx}"`,
            s.durationMin ?? '',
            s.rpe ?? '',
            `"${safeNotes}"`,
          ].join(',')
        );
      }
    }
    downloadFile(
      `opus-entrenos-${todayISO}.csv`,
      [header, ...lines].join('\n'),
      'text/csv;charset=utf-8'
    );
  };

  const handleExportWorkoutsJSON = () => {
    const rows = Object.values(trainingLogs)
      .map((r) => ({ date: r.date, sessions: getDaySessions(r) }))
      .filter((r) => r.sessions.length > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    downloadFile(
      `opus-entrenos-${todayISO}.json`,
      JSON.stringify(rows, null, 2),
      'application/json;charset=utf-8'
    );
  };

  // Derived metrics, weekly summary, chart & session history
  const {
    chartData,
    yDomain,
    latestWeight,
    weightDelta,
    macrosRate7d,
    recentDayLogs,
    avgMacros7d,
    weeklySummary,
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
      const sessionsLabel = getDaySessions(item)
        .map((s) => formatSessionTag(s, trainingTaxonomy))
        .join(' + ');

      return {
        date: item.date,
        label: formatShortDate(item.date),
        weight: item.weight,
        trend: Number(avg.toFixed(1)),
        sessionsLabel,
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

    const weekCutoff = offsetDaysISO(-6);
    const weekLogs = allLogs.filter((l) => l.date >= weekCutoff);
    const weekSessions = weekLogs
      .sort((a, b) => b.date.localeCompare(a.date))
      .flatMap((l) =>
        getDaySessions(l).map((s) => ({
          ...s,
          date: l.date,
        }))
      );

    const totalWeekMin = weekSessions.reduce(
      (sum, s) => sum + (Number(s.durationMin) || 0),
      0
    );
    const rpeItems = weekSessions.filter((s) => Number(s.rpe) > 0);
    const avgWeekRpe =
      rpeItems.length > 0
        ? Number(
            (
              rpeItems.reduce((sum, s) => sum + Number(s.rpe), 0) /
              rpeItems.length
            ).toFixed(1)
          )
        : null;

    const byCategoryCount = {};
    for (const s of weekSessions) {
      const uniqueCats = new Set(
        getSessionItems(s).map((item) => item.categoryId)
      );
      if (uniqueCats.size === 0 && s.categoryId) uniqueCats.add(s.categoryId);
      for (const cid of uniqueCats) {
        byCategoryCount[cid] = (byCategoryCount[cid] || 0) + 1;
      }
    }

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

    const daysWithSessions = [...allLogs]
      .map((l) => ({ ...l, sessions: getDaySessions(l) }))
      .filter((l) => l.sessions.length > 0)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 12);

    return {
      chartData: data,
      yDomain: [minW, maxW],
      latestWeight: latest,
      weightDelta: delta,
      macrosRate7d: mRate,
      recentDayLogs: daysWithSessions,
      avgMacros7d: avgMacros,
      weeklySummary: {
        totalSessions: weekSessions.length,
        totalMinutes: totalWeekMin,
        avgRpe: avgWeekRpe,
        byCategoryCount,
        recentTags: weekSessions.slice(0, 8),
      },
    };
  }, [trainingLogs, trainingTaxonomy]);

  const loadMetrics = useMemo(
    () => computeWeeklyLoadMetrics(trainingLogs),
    [trainingLogs]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Entreno y nutrición
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Sesiones jerárquicas, múltiples turnos por día y sincronización MacroFactor
          </p>
        </div>

        <input
          type="date"
          value={selectedDate}
          onChange={(e) => handleDateChange(e.target.value)}
          className="mono-num self-start sm:self-auto rounded-xl border border-[#1C1C20] bg-[#0C0C0E] px-3 py-2 text-xs text-zinc-200 outline-none focus:border-zinc-500"
        />
      </header>

      {/* Top Grid: Weight/Macros + 2-Level Multi-Session Logger */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left column: Weight + Macros */}
        <div className="lg:col-span-4 space-y-4">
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
              Último:{' '}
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
                  <p className="text-[10px] text-zinc-500">Kcal</p>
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
                  <p className="text-[10px] text-zinc-500">Gras</p>
                  <p className="mono-num text-xs font-medium text-amber-300 mt-0.5">
                    {avgMacros7d.fat}g
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right column: 2-Level Hierarchical Session Logger + Multiple Sessions List */}
        <div
          ref={sessionLoggerRef}
          className={`surface-card scroll-mt-6 p-5 lg:col-span-8 space-y-4 transition-all ${
            highlightLogger
              ? 'border-white/50 ring-1 ring-white/25'
              : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-zinc-100">
                Sesiones de {formatDateHeading(selectedDate).toLowerCase()}
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Podés registrar múltiples turnos (ej. Gym mañana + BJJ No-Gi noche)
              </p>
            </div>
            <span className="mono-num rounded-full border border-[#24242C] bg-[#141418] px-2.5 py-0.5 text-xs text-zinc-300">
              {currentDaySessions.length}{' '}
              {currentDaySessions.length === 1 ? 'sesión' : 'sesiones'}
            </span>
          </div>

          {/* Existing sessions logged for selected date */}
          {currentDaySessions.length > 0 && (
            <div className="space-y-2">
              {currentDaySessions.map((ses) => {
                const cat = findTaxonomyCategory(trainingTaxonomy, ses.categoryId);
                const isEditing = editingSessionId === ses.id;
                return (
                  <div
                    key={ses.id}
                    className={`rounded-xl border px-3.5 py-2.5 transition-colors ${
                      isEditing
                        ? 'border-white/40 bg-[#14141A]'
                        : 'border-[#1C1C22] bg-[#08080A]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                              cat?.badgeClass || 'border-zinc-700 bg-zinc-800 text-zinc-300'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                cat?.dotClass || 'bg-zinc-400'
                              }`}
                            />
                            {formatSessionTag(ses, trainingTaxonomy)}
                          </span>
                          {ses.rpe && (
                            <span
                              className={`mono-num rounded-md border px-1.5 py-0.5 text-[10px] ${getRpeBadgeClass(
                                ses.rpe
                              )}`}
                            >
                              RPE {ses.rpe}
                            </span>
                          )}
                        </div>
                        {ses.notes && (
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            {ses.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditSession(ses)}
                          aria-label="Editar sesión"
                          className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSession(ses.id)}
                          aria-label="Eliminar sesión"
                          className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 2-Level Session Composer */}
          <form
            onSubmit={handleSaveSession}
            className="rounded-2xl border border-[#1E1E26] bg-[#070709] p-4 space-y-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-300">
                {editingSessionId ? 'Editando sesión' : 'Registrar nueva sesión'}
              </span>
              {editingSessionId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingSessionId(null);
                    setDraft(createEmptyDraft(trainingTaxonomy));
                  }}
                  className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  Cancelar edición
                </button>
              )}
            </div>

            {/* Level 1: Main Categories (browse & combine across categories) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] text-zinc-500">
                  1. Categoría principal
                </p>
                <span className="text-[10px] text-zinc-500">
                  Podés combinar 2 o más disciplinas
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {trainingTaxonomy.map((cat) => {
                  const isBrowsing = draft.activeCategoryId === cat.id;
                  const countInCat = selectedItems.filter(
                    (i) => i.categoryId === cat.id
                  ).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleSelectMainCategory(cat.id)}
                      className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 px-3 text-xs font-medium transition-all active:scale-[0.98] cursor-pointer ${
                        isBrowsing
                          ? cat.chipClass
                          : countInCat > 0
                          ? 'border-white/25 bg-[#121218] text-zinc-200 hover:border-zinc-500'
                          : 'border-[#1E1E24] bg-[#0C0C0E] text-zinc-400 hover:border-[#2C2C36] hover:text-zinc-200'
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${cat.dotClass}`} />
                      <span className="truncate">{cat.label}</span>
                      {countInCat > 0 && (
                        <span className="mono-num rounded-full bg-white/15 px-1.5 py-0.2 text-[10px] leading-tight text-white">
                          {countInCat}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Level 2: Multi-select Subcategories */}
            {activeCategory && (
              <div className="space-y-2">
                <p className="text-[11px] text-zinc-500">
                  2. Disciplinas / focos{' '}
                  <span className="text-zinc-600">
                    (tocá para sumar o quitar · ej. Hipertrofia + Pliometría)
                  </span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(activeCategory.subcategories || []).map((sub) => {
                    const selected = selectedItems.some(
                      (i) =>
                        i.categoryId === activeCategory.id &&
                        i.subcategoryId === sub.id
                    );
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() =>
                          handleToggleSubcategory(activeCategory.id, sub.id)
                        }
                        className={`rounded-xl border px-3 py-2 text-xs transition-all active:scale-[0.98] cursor-pointer ${
                          selected
                            ? 'border-white/40 bg-white text-black font-medium'
                            : 'border-[#22222A] bg-[#0C0C0E] text-zinc-300 hover:border-zinc-500'
                        }`}
                      >
                        {sub.label}
                      </button>
                    );
                  })}
                </div>

                {/* Selected Combination Preview Strip */}
                {selectedItems.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] text-zinc-500 mr-0.5">
                      Sesión:
                    </span>
                    {selectedItems.map((item) => {
                      const cat = findTaxonomyCategory(
                        trainingTaxonomy,
                        item.categoryId
                      );
                      const sub = findTaxonomySubcategory(
                        trainingTaxonomy,
                        item.categoryId,
                        item.subcategoryId
                      );
                      return (
                        <span
                          key={`${item.categoryId}:${item.subcategoryId}`}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] ${
                            cat?.badgeClass ||
                            'border-zinc-700 bg-zinc-800 text-zinc-300'
                          }`}
                        >
                          <span>{sub?.label || item.subcategoryId}</span>
                          <button
                            type="button"
                            onClick={() =>
                              handleToggleSubcategory(
                                item.categoryId,
                                item.subcategoryId
                              )
                            }
                            className="opacity-70 hover:opacity-100 cursor-pointer"
                            aria-label={`Quitar ${sub?.label || item.subcategoryId}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      );
                    })}
                    {draft.details?.forMma && hasNonMmaMartialArt && (
                      <span className="rounded-lg border border-rose-500/35 bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-200">
                        para MMA
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          selectedItems: [],
                          details: {},
                        }))
                      }
                      className="text-[10px] text-zinc-500 hover:text-zinc-200 underline underline-offset-2 ml-1 cursor-pointer"
                    >
                      Limpiar
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Contextual Martial Arts Toggle: "Para MMA" (ej. Boxeo para MMA, BJJ para MMA) */}
            {hasNonMmaMartialArt && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/20 bg-rose-500/[0.04] px-3 py-2.5">
                <div>
                  <p className="text-xs font-medium text-rose-200">
                    Enfoque aplicado a MMA
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Ej. Boxeo para MMA, BJJ No-Gi para MMA o Wrestling para MMA
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      details: {
                        ...p.details,
                        forMma: !p.details?.forMma,
                      },
                    }))
                  }
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    draft.details?.forMma
                      ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                      : 'border-[#26262E] bg-[#0B0B0E] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {draft.details?.forMma ? '✓ Para MMA' : '+ Para MMA'}
                </button>
              </div>
            )}

            {/* Contextual Quick Fields (supports multiple active contexts simultaneously!) */}
            {activeContextTypes.has('strength') && (
              <div className="space-y-1.5 rounded-xl border border-[#1A1A22] bg-[#0B0B0E] p-3">
                <p className="text-[11px] text-zinc-400">
                  Foco muscular (Fuerza / Hipertrofia)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {STRENGTH_FOCUS_OPTIONS.map((opt) => {
                    const selected =
                      (draft.details?.strengthFocus || draft.details?.focus) ===
                      opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            details: {
                              ...p.details,
                              strengthFocus: selected ? undefined : opt,
                              focus: undefined,
                            },
                          }))
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                          selected
                            ? 'border-sky-500/40 bg-sky-500/15 text-sky-200 font-medium'
                            : 'border-[#22222A] bg-[#08080A] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeContextTypes.has('power') && (
              <div className="space-y-1.5 rounded-xl border border-[#1A1A22] bg-[#0B0B0E] p-3">
                <p className="text-[11px] text-zinc-400">
                  Trabajo explosivo (Potencia / Pliometría)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {POWER_FOCUS_OPTIONS.map((opt) => {
                    const selected = draft.details?.powerFocus === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            details: {
                              ...p.details,
                              powerFocus: selected ? undefined : opt,
                            },
                          }))
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                          selected
                            ? 'border-sky-500/40 bg-sky-500/15 text-sky-200 font-medium'
                            : 'border-[#22222A] bg-[#08080A] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeContextTypes.has('cardio') && (
              <div className="space-y-3 rounded-xl border border-[#1A1A22] bg-[#0B0B0E] p-3">
                <div className="space-y-1.5">
                  <p className="text-[11px] text-zinc-400">Zona cardíaca</p>
                  <div className="grid grid-cols-5 gap-1.5">
                    {CARDIO_ZONES.map((z) => {
                      const selected = draft.details?.zone === z.id;
                      return (
                        <button
                          key={z.id}
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              details: {
                                ...p.details,
                                zone: selected ? undefined : z.id,
                              },
                            }))
                          }
                          className={`mono-num rounded-lg border py-1.5 text-xs transition-colors cursor-pointer ${
                            selected
                              ? 'border-sky-500/40 bg-sky-500/15 text-sky-200 font-medium'
                              : 'border-[#22222A] bg-[#08080A] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {z.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] text-zinc-400">Modalidad</p>
                  <div className="flex flex-wrap gap-1.5">
                    {CARDIO_MODALITIES.map((mod) => {
                      const selected = draft.details?.modality === mod;
                      return (
                        <button
                          key={mod}
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              details: {
                                ...p.details,
                                modality: selected ? undefined : mod,
                              },
                            }))
                          }
                          className={`rounded-lg border px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                            selected
                              ? 'border-white/35 bg-[#1B1B24] text-white font-medium'
                              : 'border-[#22222A] bg-[#08080A] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {mod}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeContextTypes.has('endurance') && (
              <div className="space-y-1.5 rounded-xl border border-[#1A1A22] bg-[#0B0B0E] p-3">
                <p className="text-[11px] text-zinc-400">Tipo de resistencia</p>
                <div className="flex flex-wrap gap-1.5">
                  {ENDURANCE_TYPES.map((t) => {
                    const selected = draft.details?.enduranceType === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            details: {
                              ...p.details,
                              enduranceType: selected ? undefined : t,
                            },
                          }))
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                          selected
                            ? 'border-amber-500/40 bg-amber-500/15 text-amber-200 font-medium'
                            : 'border-[#22222A] bg-[#08080A] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Duration + RPE */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-12 items-end">
              <div className="sm:col-span-4 space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs text-zinc-400">
                  <Clock className="h-3.5 w-3.5 text-zinc-500" />
                  <span>Duración</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    max="480"
                    inputMode="numeric"
                    placeholder="60"
                    value={draft.durationMin}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, durationMin: e.target.value }))
                    }
                    className="mono-num w-full rounded-xl border border-[#222228] bg-[#0C0C0E] pl-3.5 pr-11 py-2 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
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
                  {draft.rpe && (
                    <span className="mono-num text-[11px] text-zinc-300">
                      RPE {draft.rpe}/10
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-10 gap-1">
                  {RPE_SCALE.map((val) => {
                    const selected = draft.rpe === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            rpe: p.rpe === val ? null : val,
                          }))
                        }
                        className={`mono-num h-9 rounded-lg border text-xs transition-all cursor-pointer ${
                          selected
                            ? `${getRpeBadgeClass(val)} font-semibold`
                            : 'border-[#1E1E24] bg-[#0C0C0E] text-zinc-500 hover:border-[#2E2E38] hover:text-zinc-200'
                        }`}
                      >
                        {val}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Technical Notes */}
            <div className="space-y-1.5">
              <label className="block text-xs text-zinc-400">
                ¿Qué hiciste específicamente?
              </label>
              <textarea
                rows={2}
                value={draft.notes}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, notes: e.target.value }))
                }
                placeholder="Notas de técnica, rounds, ejercicios clave, cargas o foco del día..."
                className="w-full resize-none rounded-xl border border-[#222228] bg-[#0C0C0E] px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500 leading-relaxed"
              />
            </div>

            <button
              type="submit"
              disabled={selectedItems.length === 0}
              className="w-full sm:w-auto flex items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-medium text-black hover:opacity-90 active:scale-[0.99] disabled:opacity-40 transition-all cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
              <span>
                {editingSessionId
                  ? 'Actualizar sesión'
                  : selectedItems.length === 0
                  ? 'Elegí al menos 1 disciplina'
                  : 'Agregar sesión al día'}
              </span>
            </button>
          </form>
        </div>
      </section>

      {/* Weekly Summary (Last 7 days with clean category/subcategory tags) */}
      <section className="surface-card p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-medium text-zinc-100">
              Resumen semanal (últimos 7 días)
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Volumen por categoría y sesiones recientes
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <div className="text-right">
              <p className="text-[10px] text-zinc-500">Sesiones</p>
              <p className="mono-num font-semibold text-white">
                {weeklySummary.totalSessions}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-zinc-500">Tiempo</p>
              <p className="mono-num font-semibold text-white">
                {weeklySummary.totalMinutes}m
              </p>
            </div>
            {weeklySummary.avgRpe && (
              <div className="text-right">
                <p className="text-[10px] text-zinc-500">RPE prom.</p>
                <p className="mono-num font-semibold text-white">
                  {weeklySummary.avgRpe}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {trainingTaxonomy.map((cat) => {
            const count = weeklySummary.byCategoryCount[cat.id] || 0;
            return (
              <span
                key={cat.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#22222A] bg-[#08080A] px-2.5 py-1 text-xs text-zinc-300"
              >
                <span className={`h-1.5 w-1.5 rounded-full ${cat.dotClass}`} />
                <span>{cat.label}</span>
                <span className="mono-num text-zinc-500">{count}</span>
              </span>
            );
          })}
        </div>

        {weeklySummary.recentTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#17171C]">
            {weeklySummary.recentTags.map((s) => {
              const cat = findTaxonomyCategory(trainingTaxonomy, s.categoryId);
              return (
                <span
                  key={`${s.date}_${s.id}`}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] ${
                    cat?.badgeClass || 'border-zinc-700 bg-zinc-800 text-zinc-300'
                  }`}
                >
                  {formatSessionTag(s, trainingTaxonomy)}
                </span>
              );
            })}
          </div>
        )}
      </section>

      {/* Unified Smart Sync Card: MacroFactor / MF Workouts */}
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
          className={`flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed px-5 py-6 text-center transition-all cursor-pointer ${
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
              Detecta automáticamente Nutrición y Peso (MacroFactor), Sesiones (MF
              Workouts) o ambos
            </p>
          </div>
        </div>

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
            >
              <FileSpreadsheet className="h-3 w-3" />
              <span>Nutrición CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportNutritionJSON}
              className="inline-flex items-center gap-1 rounded-lg border border-[#1E1E24] bg-[#08080A] px-2 py-1 text-zinc-400 hover:border-[#2C2C34] hover:text-white cursor-pointer"
            >
              <Download className="h-3 w-3" />
              <span>JSON</span>
            </button>
            <span className="text-zinc-700 mx-0.5">·</span>
            <button
              type="button"
              onClick={handleExportWorkoutsCSV}
              className="inline-flex items-center gap-1 rounded-lg border border-[#1E1E24] bg-[#08080A] px-2 py-1 text-zinc-400 hover:border-[#2C2C34] hover:text-white cursor-pointer"
            >
              <FileSpreadsheet className="h-3 w-3" />
              <span>Entreno CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportWorkoutsJSON}
              className="inline-flex items-center gap-1 rounded-lg border border-[#1E1E24] bg-[#08080A] px-2 py-1 text-zinc-400 hover:border-[#2C2C34] hover:text-white cursor-pointer"
            >
              <Download className="h-3 w-3" />
              <span>JSON</span>
            </button>
          </div>
        </div>
      </section>

      {/* Weight Trend Chart */}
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

      {/* Weekly Load & Fatigue Index (sRPE ACWR + 7d Bar Chart) */}
      <section className="surface-card p-5 space-y-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base text-zinc-100 leading-tight">
              Carga y fatiga semanal
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              {loadMetrics.status.hint}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 self-start rounded-full border px-2.5 py-1 text-[11px] font-medium ${loadMetrics.status.badgeClass}`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${loadMetrics.status.dotClass}`}
            />
            <span>{loadMetrics.status.label}</span>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-[#1A1A22] bg-[#08080A] px-3.5 py-2.5">
            <p className="text-[11px] text-zinc-500">Carga 7 días</p>
            <p className="mono-num text-lg font-semibold text-white mt-0.5">
              {loadMetrics.acuteLoad.toLocaleString('es-AR')}{' '}
              <span className="text-[11px] font-normal text-zinc-500">
                sRPE
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-[#1A1A22] bg-[#08080A] px-3.5 py-2.5">
            <p className="text-[11px] text-zinc-500">vs. Prom. 4 sem.</p>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <p
                className={`mono-num text-lg font-semibold ${
                  loadMetrics.status.id === 'high'
                    ? 'text-rose-300'
                    : loadMetrics.status.id === 'low'
                    ? 'text-sky-300'
                    : 'text-emerald-300'
                }`}
              >
                {loadMetrics.hasBaseline
                  ? `${loadMetrics.deltaPct >= 0 ? '+' : ''}${loadMetrics.deltaPct}%`
                  : 'Base'}
              </p>
              {loadMetrics.hasBaseline && (
                <span className="mono-num text-[11px] text-zinc-500">
                  ({String(loadMetrics.acwr).replace('.', ',')}x)
                </span>
              )}
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 rounded-xl border border-[#1A1A22] bg-[#08080A] px-3.5 py-2.5">
            <p className="text-[11px] text-zinc-500">Promedio semanal (4s)</p>
            <p className="mono-num text-lg font-semibold text-zinc-200 mt-0.5">
              {loadMetrics.chronicWeeklyAvg.toLocaleString('es-AR')}{' '}
              <span className="text-[11px] font-normal text-zinc-500">
                sRPE
              </span>
            </p>
          </div>
        </div>

        {/* Mini 7-day sRPE Bar Chart */}
        <div className="h-[130px] w-full pt-1">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={loadMetrics.dailyBars}
              margin={{ top: 6, right: 4, left: -24, bottom: 0 }}
            >
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{
                  fill: '#71717a',
                  fontSize: 11,
                  fontFamily: 'var(--font-mono)',
                }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{
                  fill: '#52525b',
                  fontSize: 10,
                  fontFamily: 'var(--font-mono)',
                }}
                width={48}
              />
              <Tooltip
                content={<LoadTooltip />}
                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
              />
              <Bar dataKey="load" radius={[6, 6, 0, 0]} maxBarSize={32}>
                {loadMetrics.dailyBars.map((entry) => (
                  <Cell
                    key={entry.date}
                    fill={
                      entry.load === 0
                        ? '#1C1C22'
                        : entry.isToday
                        ? loadMetrics.status.barColor
                        : '#D4D4D8'
                    }
                    fillOpacity={entry.load === 0 ? 0.6 : entry.isToday ? 0.95 : 0.72}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Expandable Multi-Session History */}
      <section className="surface-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#16161A]">
          <div>
            <h2 className="text-sm font-medium text-zinc-100">
              Historial de sesiones
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Tocá cualquier día para desplegar el detalle de cada turno
            </p>
          </div>
          <span className="mono-num text-xs text-zinc-500">
            Últimos {recentDayLogs.length} días
          </span>
        </div>

        {recentDayLogs.length === 0 ? (
          <div className="p-6 text-center text-xs text-zinc-500">
            Todavía no hay sesiones registradas.
          </div>
        ) : (
          <div className="divide-y divide-[#16161A]">
            {recentDayLogs.map((dayLog) => {
              const isExpanded = expandedDate === dayLog.date;
              const maxRpe = Math.max(
                0,
                ...dayLog.sessions.map((s) => Number(s.rpe) || 0)
              );

              return (
                <div
                  key={dayLog.date}
                  className="transition-colors hover:bg-[#101014]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedDate(isExpanded ? null : dayLog.date)
                    }
                    className="w-full flex items-center justify-between gap-3 px-5 py-3.5 text-left cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="text-xs font-medium text-zinc-200 w-20 shrink-0">
                        {formatDateHeading(dayLog.date)}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {dayLog.sessions.map((s) => {
                          const cat = findTaxonomyCategory(
                            trainingTaxonomy,
                            s.categoryId
                          );
                          return (
                            <span
                              key={s.id}
                              className={`rounded-md border px-2 py-0.5 text-[11px] ${
                                cat?.badgeClass ||
                                'border-zinc-700 bg-zinc-800 text-zinc-300'
                              }`}
                            >
                              {formatSessionTag(s, trainingTaxonomy)}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {maxRpe > 0 && (
                        <span
                          className={`mono-num rounded-md border px-1.5 py-0.5 text-[11px] ${getRpeBadgeClass(
                            maxRpe
                          )}`}
                        >
                          RPE {maxRpe}
                        </span>
                      )}
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 text-zinc-500" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-zinc-500" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-5 pb-4 pt-0.5 space-y-2">
                      <div className="rounded-xl border border-[#1C1C22] bg-[#070709] p-3.5 space-y-3">
                        <div className="space-y-2.5">
                          {dayLog.sessions.map((s) => {
                            const cat = findTaxonomyCategory(
                              trainingTaxonomy,
                              s.categoryId
                            );
                            return (
                              <div
                                key={s.id}
                                className="space-y-1 border-b border-[#16161B] last:border-b-0 pb-2.5 last:pb-0"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-xs font-medium text-zinc-200 flex items-center gap-1.5">
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        cat?.dotClass || 'bg-zinc-400'
                                      }`}
                                    />
                                    {formatSessionTag(s, trainingTaxonomy)}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    {computeSessionLoad(s) > 0 && (
                                      <span className="mono-num rounded-md border border-[#24242C] bg-[#121216] px-1.5 py-0.5 text-[10px] text-zinc-300">
                                        {computeSessionLoad(s)} sRPE
                                      </span>
                                    )}
                                    {s.rpe && (
                                      <span
                                        className={`mono-num rounded-md border px-1.5 py-0.5 text-[10px] ${getRpeBadgeClass(
                                          s.rpe
                                        )}`}
                                      >
                                        RPE {s.rpe}/10
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleJumpToEditDay(dayLog, s)
                                      }
                                      className="rounded-md p-1 text-zinc-500 hover:bg-zinc-800 hover:text-white cursor-pointer"
                                      title="Editar esta sesión"
                                      aria-label="Editar esta sesión"
                                    >
                                      <Pencil className="h-3 w-3" />
                                    </button>
                                  </div>
                                </div>
                                <p className="text-xs text-zinc-400 leading-relaxed whitespace-pre-wrap">
                                  {s.notes?.trim()
                                    ? s.notes
                                    : 'Sin notas específicas en esta sesión.'}
                                </p>
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#16161B] text-[11px] text-zinc-500">
                          <div className="flex flex-wrap items-center gap-3 mono-num">
                            {typeof dayLog.weight === 'number' && (
                              <span>
                                Peso: {String(dayLog.weight).replace('.', ',')} kg
                              </span>
                            )}
                            {dayLog.calories && <span>{dayLog.calories} kcal</span>}
                            {dayLog.protein && (
                              <span>
                                P {dayLog.protein}g · C {dayLog.carbs ?? '—'}g · G{' '}
                                {dayLog.fat ?? '—'}g
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleJumpToEditDay(dayLog)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#262630] bg-[#121218] px-2.5 py-1 text-xs text-zinc-200 hover:border-zinc-500 hover:text-white cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Editar este día</span>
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
