import { useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Brain,
  Car,
  Check,
  Coffee,
  CreditCard,
  Download,
  Dumbbell,
  Gift,
  HeartPulse,
  Home,
  Laptop,
  Pencil,
  Plane,
  Plus,
  RotateCcw,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  Utensils,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import {
  ACCENT_PALETTE,
  FINANCE_ICON_CHOICES,
  getAccentById,
  guessAccentIdFromClasses,
} from '../data/customizationOptions.js';
import {
  createId,
  downloadFile,
  formatDateHeading,
  getTodayISO,
} from '../utils/storage.js';

export const FINANCE_ICONS_MAP = {
  ShoppingCart,
  Coffee,
  Utensils,
  Car,
  HeartPulse,
  Dumbbell,
  Home,
  Sparkles,
  Laptop,
  BookOpen,
  Plane,
  Gift,
  CreditCard,
  Zap,
  Smartphone,
  Tag,
};

const SETTINGS_TABS = [
  { id: 'entreno', label: 'Entreno y días', icon: Activity },
  { id: 'finanzas', label: 'Finanzas', icon: Wallet },
  { id: 'mente', label: 'Mente', icon: Brain },
  { id: 'general', label: 'Backup y datos', icon: RotateCcw },
];

const RPE_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export default function SettingsModule({
  finance,
  setFinance,
  financeCategories,
  setFinanceCategories,
  activityOptions,
  setActivityOptions,
  trainingLogs,
  setTrainingLogs,
  mindCategories,
  setMindCategories,
  onExportFullBackup,
  onRestoreFullBackup,
  onResetAllData,
}) {
  const [section, setSection] = useState('entreno');
  const [feedback, setFeedback] = useState(null);

  // --- Training: Disciplines ---
  const [newActLabel, setNewActLabel] = useState('');
  const [newActColor, setNewActColor] = useState('emerald');
  const [editingActId, setEditingActId] = useState(null);
  const [editingActDraft, setEditingActDraft] = useState({ label: '', color: 'sky' });

  // --- Training: Days & Sessions Editor ---
  const [editingDayDate, setEditingDayDate] = useState(null);
  const [newDayDate, setNewDayDate] = useState(getTodayISO());
  const [dayDraft, setDayDraft] = useState({
    date: getTodayISO(),
    weight: '',
    activities: [],
    durationMin: '',
    rpe: '',
    macrosHit: false,
    calories: '',
    protein: '',
    carbs: '',
    fat: '',
    notes: '',
  });

  // --- Finance Categories ---
  const [newCatForm, setNewCatForm] = useState({
    label: '',
    icon: 'Tag',
    color: 'emerald',
  });
  const [editingCatId, setEditingCatId] = useState(null);
  const [editingCatDraft, setEditingCatDraft] = useState({
    label: '',
    icon: 'Tag',
    color: 'emerald',
  });

  // --- Mind Categories ---
  const [newMindCat, setNewMindCat] = useState({ label: '', color: 'cyan' });
  const [editingMindCatId, setEditingMindCatId] = useState(null);
  const [editingMindCatDraft, setEditingMindCatDraft] = useState({
    label: '',
    color: 'sky',
  });

  // --- Backup & Reset ---
  const [confirmReset, setConfirmReset] = useState(false);
  const backupFileRef = useRef(null);

  const showNotice = (message, type = 'success') => {
    setFeedback({ message, type });
    window.setTimeout(() => {
      setFeedback((cur) => (cur?.message === message ? null : cur));
    }, 3500);
  };

  const sortedTrainingDays = useMemo(() => {
    return Object.values(trainingLogs).sort((a, b) =>
      b.date.localeCompare(a.date)
    );
  }, [trainingLogs]);

  // ========================================================
  // 1. TRAINING DISCIPLINES & DAYS HANDLERS
  // ========================================================
  const handleAddActivity = (e) => {
    e.preventDefault();
    const label = newActLabel.trim();
    if (!label) return;
    const acc = getAccentById(newActColor);
    setActivityOptions((prev) => [
      ...prev,
      {
        id: createId('act'),
        label,
        accent: acc.chipClass,
      },
    ]);
    setNewActLabel('');
    showNotice(`Disciplina "${label}" agregada.`);
  };

  const startEditActivity = (act) => {
    setEditingActId(act.id);
    setEditingActDraft({
      label: act.label,
      color: guessAccentIdFromClasses(act.accent),
    });
  };

  const saveEditActivity = (id) => {
    const label = editingActDraft.label.trim();
    if (!label) return;
    const acc = getAccentById(editingActDraft.color);
    setActivityOptions((prev) =>
      prev.map((a) =>
        a.id === id ? { ...a, label, accent: acc.chipClass } : a
      )
    );
    setEditingActId(null);
    showNotice('Disciplina actualizada.');
  };

  const handleDeleteActivity = (id) => {
    if (activityOptions.length <= 1) return;
    setActivityOptions((prev) => prev.filter((a) => a.id !== id));
    showNotice('Disciplina eliminada.');
  };

  const openDayEditor = (dateISO) => {
    const existing = trainingLogs[dateISO];
    setEditingDayDate(dateISO);
    setDayDraft({
      date: dateISO,
      weight:
        existing && typeof existing.weight === 'number'
          ? String(existing.weight)
          : '',
      activities: existing?.activities || [],
      durationMin: existing?.durationMin ? String(existing.durationMin) : '',
      rpe: existing?.rpe ? String(existing.rpe) : '',
      macrosHit: Boolean(existing?.macrosHit),
      calories: existing?.calories ? String(existing.calories) : '',
      protein: existing?.protein ? String(existing.protein) : '',
      carbs: existing?.carbs ? String(existing.carbs) : '',
      fat: existing?.fat ? String(existing.fat) : '',
      notes: existing?.notes || '',
    });
  };

  const toggleDraftActivity = (actId) => {
    setDayDraft((prev) => ({
      ...prev,
      activities: prev.activities.includes(actId)
        ? prev.activities.filter((id) => id !== actId)
        : [...prev.activities, actId],
    }));
  };

  const handleSaveDay = (e) => {
    e.preventDefault();
    const targetDate = dayDraft.date;
    if (!targetDate) return;

    const parsedWeight = Number.parseFloat(dayDraft.weight.replace(',', '.'));
    const parsedDur = Number.parseInt(dayDraft.durationMin, 10);
    const parsedRpe = Number.parseInt(dayDraft.rpe, 10);
    const parsedCal = Number.parseInt(dayDraft.calories, 10);
    const parsedProt = Number.parseInt(dayDraft.protein, 10);
    const parsedCarbs = Number.parseInt(dayDraft.carbs, 10);
    const parsedFat = Number.parseInt(dayDraft.fat, 10);

    setTrainingLogs((prev) => {
      const next = { ...prev };
      // If user changed the date while editing an existing entry, move it cleanly
      if (editingDayDate && editingDayDate !== targetDate) {
        delete next[editingDayDate];
      }
      next[targetDate] = {
        ...prev[targetDate],
        date: targetDate,
        weight:
          Number.isFinite(parsedWeight) && parsedWeight >= 25 && parsedWeight <= 300
            ? Number(parsedWeight.toFixed(1))
            : null,
        activities: dayDraft.activities,
        durationMin:
          Number.isFinite(parsedDur) && parsedDur > 0 ? parsedDur : null,
        rpe:
          Number.isFinite(parsedRpe) && parsedRpe >= 1 && parsedRpe <= 10
            ? parsedRpe
            : null,
        macrosHit: dayDraft.macrosHit,
        calories:
          Number.isFinite(parsedCal) && parsedCal > 0 ? parsedCal : undefined,
        protein:
          Number.isFinite(parsedProt) && parsedProt >= 0 ? parsedProt : undefined,
        carbs:
          Number.isFinite(parsedCarbs) && parsedCarbs >= 0
            ? parsedCarbs
            : undefined,
        fat: Number.isFinite(parsedFat) && parsedFat >= 0 ? parsedFat : undefined,
        notes: dayDraft.notes.trim(),
      };
      return next;
    });

    setEditingDayDate(null);
    showNotice(`Registro del ${formatDateHeading(targetDate)} guardado.`);
  };

  const handleDeleteDay = (dateISO) => {
    setTrainingLogs((prev) => {
      const next = { ...prev };
      delete next[dateISO];
      return next;
    });
    if (editingDayDate === dateISO) setEditingDayDate(null);
    showNotice(`Día ${dateISO} eliminado.`);
  };

  // ========================================================
  // 2. FINANCE CATEGORIES HANDLERS
  // ========================================================
  const financeCategoryList = Object.values(financeCategories);

  const handleAddFinanceCategory = (e) => {
    e.preventDefault();
    const label = newCatForm.label.trim();
    if (!label) return;
    const acc = getAccentById(newCatForm.color);
    const id = createId('cat');
    setFinanceCategories((prev) => ({
      ...prev,
      [id]: {
        id,
        label,
        icon: newCatForm.icon,
        accentBg: acc.accentBg,
        accentText: acc.accentText,
        accentDot: acc.dotClass,
      },
    }));
    setNewCatForm({ label: '', icon: 'Tag', color: 'emerald' });
    showNotice(`Categoría "${label}" creada.`);
  };

  const startEditFinanceCategory = (cat) => {
    setEditingCatId(cat.id);
    setEditingCatDraft({
      label: cat.label,
      icon: cat.icon || 'Tag',
      color: guessAccentIdFromClasses(cat.accentDot || cat.accentText),
    });
  };

  const saveEditFinanceCategory = (id) => {
    const label = editingCatDraft.label.trim();
    if (!label) return;
    const acc = getAccentById(editingCatDraft.color);
    setFinanceCategories((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        id,
        label,
        icon: editingCatDraft.icon,
        accentBg: acc.accentBg,
        accentText: acc.accentText,
        accentDot: acc.dotClass,
      },
    }));
    setEditingCatId(null);
    showNotice('Categoría de finanzas actualizada.');
  };

  const handleDeleteFinanceCategory = (id) => {
    if (id === 'otros' || financeCategoryList.length <= 1) return;
    setFinanceCategories((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    showNotice('Categoría eliminada.');
  };

  // ========================================================
  // 3. MIND CATEGORIES HANDLERS
  // ========================================================
  const mindCategoryList = Object.values(mindCategories);

  const handleAddMindCategory = (e) => {
    e.preventDefault();
    const label = newMindCat.label.trim();
    if (!label) return;
    const acc = getAccentById(newMindCat.color);
    const id = createId('mcat');
    setMindCategories((prev) => ({
      ...prev,
      [id]: {
        id,
        label,
        hex: acc.hex,
        dotClass: acc.dotClass,
        badgeClass: acc.badgeClass,
      },
    }));
    setNewMindCat({ label: '', color: 'cyan' });
    showNotice(`Área "${label}" agregada a Mente.`);
  };

  const startEditMindCategory = (cat) => {
    setEditingMindCatId(cat.id);
    setEditingMindCatDraft({
      label: cat.label,
      color: guessAccentIdFromClasses(cat.dotClass),
    });
  };

  const saveEditMindCategory = (id) => {
    const label = editingMindCatDraft.label.trim();
    if (!label) return;
    const acc = getAccentById(editingMindCatDraft.color);
    setMindCategories((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        id,
        label,
        hex: acc.hex,
        dotClass: acc.dotClass,
        badgeClass: acc.badgeClass,
      },
    }));
    setEditingMindCatId(null);
    showNotice('Categoría de Mente actualizada.');
  };

  const handleDeleteMindCategory = (id) => {
    if (mindCategoryList.length <= 1) return;
    setMindCategories((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    showNotice('Categoría de Mente eliminada.');
  };

  // ========================================================
  // 4. BACKUP / RESTORE HANDLERS
  // ========================================================
  const handleBackupUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const ok = onRestoreFullBackup(parsed);
        if (ok) {
          showNotice('Backup completo restaurado correctamente.');
        } else {
          showNotice('El archivo no tiene el formato de backup de Personal OS.', 'error');
        }
      } catch {
        showNotice('No se pudo leer el archivo JSON.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          Ajustes
        </h1>
        <p className="text-sm text-zinc-500">
          Editá días de entreno, disciplinas, categorías de finanzas, áreas de
          Mente y respaldos
        </p>
      </header>

      {/* Notice toast inline */}
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs ${
            feedback.type === 'error'
              ? 'border-rose-500/25 bg-rose-500/10 text-rose-200'
              : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Minimalist Underlined Section Tabs */}
      <div className="border-b border-[#1C1C20] overflow-x-auto">
        <div className="flex items-center gap-6 min-w-max">
          {SETTINGS_TABS.map((t) => {
            const Icon = t.icon;
            const active = section === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSection(t.id)}
                className={`relative flex items-center gap-2 pb-3 text-sm transition-colors cursor-pointer ${
                  active
                    ? 'text-white font-medium'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-white" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ======================================================= */}
      {/* TAB 1: ENTRENO (Disciplines + Edit Any Day / Session)   */}
      {/* ======================================================= */}
      {section === 'entreno' && (
        <div className="space-y-5">
          {/* Disciplines manager */}
          <section className="surface-card p-5 space-y-4">
            <div>
              <h2 className="text-sm font-medium text-zinc-100">
                Disciplinas y tipos de entreno
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Personalizá los chips rápidos que aparecen en Entreno, Home y
                Copiloto de voz
              </p>
            </div>

            <div className="space-y-2">
              {activityOptions.map((act) => {
                const isEditing = editingActId === act.id;
                return (
                  <div
                    key={act.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#19191E] bg-[#08080A] px-3.5 py-2.5"
                  >
                    {isEditing ? (
                      <div className="flex flex-wrap items-center gap-2 flex-1">
                        <input
                          type="text"
                          value={editingActDraft.label}
                          onChange={(e) =>
                            setEditingActDraft((p) => ({
                              ...p,
                              label: e.target.value,
                            }))
                          }
                          className="flex-1 min-w-[140px] rounded-lg border border-[#2A2A34] bg-[#0F0F13] px-2.5 py-1.5 text-base sm:text-xs text-white outline-none"
                        />
                        <div className="flex items-center gap-1">
                          {ACCENT_PALETTE.slice(0, 7).map((col) => (
                            <button
                              key={col.id}
                              type="button"
                              onClick={() =>
                                setEditingActDraft((p) => ({
                                  ...p,
                                  color: col.id,
                                }))
                              }
                              className={`h-5 w-5 rounded-full ${col.dotClass} transition-transform cursor-pointer ${
                                editingActDraft.color === col.id
                                  ? 'ring-2 ring-white ring-offset-2 ring-offset-[#08080A] scale-110'
                                  : 'opacity-50 hover:opacity-90'
                              }`}
                              aria-label={col.label}
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => saveEditActivity(act.id)}
                          className="rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-black cursor-pointer"
                        >
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingActId(null)}
                          className="rounded-lg p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span
                          className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-medium ${act.accent}`}
                        >
                          {act.label}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditActivity(act)}
                            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
                            aria-label="Editar disciplina"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {activityOptions.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteActivity(act.id)}
                              className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                              aria-label="Eliminar disciplina"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleAddActivity}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2 border-t border-[#17171C]"
            >
              <input
                type="text"
                placeholder="Nueva disciplina (ej. Running, Boxeo, Natación...)"
                value={newActLabel}
                onChange={(e) => setNewActLabel(e.target.value)}
                className="flex-1 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
              />
              <select
                value={newActColor}
                onChange={(e) => setNewActColor(e.target.value)}
                className="rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-zinc-200 outline-none"
              >
                {ACCENT_PALETTE.map((c) => (
                  <option key={c.id} value={c.id}>
                    Color: {c.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="flex items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Agregar</span>
              </button>
            </form>
          </section>

          {/* Training Days & Session Details Editor */}
          <section className="surface-card p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-medium text-zinc-100">
                  Editar días de entreno y registros
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Corregí cualquier fecha, peso, disciplina, RPE, duración o lo
                  que hiciste ese día
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={newDayDate}
                  onChange={(e) => setNewDayDate(e.target.value)}
                  className="mono-num rounded-xl border border-[#222228] bg-[#060608] px-2.5 py-1.5 text-xs text-zinc-200 outline-none"
                />
                <button
                  type="button"
                  onClick={() => openDayEditor(newDayDate)}
                  className="flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Abrir día</span>
                </button>
              </div>
            </div>

            {/* Active Day Editor Form */}
            {editingDayDate && (
              <form
                onSubmit={handleSaveDay}
                className="rounded-2xl border border-[#2B2B35] bg-[#07070A] p-4 space-y-3.5"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-white">
                    Editando día:{' '}
                    <span className="mono-num text-zinc-300">
                      {editingDayDate}
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setEditingDayDate(null)}
                    className="rounded-lg p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">
                      Fecha
                    </label>
                    <input
                      type="date"
                      value={dayDraft.date}
                      onChange={(e) =>
                        setDayDraft((p) => ({ ...p, date: e.target.value }))
                      }
                      className="mono-num w-full rounded-xl border border-[#222228] bg-[#0C0C0E] px-2.5 py-2 text-xs text-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">
                      Peso (kg)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      placeholder="77.5"
                      value={dayDraft.weight}
                      onChange={(e) =>
                        setDayDraft((p) => ({ ...p, weight: e.target.value }))
                      }
                      className="mono-num w-full rounded-xl border border-[#222228] bg-[#0C0C0E] px-2.5 py-2 text-xs text-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">
                      Duración (min)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      placeholder="60"
                      value={dayDraft.durationMin}
                      onChange={(e) =>
                        setDayDraft((p) => ({
                          ...p,
                          durationMin: e.target.value,
                        }))
                      }
                      className="mono-num w-full rounded-xl border border-[#222228] bg-[#0C0C0E] px-2.5 py-2 text-xs text-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">
                      RPE (1–10)
                    </label>
                    <select
                      value={dayDraft.rpe}
                      onChange={(e) =>
                        setDayDraft((p) => ({ ...p, rpe: e.target.value }))
                      }
                      className="mono-num w-full rounded-xl border border-[#222228] bg-[#0C0C0E] px-2.5 py-2 text-xs text-white outline-none"
                    >
                      <option value="">Sin RPE</option>
                      {RPE_OPTIONS.map((n) => (
                        <option key={n} value={n}>
                          RPE {n}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Disciplines chips */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] text-zinc-500">
                    Disciplinas realizadas
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {activityOptions.map((opt) => {
                      const active = dayDraft.activities.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => toggleDraftActivity(opt.id)}
                          className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                            active
                              ? opt.accent
                              : 'border-[#222228] bg-[#0C0C0E] text-zinc-500 hover:text-zinc-200'
                          }`}
                        >
                          {active && <Check className="h-3 w-3" />}
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() =>
                        setDayDraft((p) => ({ ...p, macrosHit: !p.macrosHit }))
                      }
                      className={`ml-auto rounded-lg border px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                        dayDraft.macrosHit
                          ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                          : 'border-[#222228] bg-[#0C0C0E] text-zinc-500'
                      }`}
                    >
                      Macros: {dayDraft.macrosHit ? 'Cumplidos' : 'No'}
                    </button>
                  </div>
                </div>

                {/* Notes */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] text-zinc-500">
                    ¿Qué hiciste específicamente?
                  </label>
                  <textarea
                    rows={3}
                    value={dayDraft.notes}
                    onChange={(e) =>
                      setDayDraft((p) => ({ ...p, notes: e.target.value }))
                    }
                    placeholder="Ejercicios, cargas, rounds, técnicas o foco del día..."
                    className="w-full resize-none rounded-xl border border-[#222228] bg-[#0C0C0E] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                  />
                </div>

                {/* Optional nutrition numbers */}
                <div className="grid grid-cols-4 gap-2">
                  <input
                    type="number"
                    placeholder="Kcal"
                    value={dayDraft.calories}
                    onChange={(e) =>
                      setDayDraft((p) => ({ ...p, calories: e.target.value }))
                    }
                    className="mono-num rounded-xl border border-[#1E1E24] bg-[#0C0C0E] px-2.5 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-600 outline-none"
                  />
                  <input
                    type="number"
                    placeholder="Prot (g)"
                    value={dayDraft.protein}
                    onChange={(e) =>
                      setDayDraft((p) => ({ ...p, protein: e.target.value }))
                    }
                    className="mono-num rounded-xl border border-[#1E1E24] bg-[#0C0C0E] px-2.5 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-600 outline-none"
                  />
                  <input
                    type="number"
                    placeholder="Carbs (g)"
                    value={dayDraft.carbs}
                    onChange={(e) =>
                      setDayDraft((p) => ({ ...p, carbs: e.target.value }))
                    }
                    className="mono-num rounded-xl border border-[#1E1E24] bg-[#0C0C0E] px-2.5 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-600 outline-none"
                  />
                  <input
                    type="number"
                    placeholder="Grasas (g)"
                    value={dayDraft.fat}
                    onChange={(e) =>
                      setDayDraft((p) => ({ ...p, fat: e.target.value }))
                    }
                    className="mono-num rounded-xl border border-[#1E1E24] bg-[#0C0C0E] px-2.5 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-600 outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingDayDate(null)}
                    className="rounded-xl border border-[#24242A] px-3 py-1.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-white px-4 py-1.5 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
                  >
                    Guardar cambios
                  </button>
                </div>
              </form>
            )}

            {/* Recorded days list */}
            <div className="divide-y divide-[#16161A] rounded-xl border border-[#19191E] bg-[#08080A] max-h-[340px] overflow-y-auto">
              {sortedTrainingDays.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500">
                  No hay días registrados todavía.
                </div>
              ) : (
                sortedTrainingDays.map((log) => {
                  const acts = (log.activities || [])
                    .map((id) => activityOptions.find((o) => o.id === id)?.label)
                    .filter(Boolean);
                  return (
                    <div
                      key={log.date}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#101014]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="mono-num text-xs font-medium text-zinc-200">
                            {log.date}
                          </span>
                          {typeof log.weight === 'number' && (
                            <span className="mono-num text-xs text-zinc-400">
                              {String(log.weight).replace('.', ',')} kg
                            </span>
                          )}
                          {acts.length > 0 && (
                            <span className="text-xs text-zinc-400">
                              · {acts.join(', ')}
                            </span>
                          )}
                          {log.rpe && (
                            <span className="mono-num text-[11px] text-zinc-500">
                              · RPE {log.rpe}
                            </span>
                          )}
                        </div>
                        {log.notes && (
                          <p className="truncate text-xs text-zinc-500 mt-0.5">
                            {log.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openDayEditor(log.date)}
                          className="rounded-lg border border-[#22222A] bg-[#121216] px-2.5 py-1 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDay(log.date)}
                          aria-label={`Eliminar día ${log.date}`}
                          className="rounded-lg p-1.5 text-zinc-600 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 2: FINANZAS (Params + Custom Categories)            */}
      {/* ======================================================= */}
      {section === 'finanzas' && (
        <div className="space-y-5">
          {/* Core numeric params */}
          <section className="surface-card p-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-xs text-zinc-400">
                Cotización USD / ARS
              </label>
              <input
                type="number"
                inputMode="decimal"
                value={finance.usdRate}
                onChange={(e) => {
                  const val = Number.parseFloat(e.target.value);
                  if (Number.isFinite(val) && val > 0) {
                    setFinance((p) => ({ ...p, usdRate: Math.round(val) }));
                  }
                }}
                className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] px-3.5 py-2.5 text-base sm:text-sm text-white outline-none focus:border-zinc-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs text-zinc-400">
                Presupuesto mensual objetivo (ARS)
              </label>
              <input
                type="number"
                inputMode="numeric"
                value={finance.monthlyBudget}
                onChange={(e) => {
                  const val = Number.parseFloat(e.target.value);
                  if (Number.isFinite(val) && val > 0) {
                    setFinance((p) => ({ ...p, monthlyBudget: Math.round(val) }));
                  }
                }}
                className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] px-3.5 py-2.5 text-base sm:text-sm text-white outline-none focus:border-zinc-500"
              />
            </div>
          </section>

          {/* Custom Finance Categories */}
          <section className="surface-card p-5 space-y-4">
            <div>
              <h2 className="text-sm font-medium text-zinc-100">
                Categorías de Finanzas
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Creá nuevas categorías o editá nombre, ícono y micro-acento de
                color
              </p>
            </div>

            <div className="space-y-2">
              {financeCategoryList.map((cat) => {
                const Icon = FINANCE_ICONS_MAP[cat.icon] || Tag;
                const isEditing = editingCatId === cat.id;

                return (
                  <div
                    key={cat.id}
                    className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#19191E] bg-[#08080A] px-3.5 py-2.5"
                  >
                    {isEditing ? (
                      <div className="flex flex-wrap items-center gap-2 flex-1">
                        <input
                          type="text"
                          value={editingCatDraft.label}
                          onChange={(e) =>
                            setEditingCatDraft((p) => ({
                              ...p,
                              label: e.target.value,
                            }))
                          }
                          className="flex-1 min-w-[140px] rounded-lg border border-[#2A2A34] bg-[#0F0F13] px-2.5 py-1.5 text-base sm:text-xs text-white outline-none"
                        />
                        <select
                          value={editingCatDraft.icon}
                          onChange={(e) =>
                            setEditingCatDraft((p) => ({
                              ...p,
                              icon: e.target.value,
                            }))
                          }
                          className="rounded-lg border border-[#2A2A34] bg-[#0F0F13] px-2 py-1.5 text-xs text-zinc-200 outline-none"
                        >
                          {FINANCE_ICON_CHOICES.map((ic) => (
                            <option key={ic.id} value={ic.id}>
                              {ic.label}
                            </option>
                          ))}
                        </select>
                        <select
                          value={editingCatDraft.color}
                          onChange={(e) =>
                            setEditingCatDraft((p) => ({
                              ...p,
                              color: e.target.value,
                            }))
                          }
                          className="rounded-lg border border-[#2A2A34] bg-[#0F0F13] px-2 py-1.5 text-xs text-zinc-200 outline-none"
                        >
                          {ACCENT_PALETTE.map((col) => (
                            <option key={col.id} value={col.id}>
                              {col.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => saveEditFinanceCategory(cat.id)}
                          className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium text-black cursor-pointer"
                        >
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCatId(null)}
                          className="rounded-lg p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-8 w-8 items-center justify-center rounded-xl ${cat.accentBg} ${cat.accentText}`}
                          >
                            <Icon className="h-4 w-4" strokeWidth={1.8} />
                          </div>
                          <span className="text-sm text-zinc-200">
                            {cat.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditFinanceCategory(cat)}
                            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
                            aria-label="Editar categoría"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {cat.id !== 'otros' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteFinanceCategory(cat.id)
                              }
                              className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                              aria-label="Eliminar categoría"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Add new category */}
            <form
              onSubmit={handleAddFinanceCategory}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-3 border-t border-[#17171C]"
            >
              <input
                type="text"
                placeholder="Nueva categoría (ej. Facultad, Suplementos, Viajes...)"
                value={newCatForm.label}
                onChange={(e) =>
                  setNewCatForm((p) => ({ ...p, label: e.target.value }))
                }
                className="sm:col-span-6 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
              />
              <select
                value={newCatForm.icon}
                onChange={(e) =>
                  setNewCatForm((p) => ({ ...p, icon: e.target.value }))
                }
                className="sm:col-span-2 rounded-xl border border-[#222228] bg-[#060608] px-2.5 py-2 text-base sm:text-xs text-zinc-200 outline-none"
              >
                {FINANCE_ICON_CHOICES.map((ic) => (
                  <option key={ic.id} value={ic.id}>
                    Ícono: {ic.label}
                  </option>
                ))}
              </select>
              <select
                value={newCatForm.color}
                onChange={(e) =>
                  setNewCatForm((p) => ({ ...p, color: e.target.value }))
                }
                className="sm:col-span-2 rounded-xl border border-[#222228] bg-[#060608] px-2.5 py-2 text-base sm:text-xs text-zinc-200 outline-none"
              >
                {ACCENT_PALETTE.map((col) => (
                  <option key={col.id} value={col.id}>
                    {col.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="sm:col-span-2 flex items-center justify-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Crear</span>
              </button>
            </form>
          </section>
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 3: MENTE (Custom Knowledge Areas)                   */}
      {/* ======================================================= */}
      {section === 'mente' && (
        <section className="surface-card p-5 space-y-4">
          <div>
            <h2 className="text-sm font-medium text-zinc-100">
              Categorías de la Red Neuronal (Mente)
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Personalizá las áreas de conocimiento y sus colores de nodo en el
              grafo
            </p>
          </div>

          <div className="space-y-2">
            {mindCategoryList.map((cat) => {
              const isEditing = editingMindCatId === cat.id;
              return (
                <div
                  key={cat.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#19191E] bg-[#08080A] px-3.5 py-2.5"
                >
                  {isEditing ? (
                    <div className="flex flex-wrap items-center gap-2 flex-1">
                      <input
                        type="text"
                        value={editingMindCatDraft.label}
                        onChange={(e) =>
                          setEditingMindCatDraft((p) => ({
                            ...p,
                            label: e.target.value,
                          }))
                        }
                        className="flex-1 min-w-[140px] rounded-lg border border-[#2A2A34] bg-[#0F0F13] px-2.5 py-1.5 text-base sm:text-xs text-white outline-none"
                      />
                      <select
                        value={editingMindCatDraft.color}
                        onChange={(e) =>
                          setEditingMindCatDraft((p) => ({
                            ...p,
                            color: e.target.value,
                          }))
                        }
                        className="rounded-lg border border-[#2A2A34] bg-[#0F0F13] px-2 py-1.5 text-xs text-zinc-200 outline-none"
                      >
                        {ACCENT_PALETTE.map((col) => (
                          <option key={col.id} value={col.id}>
                            {col.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => saveEditMindCategory(cat.id)}
                        className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium text-black cursor-pointer"
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingMindCatId(null)}
                        className="rounded-lg p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <span
                        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${cat.badgeClass}`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${cat.dotClass}`}
                        />
                        {cat.label}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEditMindCategory(cat)}
                          className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
                          aria-label="Editar área"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {mindCategoryList.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteMindCategory(cat.id)}
                            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                            aria-label="Eliminar área"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleAddMindCategory}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-3 border-t border-[#17171C]"
          >
            <input
              type="text"
              placeholder="Nueva área (ej. Finanzas, Idiomas, Proyectos...)"
              value={newMindCat.label}
              onChange={(e) =>
                setNewMindCat((p) => ({ ...p, label: e.target.value }))
              }
              className="flex-1 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
            />
            <select
              value={newMindCat.color}
              onChange={(e) =>
                setNewMindCat((p) => ({ ...p, color: e.target.value }))
              }
              className="rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-zinc-200 outline-none"
            >
              {ACCENT_PALETTE.map((c) => (
                <option key={c.id} value={c.id}>
                  Color: {c.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="flex items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Agregar</span>
            </button>
          </form>
        </section>
      )}

      {/* ======================================================= */}
      {/* TAB 4: BACKUP COMPLETO Y DATOS                          */}
      {/* ======================================================= */}
      {section === 'general' && (
        <div className="space-y-4">
          <section className="surface-card p-5 space-y-4">
            <div>
              <h2 className="text-sm font-medium text-zinc-100">
                Backup completo de Personal OS
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Exportá toda la app (Finanzas, Hábitos, Matriz, Entreno, Mente y
                tus categorías personalizadas) en un solo JSON para mover tus
                datos entre PC y celular
              </p>
            </div>

            <input
              ref={backupFileRef}
              type="file"
              accept=".json,application/json"
              onChange={handleBackupUpload}
              className="hidden"
            />

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const data = onExportFullBackup();
                  downloadFile(
                    `personal-os-backup-${getTodayISO()}.json`,
                    JSON.stringify(data, null, 2),
                    'application/json;charset=utf-8'
                  );
                  showNotice('Backup completo descargado.');
                }}
                className="flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Descargar backup completo (.json)</span>
              </button>

              <button
                type="button"
                onClick={() => backupFileRef.current?.click()}
                className="flex items-center gap-2 rounded-xl border border-[#282832] bg-[#141418] px-4 py-2.5 text-xs text-zinc-200 hover:border-zinc-500 hover:text-white cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Restaurar desde backup (.json)</span>
              </button>
            </div>
          </section>

          <section className="surface-card p-5 space-y-3 border-rose-500/20">
            <div>
              <h2 className="text-sm font-medium text-rose-300">
                Restablecer datos de fábrica
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Vuelve todas las secciones y categorías a los valores iniciales
                de ejemplo
              </p>
            </div>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300 hover:bg-rose-500/20 cursor-pointer"
              >
                Restablecer todo...
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-rose-200">
                  ¿Seguro? Esto reemplaza tus datos guardados localmente.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onResetAllData();
                    setConfirmReset(false);
                    showNotice('Datos restablecidos a valores iniciales.');
                  }}
                  className="rounded-xl bg-rose-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-rose-600 cursor-pointer"
                >
                  Sí, restablecer
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-xl border border-[#282832] px-3 py-1.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
