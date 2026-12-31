import { useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Brain,
  Car,
  Check,
  CheckCircle2,
  Coffee,
  CreditCard,
  Download,
  Dumbbell,
  Eye,
  EyeOff,
  FolderOpen,
  Gift,
  HeartPulse,
  Home,
  Laptop,
  Loader2,
  Pencil,
  Plane,
  Plus,
  RefreshCw,
  RotateCcw,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  Unlink,
  Upload,
  Utensils,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { formatTimeHHMM } from '../utils/marketData.js';
import {
  hasEnvFinnhubKey,
  readLocalFinnhubKey,
  saveLocalFinnhubKey,
} from '../utils/marketEngine.js';
import { supportsLocalFolderSync } from '../utils/obsidianSync.js';
import { WALLET_OPTIONS } from '../utils/paymentMethods.js';
import PaymentMethodsEditor from './PaymentMethodsEditor.jsx';
import CloudSyncCard from './CloudSyncCard.jsx';
import SupabaseSyncCard from './SupabaseSyncCard.jsx';
import {
  ACCENT_PALETTE,
  FINANCE_ICON_CHOICES,
  getAccentById,
  guessAccentIdFromClasses,
} from '../data/customizationOptions.js';
import {
  DEFAULT_TRAINING_TAXONOMY,
  findTaxonomyCategory,
  formatSessionTag,
  getDaySessions,
} from '../data/trainingTaxonomy.js';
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
  { id: 'mente', label: 'Mente / Obsidian', icon: Brain },
  { id: 'general', label: 'Sync y Backup', icon: RefreshCw },
];

const RPE_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export default function SettingsModule({
  initialSection = 'entreno',
  finance,
  setFinance,
  financeCategories,
  setFinanceCategories,
  paymentMethods = WALLET_OPTIONS,
  setPaymentMethods,
  trainingTaxonomy = DEFAULT_TRAINING_TAXONOMY,
  setTrainingTaxonomy,
  trainingLogs,
  setTrainingLogs,
  mindCategories,
  setMindCategories,
  obsidianConfig,
  setObsidianConfig,
  obsidianState,
  onSyncObsidianGitHub,
  onPickLocalObsidianVault,
  onDisconnectObsidian,
  supabaseUser,
  supabaseSyncState,
  onSyncSupabaseNow,
  onForcePushSupabase,
  onForcePullSupabase,
  onSignOutSupabase,
  cloudSyncConfig,
  setCloudSyncConfig,
  cloudSyncState,
  onConnectCloudSync,
  onSyncCloudNow,
  onForcePushCloud,
  onForcePullCloud,
  onDisconnectCloudSync,
  onPairCloudWithCode,
  onExportFullBackup,
  onRestoreFullBackup,
  onResetAllData,
}) {
  const [section, setSection] = useState(initialSection);
  const [feedback, setFeedback] = useState(null);
  const [showToken, setShowToken] = useState(false);

  // --- Training: 2-Level Hierarchy Editor ---
  const [newSubDrafts, setNewSubDrafts] = useState({});
  const [newMainCat, setNewMainCat] = useState({ label: '', color: 'violet' });

  // --- Training: Days & Sessions Editor ---
  const [editingDayDate, setEditingDayDate] = useState(null);
  const [newDayDate, setNewDayDate] = useState(getTodayISO());
  const [dayDraft, setDayDraft] = useState({
    date: getTodayISO(),
    weight: '',
    macrosHit: false,
    calories: '',
    protein: '',
    carbs: '',
    fat: '',
    sessions: [],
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

  // --- Finnhub API Key (local fallback for live US stocks / CEDEARs quotes) ---
  const [finnhubKeyDraft, setFinnhubKeyDraft] = useState(() =>
    readLocalFinnhubKey()
  );
  const [showFinnhubKey, setShowFinnhubKey] = useState(false);
  const envFinnhubActive = hasEnvFinnhubKey();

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
  // 1. TRAINING 2-LEVEL TAXONOMY & DAYS HANDLERS
  // ========================================================
  const handleAddMainTrainingCategory = (e) => {
    e.preventDefault();
    const label = newMainCat.label.trim();
    if (!label) return;
    const acc = getAccentById(newMainCat.color);
    setTrainingTaxonomy((prev) => [
      ...prev,
      {
        id: createId('tcat'),
        label,
        color: acc.id,
        chipClass: acc.chipClass,
        badgeClass: acc.badgeClass,
        dotClass: acc.dotClass,
        subcategories: [
          { id: createId('tsub'), label: 'Sesión general', contextType: 'none' },
        ],
      },
    ]);
    setNewMainCat({ label: '', color: 'violet' });
    showNotice(`Categoría "${label}" agregada.`);
  };

  const handleDeleteMainTrainingCategory = (catId) => {
    if (trainingTaxonomy.length <= 1) return;
    setTrainingTaxonomy((prev) => prev.filter((c) => c.id !== catId));
    showNotice('Categoría de entreno eliminada.');
  };

  const handleAddSubcategory = (catId, e) => {
    e.preventDefault();
    const draft = newSubDrafts[catId] || { label: '', contextType: 'none' };
    const label = (draft.label || '').trim();
    if (!label) return;
    setTrainingTaxonomy((prev) =>
      prev.map((c) =>
        c.id === catId
          ? {
              ...c,
              subcategories: [
                ...(c.subcategories || []),
                {
                  id: createId('tsub'),
                  label,
                  contextType: draft.contextType || 'none',
                },
              ],
            }
          : c
      )
    );
    setNewSubDrafts((p) => ({ ...p, [catId]: { label: '', contextType: 'none' } }));
    showNotice(`Subcategoría "${label}" agregada.`);
  };

  const handleDeleteSubcategory = (catId, subId) => {
    setTrainingTaxonomy((prev) =>
      prev.map((c) => {
        if (c.id !== catId) return c;
        if ((c.subcategories || []).length <= 1) return c;
        return {
          ...c,
          subcategories: c.subcategories.filter((s) => s.id !== subId),
        };
      })
    );
    showNotice('Subcategoría eliminada.');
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
      macrosHit: Boolean(existing?.macrosHit),
      calories: existing?.calories ? String(existing.calories) : '',
      protein: existing?.protein ? String(existing.protein) : '',
      carbs: existing?.carbs ? String(existing.carbs) : '',
      fat: existing?.fat ? String(existing.fat) : '',
      sessions: getDaySessions(existing),
    });
  };

  const updateDraftSession = (sessionId, patch) => {
    setDayDraft((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === sessionId ? { ...s, ...patch } : s
      ),
    }));
  };

  const addDraftSession = () => {
    const firstCat = trainingTaxonomy[0] || DEFAULT_TRAINING_TAXONOMY[0];
    const firstSub = firstCat?.subcategories?.[0];
    setDayDraft((prev) => ({
      ...prev,
      sessions: [
        ...prev.sessions,
        {
          id: createId('ses'),
          categoryId: firstCat.id,
          subcategoryId: firstSub?.id || '',
          details: {},
          durationMin: 60,
          rpe: 7,
          notes: '',
        },
      ],
    }));
  };

  const removeDraftSession = (sessionId) => {
    setDayDraft((prev) => ({
      ...prev,
      sessions: prev.sessions.filter((s) => s.id !== sessionId),
    }));
  };

  const handleSaveDay = (e) => {
    e.preventDefault();
    const targetDate = dayDraft.date;
    if (!targetDate) return;

    const parsedWeight = Number.parseFloat(dayDraft.weight.replace(',', '.'));
    const parsedCal = Number.parseInt(dayDraft.calories, 10);
    const parsedProt = Number.parseInt(dayDraft.protein, 10);
    const parsedCarbs = Number.parseInt(dayDraft.carbs, 10);
    const parsedFat = Number.parseInt(dayDraft.fat, 10);

    setTrainingLogs((prev) => {
      const next = { ...prev };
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
        sessions: dayDraft.sessions,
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
          showNotice('El archivo no tiene el formato de backup de Opus.', 'error');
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
      {/* TAB 1: ENTRENO (2-Level Hierarchy + Edit Any Day)       */}
      {/* ======================================================= */}
      {section === 'entreno' && (
        <div className="space-y-5">
          {/* 2-Level Training Taxonomy Manager */}
          <section className="surface-card p-5 space-y-4">
            <div>
              <h2 className="text-sm font-medium text-zinc-100">
                Categorías y subcategorías de Entreno (2 niveles)
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Agregá o quitá disciplinas dentro de Artes Marciales, Gym o
                Recuperación
              </p>
            </div>

            <div className="space-y-3">
              {trainingTaxonomy.map((cat) => {
                const subDraft = newSubDrafts[cat.id] || {
                  label: '',
                  contextType: 'none',
                };
                return (
                  <div
                    key={cat.id}
                    className="rounded-xl border border-[#1C1C22] bg-[#08080A] p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-medium ${cat.badgeClass}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${cat.dotClass}`}
                        />
                        {cat.label}
                      </span>
                      {trainingTaxonomy.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMainTrainingCategory(cat.id)}
                          className="rounded-lg p-1 text-zinc-600 hover:text-rose-400 cursor-pointer"
                          aria-label="Eliminar categoría principal"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Subcategory chips */}
                    <div className="flex flex-wrap gap-1.5">
                      {(cat.subcategories || []).map((sub) => (
                        <span
                          key={sub.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#24242C] bg-[#111115] px-2.5 py-1 text-xs text-zinc-200"
                        >
                          <span>{sub.label}</span>
                          {(cat.subcategories || []).length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteSubcategory(cat.id, sub.id)
                              }
                              className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                              aria-label={`Quitar ${sub.label}`}
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </span>
                      ))}
                    </div>

                    {/* Add subcategory inline */}
                    <form
                      onSubmit={(e) => handleAddSubcategory(cat.id, e)}
                      className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-1"
                    >
                      <input
                        type="text"
                        placeholder={`Nueva subcategoría en ${cat.label}...`}
                        value={subDraft.label}
                        onChange={(e) =>
                          setNewSubDrafts((p) => ({
                            ...p,
                            [cat.id]: { ...subDraft, label: e.target.value },
                          }))
                        }
                        className="flex-1 min-w-[160px] rounded-lg border border-[#22222A] bg-[#0C0C0E] px-2.5 py-1.5 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
                      />
                      <select
                        value={subDraft.contextType}
                        onChange={(e) =>
                          setNewSubDrafts((p) => ({
                            ...p,
                            [cat.id]: {
                              ...subDraft,
                              contextType: e.target.value,
                            },
                          }))
                        }
                        className="rounded-lg border border-[#22222A] bg-[#0C0C0E] px-2 py-1.5 text-xs text-zinc-300 outline-none"
                      >
                        <option value="none">Campos: Estándar</option>
                        <option value="strength">Campos: Fuerza</option>
                        <option value="power">Campos: Potencia</option>
                        <option value="cardio">Campos: Cardio (Z1-Z5)</option>
                        <option value="endurance">Campos: Resistencia</option>
                      </select>
                      <button
                        type="submit"
                        className="rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
                      >
                        + Agregar
                      </button>
                    </form>
                  </div>
                );
              })}
            </div>

            {/* Add new Main Category */}
            <form
              onSubmit={handleAddMainTrainingCategory}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2 border-t border-[#17171C]"
            >
              <input
                type="text"
                placeholder="Nueva categoría principal (ej. Deportes de equipo)..."
                value={newMainCat.label}
                onChange={(e) =>
                  setNewMainCat((p) => ({ ...p, label: e.target.value }))
                }
                className="flex-1 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
              />
              <select
                value={newMainCat.color}
                onChange={(e) =>
                  setNewMainCat((p) => ({ ...p, color: e.target.value }))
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
                <span>Nueva categoría</span>
              </button>
            </form>
          </section>

          {/* Training Days & Multi-Session Editor */}
          <section className="surface-card p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-medium text-zinc-100">
                  Editar días de entreno y turnos
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Corregí cualquier fecha, peso, sesiones, duración, RPE o notas
                  técnicas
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

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 items-end">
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
                  <button
                    type="button"
                    onClick={() =>
                      setDayDraft((p) => ({ ...p, macrosHit: !p.macrosHit }))
                    }
                    className={`rounded-xl border px-3 py-2 text-xs transition-colors cursor-pointer ${
                      dayDraft.macrosHit
                        ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                        : 'border-[#222228] bg-[#0C0C0E] text-zinc-500'
                    }`}
                  >
                    Macros: {dayDraft.macrosHit ? 'Cumplidos' : 'No'}
                  </button>
                </div>

                {/* Sessions list for this day */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-400">
                      Sesiones del día ({dayDraft.sessions.length})
                    </span>
                    <button
                      type="button"
                      onClick={addDraftSession}
                      className="text-xs text-zinc-200 hover:text-white underline underline-offset-2 cursor-pointer"
                    >
                      + Agregar turno
                    </button>
                  </div>

                  {dayDraft.sessions.map((ses) => {
                    const cat = findTaxonomyCategory(
                      trainingTaxonomy,
                      ses.categoryId
                    );
                    return (
                      <div
                        key={ses.id}
                        className="rounded-xl border border-[#1E1E26] bg-[#0C0C0E] p-3 space-y-2.5"
                      >
                        <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center">
                          <select
                            value={ses.categoryId}
                            onChange={(e) => {
                              const nextCat = findTaxonomyCategory(
                                trainingTaxonomy,
                                e.target.value
                              );
                              updateDraftSession(ses.id, {
                                categoryId: e.target.value,
                                subcategoryId:
                                  nextCat?.subcategories?.[0]?.id || '',
                                details: {},
                              });
                            }}
                            className="sm:col-span-4 rounded-lg border border-[#22222A] bg-[#070709] px-2 py-1.5 text-xs text-white outline-none"
                          >
                            {trainingTaxonomy.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>

                          <select
                            value={ses.subcategoryId}
                            onChange={(e) =>
                              updateDraftSession(ses.id, {
                                subcategoryId: e.target.value,
                              })
                            }
                            className="sm:col-span-4 rounded-lg border border-[#22222A] bg-[#070709] px-2 py-1.5 text-xs text-white outline-none"
                          >
                            {(cat?.subcategories || []).map((sub) => (
                              <option key={sub.id} value={sub.id}>
                                {sub.label}
                              </option>
                            ))}
                          </select>

                          <input
                            type="number"
                            placeholder="Min"
                            value={ses.durationMin ?? ''}
                            onChange={(e) =>
                              updateDraftSession(ses.id, {
                                durationMin:
                                  Number.parseInt(e.target.value, 10) || null,
                              })
                            }
                            className="mono-num sm:col-span-2 rounded-lg border border-[#22222A] bg-[#070709] px-2 py-1.5 text-xs text-white outline-none"
                          />

                          <div className="sm:col-span-2 flex items-center gap-1">
                            <select
                              value={ses.rpe ?? ''}
                              onChange={(e) =>
                                updateDraftSession(ses.id, {
                                  rpe: e.target.value
                                    ? Number(e.target.value)
                                    : null,
                                })
                              }
                              className="mono-num flex-1 rounded-lg border border-[#22222A] bg-[#070709] px-1.5 py-1.5 text-xs text-white outline-none"
                            >
                              <option value="">RPE</option>
                              {RPE_OPTIONS.map((n) => (
                                <option key={n} value={n}>
                                  {n}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => removeDraftSession(ses.id)}
                              className="rounded-lg p-1 text-zinc-600 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <textarea
                          rows={2}
                          value={ses.notes || ''}
                          onChange={(e) =>
                            updateDraftSession(ses.id, { notes: e.target.value })
                          }
                          placeholder="¿Qué hiciste específicamente?"
                          className="w-full resize-none rounded-lg border border-[#1E1E24] bg-[#070709] px-2.5 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-600 outline-none"
                        />
                      </div>
                    );
                  })}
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
                  const sessions = getDaySessions(log);
                  return (
                    <div
                      key={log.date}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#101014]"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="mono-num text-xs font-medium text-zinc-200">
                            {log.date}
                          </span>
                          {typeof log.weight === 'number' && (
                            <span className="mono-num text-xs text-zinc-400">
                              {String(log.weight).replace('.', ',')} kg
                            </span>
                          )}
                          {sessions.map((s) => (
                            <span
                              key={s.id}
                              className="rounded-md border border-[#24242C] bg-[#121216] px-1.5 py-0.5 text-[10px] text-zinc-300"
                            >
                              {formatSessionTag(s, trainingTaxonomy)}
                            </span>
                          ))}
                        </div>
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

          {/* Finnhub Live Quotes API Key (optional local fallback) */}
          <section className="surface-card p-5 space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-medium text-zinc-100">
                  Cotizaciones en vivo (Finnhub)
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Usada para Acciones USA / ETFs y el cálculo automático de
                  CEDEARs con Dólar CCL. Plan gratuito en{' '}
                  <a
                    href="https://finnhub.io/register"
                    target="_blank"
                    rel="noreferrer"
                    className="text-zinc-300 underline decoration-zinc-700 hover:text-white"
                  >
                    finnhub.io
                  </a>
                  .
                </p>
              </div>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] ${
                  envFinnhubActive || finnhubKeyDraft.trim()
                    ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                    : 'border-[#24242E] bg-[#121216] text-zinc-400'
                }`}
              >
                {envFinnhubActive
                  ? 'Activa desde .env'
                  : finnhubKeyDraft.trim()
                  ? 'Activa (local)'
                  : 'No configurada'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[210px]">
                <input
                  type={showFinnhubKey ? 'text' : 'password'}
                  value={finnhubKeyDraft}
                  onChange={(e) => setFinnhubKeyDraft(e.target.value)}
                  placeholder={
                    envFinnhubActive
                      ? 'Ya configurada en VITE_FINNHUB_API_KEY (opcional fallback)'
                      : 'Pegá tu Finnhub API Key...'
                  }
                  className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] pl-3.5 pr-10 py-2.5 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                />
                <button
                  type="button"
                  onClick={() => setShowFinnhubKey((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                  aria-label="Mostrar u ocultar API key"
                >
                  {showFinnhubKey ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  saveLocalFinnhubKey(finnhubKeyDraft);
                  showNotice(
                    finnhubKeyDraft.trim()
                      ? 'API Key de Finnhub guardada localmente en este dispositivo.'
                      : 'API Key local de Finnhub eliminada.'
                  );
                }}
                className="rounded-xl bg-white px-4 py-2.5 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
              >
                Guardar
              </button>
            </div>

            <p className="text-[11px] text-zinc-500">
              Se guarda únicamente en el navegador de este dispositivo (nunca se
              sube a la nube). Si la cargás en GitHub Secrets como{' '}
              <code className="mono-num text-zinc-300">
                VITE_FINNHUB_API_KEY
              </code>
              , queda disponible automáticamente en todos tus dispositivos.
            </p>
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

          {/* Custom Payment Methods, Accounts & Cards */}
          {setPaymentMethods && (
            <section className="surface-card p-5 space-y-4">
              <div>
                <h2 className="text-sm font-medium text-zinc-100">
                  Métodos de pago, cuentas y tarjetas
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Agregá, renombrá o eliminá billeteras, cuentas bancarias y
                  tarjetas para movimientos y suscripciones
                </p>
              </div>
              <PaymentMethodsEditor
                paymentMethods={paymentMethods}
                setPaymentMethods={setPaymentMethods}
                onNotify={showNotice}
              />
            </section>
          )}
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 3: MENTE / INTEGRACIÓN CON OBSIDIAN                 */}
      {/* ======================================================= */}
      {section === 'mente' && (
        <div className="space-y-5">
          {/* Obsidian Integration Card */}
          <section className="surface-card p-5 space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-lg text-white">Integración con Obsidian</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Sincronización bidireccional real de archivos .md, YAML
                  frontmatter y [[wikilinks]]
                </p>
              </div>

              {obsidianState?.connected && (
                <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    Conectado · {obsidianState.noteCount} notas
                    {obsidianState.syncedAt
                      ? ` · ${formatTimeHHMM(obsidianState.syncedAt)}`
                      : ''}
                  </span>
                </span>
              )}
            </div>

            {/* Mode Switcher */}
            <div className="inline-flex items-center rounded-xl border border-[#1E1E26] bg-[#070709] p-1">
              <button
                type="button"
                onClick={() =>
                  setObsidianConfig((p) => ({ ...p, mode: 'github' }))
                }
                className={`rounded-lg px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                  (obsidianConfig?.mode || 'github') === 'github'
                    ? 'bg-[#1A1A22] text-white font-medium'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                GitHub + Obsidian Git (PC y Celular)
              </button>
              <button
                type="button"
                onClick={() =>
                  setObsidianConfig((p) => ({ ...p, mode: 'local' }))
                }
                className={`rounded-lg px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                  obsidianConfig?.mode === 'local'
                    ? 'bg-[#1A1A22] text-white font-medium'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                Carpeta local (Solo PC)
              </button>
            </div>

            {(obsidianConfig?.mode || 'github') === 'github' ? (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="block text-xs text-zinc-400">
                      Repositorio de tu Vault (usuario/repo)
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. valenllanos0607-dev/mi-vault-obsidian"
                      value={obsidianConfig?.repo || ''}
                      onChange={(e) =>
                        setObsidianConfig((p) => ({
                          ...p,
                          repo: e.target.value,
                        }))
                      }
                      className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs text-zinc-400">Rama</label>
                    <input
                      type="text"
                      placeholder="main"
                      value={obsidianConfig?.branch || 'main'}
                      onChange={(e) =>
                        setObsidianConfig((p) => ({
                          ...p,
                          branch: e.target.value,
                        }))
                      }
                      className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs text-zinc-400">
                      GitHub Personal Access Token (PAT)
                    </label>
                    <div className="relative">
                      <input
                        type={showToken ? 'text' : 'password'}
                        placeholder="github_pat_... (permiso Contents: Read & Write)"
                        value={obsidianConfig?.token || ''}
                        onChange={(e) =>
                          setObsidianConfig((p) => ({
                            ...p,
                            token: e.target.value,
                          }))
                        }
                        className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] pl-3 pr-9 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowToken((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                        aria-label="Mostrar u ocultar token"
                      >
                        {showToken ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs text-zinc-400">
                      Nombre del Vault local (para abrir con obsidian://)
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. Mi Segundo Cerebro"
                      value={obsidianConfig?.vaultName || ''}
                      onChange={(e) =>
                        setObsidianConfig((p) => ({
                          ...p,
                          vaultName: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={obsidianState?.syncing}
                    onClick={onSyncObsidianGitHub}
                    className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-medium text-black hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {obsidianState?.syncing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    <span>Probar conexión / Sincronizar</span>
                  </button>

                  {obsidianState?.connected && (
                    <button
                      type="button"
                      onClick={onDisconnectObsidian}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#24242C] bg-[#121216] px-3 py-2 text-xs text-zinc-400 hover:text-rose-300 cursor-pointer"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      <span>Desconectar</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3.5">
                <div className="space-y-1 max-w-sm">
                  <label className="block text-xs text-zinc-400">
                    Nombre del Vault local (para abrir con obsidian://)
                  </label>
                  <input
                    type="text"
                    placeholder="Se completa solo al elegir carpeta"
                    value={obsidianConfig?.vaultName || ''}
                    onChange={(e) =>
                      setObsidianConfig((p) => ({
                        ...p,
                        vaultName: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                  />
                </div>

                {supportsLocalFolderSync() ? (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={obsidianState?.syncing}
                      onClick={onPickLocalObsidianVault}
                      className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-medium text-black hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      {obsidianState?.syncing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FolderOpen className="h-3.5 w-3.5" />
                      )}
                      <span>Seleccionar carpeta del Vault (PC)</span>
                    </button>

                    {obsidianState?.connected && (
                      <button
                        type="button"
                        onClick={onDisconnectObsidian}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#24242C] bg-[#121216] px-3 py-2 text-xs text-zinc-400 hover:text-rose-300 cursor-pointer"
                      >
                        <Unlink className="h-3.5 w-3.5" />
                        <span>Desconectar</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-amber-300">
                    Este navegador no permite acceso directo a carpetas locales.
                    Usá el modo GitHub + Obsidian Git para sincronizar en PC y
                    celular.
                  </p>
                )}
              </div>
            )}

            {obsidianState?.error && (
              <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                {obsidianState.error}
              </div>
            )}
            {obsidianState?.lastMessage && !obsidianState?.error && (
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                {obsidianState.lastMessage}
              </div>
            )}
          </section>

          {/* Local fallback Mind Categories */}
          <section className="surface-card p-5 space-y-4">
            <div>
              <h2 className="text-sm font-medium text-zinc-100">
                Categorías locales (modo offline sin Vault)
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Cuando conectás Obsidian, las categorías y colores se generan
                automáticamente según tus carpetas raíz del Vault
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
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 4: SYNC EN LA NUBE + BACKUP COMPLETO Y DATOS        */}
      {/* ======================================================= */}
      {section === 'general' && (
        <div className="space-y-4">
          <SupabaseSyncCard
            user={supabaseUser}
            syncState={supabaseSyncState}
            onSyncNow={onSyncSupabaseNow}
            onForcePush={onForcePushSupabase}
            onForcePull={onForcePullSupabase}
            onSignOut={onSignOutSupabase}
            onNotify={showNotice}
          />

          {setCloudSyncConfig && (
            <details className="group surface-card overflow-hidden">
              <summary className="list-none flex items-center justify-between px-5 py-3.5 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer">
                <span>Alternativa avanzada: Sync con repositorio privado de GitHub</span>
                <span className="text-[11px] text-zinc-500 group-open:hidden">
                  Expandir
                </span>
                <span className="text-[11px] text-zinc-500 hidden group-open:inline">
                  Ocultar
                </span>
              </summary>
              <div className="border-t border-[#18181E]">
                <CloudSyncCard
                  config={cloudSyncConfig}
                  setConfig={setCloudSyncConfig}
                  syncState={cloudSyncState}
                  onConnectAndSync={onConnectCloudSync}
                  onSyncNow={onSyncCloudNow}
                  onForcePush={onForcePushCloud}
                  onForcePull={onForcePullCloud}
                  onDisconnect={onDisconnectCloudSync}
                  onPairWithCode={onPairCloudWithCode}
                  onNotify={showNotice}
                />
              </div>
            </details>
          )}

          <section className="surface-card p-5 space-y-4">
            <div>
              <h2 className="text-sm font-medium text-zinc-100">
                Backup completo de Opus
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
                    `opus-backup-${getTodayISO()}.json`,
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
