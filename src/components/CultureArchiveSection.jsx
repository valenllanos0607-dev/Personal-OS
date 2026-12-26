import { useMemo, useState } from 'react';
import {
  ArrowDownWideNarrow,
  BookMarked,
  BookOpen,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Film,
  Gamepad2,
  Hash,
  Plus,
  Quote,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  MEDIA_STATUSES,
  MEDIA_TYPES,
  QUICK_JOURNAL_TAGS,
  buildCultureObsidianMarkdown,
  buildPlatformReviewText,
  formatStarsNumeric,
  formatStarsText,
  scoreToHalfStars,
} from '../utils/cultureArchive.js';
import { sanitizeNoteFilename } from '../utils/obsidianMarkdown.js';
import {
  createId,
  downloadFile,
  formatShortDate,
  getTodayISO,
} from '../utils/storage.js';

const TYPE_ICONS = {
  pelicula: Film,
  videojuego: Gamepad2,
  libro: BookOpen,
};

async function copyTextToClipboard(text) {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export default function CultureArchiveSection({
  items = [],
  setItems,
  obsidianConnected = false,
  obsidianFolders = [],
  onSaveArchiveToObsidian,
}) {
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'libro' | 'pelicula' | 'videojuego'
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('recent'); // 'recent' | 'score'
  const [searchQuery, setSearchQuery] = useState('');

  const [showAddForm, setShowAddForm] = useState(false);
  const [form, setForm] = useState({
    title: '',
    type: 'pelicula',
    status: 'completed',
    completedDate: getTodayISO(),
    score: '85',
  });

  // Journal / Reflection Drawer Modal
  const [selectedId, setSelectedId] = useState(null);
  const [includeScore, setIncludeScore] = useState(true);
  const [includeQuote, setIncludeQuote] = useState(true);
  const [customTag, setCustomTag] = useState('');
  const [obsidianFolder, setObsidianFolder] = useState('04-Archivo');
  const [actionFeedback, setActionFeedback] = useState(null);
  const [savingObsidian, setSavingObsidian] = useState(false);

  const selectedItem = useMemo(
    () => (items || []).find((it) => it.id === selectedId) || null,
    [items, selectedId]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = (items || []).filter((it) => {
      if (typeFilter !== 'all' && it.type !== typeFilter) return false;
      if (statusFilter !== 'all' && it.status !== statusFilter) return false;
      if (
        q &&
        !it.title.toLowerCase().includes(q) &&
        !(it.review || '').toLowerCase().includes(q) &&
        !(it.quote || '').toLowerCase().includes(q) &&
        !(it.tags || []).some((t) => t.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });

    if (sortBy === 'score') {
      return [...list].sort((a, b) => {
        const sa = Number(a.score) || -1;
        const sb = Number(b.score) || -1;
        if (sb !== sa) return sb - sa;
        return (b.completedDate || '').localeCompare(a.completedDate || '');
      });
    }

    return [...list].sort((a, b) =>
      (b.completedDate || b.updatedAt || '').localeCompare(
        a.completedDate || a.updatedAt || ''
      )
    );
  }, [items, typeFilter, statusFilter, sortBy, searchQuery]);

  const folderOptions = useMemo(() => {
    const base = ['04-Archivo', ...(obsidianFolders || [])];
    return Array.from(new Set(base.filter(Boolean)));
  }, [obsidianFolders]);

  const handleAddItem = (e) => {
    e.preventDefault();
    const title = form.title.trim();
    if (!title) return;
    const rawScore = Number.parseInt(String(form.score || ''), 10);
    const score =
      Number.isFinite(rawScore) && rawScore >= 1
        ? Math.min(100, Math.max(1, rawScore))
        : null;

    const newItem = {
      id: createId('cult'),
      title,
      type: MEDIA_TYPES[form.type] ? form.type : 'pelicula',
      status: MEDIA_STATUSES[form.status] ? form.status : 'completed',
      completedDate:
        form.status === 'completed' ? form.completedDate || getTodayISO() : '',
      score,
      review: '',
      quote: '',
      tags: [],
      updatedAt: getTodayISO(),
    };

    setItems((prev) => [newItem, ...(prev || [])]);
    setForm({
      title: '',
      type: form.type,
      status: 'completed',
      completedDate: getTodayISO(),
      score: '',
    });
    setShowAddForm(false);
    setSelectedId(newItem.id);
    setActionFeedback(null);
  };

  const updateItem = (id, patch) => {
    setItems((prev) =>
      (prev || []).map((it) =>
        it.id === id ? { ...it, ...patch, updatedAt: getTodayISO() } : it
      )
    );
  };

  const handleDeleteItem = (id) => {
    setItems((prev) => (prev || []).filter((it) => it.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const handleToggleTag = (item, tag) => {
    const normalized = tag.startsWith('#') ? tag : `#${tag}`;
    const cur = item.tags || [];
    const exists = cur.includes(normalized);
    updateItem(item.id, {
      tags: exists ? cur.filter((t) => t !== normalized) : [...cur, normalized],
    });
  };

  const handleAddCustomTag = (item) => {
    const clean = customTag.trim().replace(/\s+/g, '-');
    if (!clean) return;
    const normalized = clean.startsWith('#') ? clean : `#${clean}`;
    const cur = item.tags || [];
    if (!cur.includes(normalized)) {
      updateItem(item.id, { tags: [...cur, normalized] });
    }
    setCustomTag('');
  };

  const handleCopyAndOpenPlatform = async (item) => {
    const typeMeta = MEDIA_TYPES[item.type] || MEDIA_TYPES.pelicula;
    const formatted = buildPlatformReviewText(item, {
      includeScore,
      includeQuote,
    });
    const copied = await copyTextToClipboard(formatted);
    const url = typeMeta.buildSearchUrl(item.title);
    window.open(url, '_blank', 'noopener,noreferrer');
    setActionFeedback({
      type: 'success',
      text: copied
        ? `Reflexión copiada al portapapeles · Abriendo ${typeMeta.platformName}.`
        : `Abriendo ${typeMeta.platformName} (copiá el texto manualmente si tu navegador bloqueó el portapapeles).`,
    });
  };

  const handleSaveToObsidian = async (item) => {
    const markdown = buildCultureObsidianMarkdown(item);
    const safeTitle = sanitizeNoteFilename(item.title || 'Reflexion');
    const filename = `${safeTitle}.md`;

    if (obsidianConnected && onSaveArchiveToObsidian) {
      setSavingObsidian(true);
      setActionFeedback(null);
      try {
        const cleanFolder = obsidianFolder.trim().replace(/^\/+|\/+$/g, '');
        const relativePath = cleanFolder
          ? `${cleanFolder}/${filename}`
          : filename;
        await onSaveArchiveToObsidian({
          path: relativePath,
          markdown,
          title: item.title,
        });
        setActionFeedback({
          type: 'success',
          text: `Guardado en Obsidian como "${relativePath}".`,
        });
      } catch (err) {
        setActionFeedback({
          type: 'error',
          text: err?.message || 'Error al guardar en Obsidian.',
        });
      } finally {
        setSavingObsidian(false);
      }
      return;
    }

    downloadFile(filename, markdown, 'text/markdown;charset=utf-8');
    setActionFeedback({
      type: 'success',
      text: `Descargado "${filename}" listo para tu Vault de Obsidian.`,
    });
  };

  const previewFormStars = scoreToHalfStars(form.score);

  return (
    <div className="space-y-4">
      {/* Controls Bar: Type Filters + Sort + Search + Add */}
      <div className="surface-card p-4 space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          {/* Type filter pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTypeFilter('all')}
              className={`rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer ${
                typeFilter === 'all'
                  ? 'border-white/30 bg-white text-black font-medium'
                  : 'border-[#22222A] bg-[#08080A] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Todos ({items.length})
            </button>
            {Object.values(MEDIA_TYPES).map((t) => {
              const Icon = TYPE_ICONS[t.id] || BookMarked;
              const count = items.filter((it) => it.type === t.id).length;
              const active = typeFilter === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTypeFilter(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer ${
                    active
                      ? `${t.badgeClass} font-medium`
                      : 'border-[#22222A] bg-[#08080A] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span>{t.label}</span>
                  <span className="mono-num text-[11px] opacity-70">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
          >
            {showAddForm ? (
              <>
                <X className="h-3.5 w-3.5" />
                <span>Cerrar</span>
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                <span>Nuevo ítem</span>
              </>
            )}
          </button>
        </div>

        {/* Second row: Search + Status + Ranking Sort */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pt-1 border-t border-[#16161C]">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar título, cita o #tag..."
              className="w-full rounded-xl border border-[#202028] bg-[#070709] pl-8 pr-3 py-1.5 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar por estado"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-[#202028] bg-[#070709] px-2.5 py-1.5 text-xs text-zinc-300 outline-none cursor-pointer"
            >
              <option value="all">Todos los estados</option>
              {Object.values(MEDIA_STATUSES).map((st) => (
                <option key={st.id} value={st.id}>
                  {st.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                setSortBy((s) => (s === 'score' ? 'recent' : 'score'))
              }
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                sortBy === 'score'
                  ? 'border-amber-500/35 bg-amber-500/12 text-amber-200 font-medium'
                  : 'border-[#202028] bg-[#070709] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <ArrowDownWideNarrow className="h-3.5 w-3.5" />
              <span>
                {sortBy === 'score'
                  ? 'Ranking: Mejor puntuados (1-100)'
                  : 'Ordenar: Mejor puntuados (1-100)'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Add Item Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddItem}
          className="surface-card p-4 space-y-3"
        >
          <div className="flex flex-wrap gap-1.5">
            {Object.values(MEDIA_TYPES).map((t) => {
              const Icon = TYPE_ICONS[t.id] || BookMarked;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, type: t.id }))}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                    form.type === t.id
                      ? `${t.badgeClass} font-medium`
                      : 'border-[#22222A] bg-[#08080A] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.singular}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <input
              type="text"
              required
              placeholder="Título (ej. Dune: Part Two, Hollow Knight, Crimen y castigo)"
              value={form.title}
              onChange={(e) =>
                setForm((p) => ({ ...p, title: e.target.value }))
              }
              className="sm:col-span-5 rounded-xl border border-[#222228] bg-[#070709] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
            />
            <select
              value={form.status}
              onChange={(e) =>
                setForm((p) => ({ ...p, status: e.target.value }))
              }
              className="sm:col-span-2 rounded-xl border border-[#222228] bg-[#070709] px-2.5 py-2 text-xs text-zinc-200 outline-none"
            >
              {Object.values(MEDIA_STATUSES).map((st) => (
                <option key={st.id} value={st.id}>
                  {st.label}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={form.completedDate}
              onChange={(e) =>
                setForm((p) => ({ ...p, completedDate: e.target.value }))
              }
              title="Fecha de finalización"
              className="mono-num sm:col-span-2 rounded-xl border border-[#222228] bg-[#070709] px-2.5 py-2 text-xs text-zinc-200 outline-none"
            />
            <div className="relative sm:col-span-1">
              <input
                type="number"
                min="1"
                max="100"
                inputMode="numeric"
                placeholder="1-100"
                value={form.score}
                onChange={(e) =>
                  setForm((p) => ({ ...p, score: e.target.value }))
                }
                className="mono-num w-full rounded-xl border border-[#222228] bg-[#070709] px-2.5 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
              />
            </div>
            <button
              type="submit"
              className="sm:col-span-2 rounded-xl bg-white px-3 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
            >
              Guardar
            </button>
          </div>

          {previewFormStars !== null && (
            <p className="text-[11px] text-zinc-500">
              Equivalencia automática:{' '}
              <span className="mono-num text-amber-300">
                {formatStarsText(previewFormStars)} ({formatStarsNumeric(previewFormStars)})
              </span>
            </p>
          )}
        </form>
      )}

      {/* Items List / Ranking */}
      {filteredItems.length === 0 ? (
        <div className="surface-card p-8 text-center text-xs text-zinc-500">
          No hay ítems en el archivo que coincidan con este filtro.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {filteredItems.map((item, idx) => {
            const typeMeta = MEDIA_TYPES[item.type] || MEDIA_TYPES.pelicula;
            const statusMeta =
              MEDIA_STATUSES[item.status] || MEDIA_STATUSES.completed;
            const Icon = TYPE_ICONS[item.type] || BookMarked;
            const stars = scoreToHalfStars(item.score);
            const hasJournal = Boolean(
              item.review?.trim() || item.quote?.trim()
            );

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedId(item.id);
                  setActionFeedback(null);
                }}
                className="surface-card group p-4 text-left flex items-start justify-between gap-3 hover:border-[#2C2C38] hover:bg-[#101014] transition-colors cursor-pointer"
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {sortBy === 'score' && Number(item.score) >= 1 && (
                      <span className="mono-num rounded-md border border-[#2C2C36] bg-[#14141A] px-1.5 py-0.5 text-[10px] font-semibold text-zinc-200">
                        #{idx + 1}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium ${typeMeta.badgeClass}`}
                    >
                      <Icon className="h-2.5 w-2.5" />
                      {typeMeta.singular}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] ${statusMeta.badgeClass}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>

                  <p className="text-sm font-medium text-zinc-100 group-hover:text-white truncate">
                    {item.title}
                  </p>

                  {item.review?.trim() ? (
                    <p className="text-xs text-zinc-500 line-clamp-2 leading-relaxed">
                      {item.review}
                    </p>
                  ) : (
                    <p className="text-[11px] text-zinc-600 italic">
                      Tocá para abrir el Journal y escribir tu reflexión...
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-zinc-500">
                    {item.completedDate && (
                      <span className="mono-num inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatShortDate(item.completedDate)}
                      </span>
                    )}
                    {hasJournal && (
                      <span className="inline-flex items-center gap-1 text-zinc-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        Journal
                      </span>
                    )}
                    {(item.tags || []).slice(0, 2).map((tg) => (
                      <span key={tg} className="text-zinc-500">
                        {tg}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Right: 1-100 Mono Score + Star Equivalence */}
                <div className="shrink-0 text-right flex flex-col items-end justify-between self-stretch">
                  {Number(item.score) >= 1 ? (
                    <div className="rounded-xl border border-[#22222A] bg-[#08080A] px-2.5 py-1.5 text-center min-w-[62px]">
                      <p className="mono-num text-lg font-semibold text-white leading-none">
                        {Math.round(Number(item.score))}
                      </p>
                      <p className="mono-num text-[10px] text-amber-300 mt-1 leading-none">
                        {formatStarsNumeric(stars)}
                      </p>
                    </div>
                  ) : (
                    <span className="mono-num rounded-xl border border-[#1E1E26] bg-[#08080A] px-2.5 py-2 text-xs text-zinc-600">
                      —
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Journal / Reflection Modal */}
      {selectedItem &&
        (() => {
          const typeMeta =
            MEDIA_TYPES[selectedItem.type] || MEDIA_TYPES.pelicula;
          const stars = scoreToHalfStars(selectedItem.score);
          const TypeIcon = TYPE_ICONS[selectedItem.type] || BookMarked;

          return (
            <div
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
              onClick={() => setSelectedId(null)}
            >
              <div
                className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-[#24242E] bg-[#0C0C0E] overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Modal Header */}
                <div className="flex items-start justify-between gap-3 border-b border-[#1A1C22] px-5 py-4 bg-[#101218]">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium ${typeMeta.badgeClass}`}
                      >
                        <TypeIcon className="h-3 w-3" />
                        {typeMeta.singular}
                      </span>
                      <span className="text-xs text-zinc-500">
                        Journal / Reflexión
                      </span>
                    </div>
                    <input
                      type="text"
                      value={selectedItem.title}
                      onChange={(e) =>
                        updateItem(selectedItem.id, { title: e.target.value })
                      }
                      className="font-title w-full bg-transparent text-xl text-white outline-none border-b border-transparent focus:border-[#2C2C36]"
                    />
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(selectedItem.id)}
                      title="Eliminar del archivo"
                      className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      aria-label="Cerrar journal"
                      className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Modal Scroll Body */}
                <div className="flex-1 overflow-y-auto p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-4">
                  {/* Metadata Strip: Type, Status, Date, Score 1-100 + Stars */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-xl border border-[#1C1E26] bg-[#08090C] p-3">
                    <div>
                      <label className="block text-[10px] text-zinc-500 mb-1">
                        Tipo
                      </label>
                      <select
                        value={selectedItem.type}
                        onChange={(e) =>
                          updateItem(selectedItem.id, { type: e.target.value })
                        }
                        className="w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-zinc-200 outline-none"
                      >
                        {Object.values(MEDIA_TYPES).map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.singular}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] text-zinc-500 mb-1">
                        Estado
                      </label>
                      <select
                        value={selectedItem.status}
                        onChange={(e) =>
                          updateItem(selectedItem.id, {
                            status: e.target.value,
                            completedDate:
                              e.target.value === 'completed' &&
                              !selectedItem.completedDate
                                ? getTodayISO()
                                : selectedItem.completedDate,
                          })
                        }
                        className="w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-zinc-200 outline-none"
                      >
                        {Object.values(MEDIA_STATUSES).map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] text-zinc-500 mb-1">
                        Finalizado
                      </label>
                      <input
                        type="date"
                        value={selectedItem.completedDate || ''}
                        onChange={(e) =>
                          updateItem(selectedItem.id, {
                            completedDate: e.target.value,
                          })
                        }
                        className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-zinc-200 outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] text-zinc-500 mb-1">
                        Puntaje (1-100)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="1"
                          max="100"
                          inputMode="numeric"
                          placeholder="—"
                          value={selectedItem.score ?? ''}
                          onChange={(e) => {
                            const v = e.target.value;
                            if (v === '') {
                              updateItem(selectedItem.id, { score: null });
                              return;
                            }
                            const n = Number.parseInt(v, 10);
                            if (Number.isFinite(n)) {
                              updateItem(selectedItem.id, {
                                score: Math.max(1, Math.min(100, n)),
                              });
                            }
                          }}
                          className="mono-num w-16 rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-white outline-none"
                        />
                        {stars !== null && (
                          <span
                            title={`${formatStarsText(stars)} (${stars}/5)`}
                            className="mono-num inline-flex items-center gap-0.5 text-[11px] text-amber-300 whitespace-nowrap"
                          >
                            <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
                            {Number.isInteger(stars)
                              ? stars
                              : String(stars).replace('.', ',')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Full Review */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-300">
                      Reseña / Reflexión
                    </label>
                    <textarea
                      rows={5}
                      value={selectedItem.review || ''}
                      onChange={(e) =>
                        updateItem(selectedItem.id, { review: e.target.value })
                      }
                      placeholder="Escribí tu reseña completa, sensaciones, dirección, mecánicas o ideas clave..."
                      className="w-full resize-none rounded-xl border border-[#22222A] bg-[#070709] p-3 text-base sm:text-xs text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-zinc-500 leading-relaxed"
                    />
                  </div>

                  {/* Highlighted Quote */}
                  <div className="space-y-1.5">
                    <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                      <Quote className="h-3.5 w-3.5 text-zinc-500" />
                      <span>Frase o cita destacada</span>
                    </label>
                    <input
                      type="text"
                      value={selectedItem.quote || ''}
                      onChange={(e) =>
                        updateItem(selectedItem.id, { quote: e.target.value })
                      }
                      placeholder="Una línea o diálogo memorable..."
                      className="w-full rounded-xl border border-[#22222A] bg-[#070709] px-3 py-2 text-base sm:text-xs text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-zinc-500 italic"
                    />
                  </div>

                  {/* Quick Tags */}
                  <div className="space-y-2">
                    <label className="flex items-center gap-1.5 text-xs text-zinc-400">
                      <Hash className="h-3.5 w-3.5 text-zinc-500" />
                      <span>Etiquetas rápidas</span>
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {Array.from(
                        new Set([
                          ...QUICK_JOURNAL_TAGS,
                          ...(selectedItem.tags || []),
                        ])
                      ).map((tg) => {
                        const active = (selectedItem.tags || []).includes(tg);
                        return (
                          <button
                            key={tg}
                            type="button"
                            onClick={() => handleToggleTag(selectedItem, tg)}
                            className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                              active
                                ? 'border-white/35 bg-white text-black font-medium'
                                : 'border-[#22222A] bg-[#08080A] text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            {tg}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex gap-2 max-w-xs">
                      <input
                        type="text"
                        value={customTag}
                        onChange={(e) => setCustomTag(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomTag(selectedItem);
                          }
                        }}
                        placeholder="Agregar #etiqueta propia..."
                        className="flex-1 rounded-xl border border-[#202028] bg-[#070709] px-3 py-1.5 text-base sm:text-xs text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddCustomTag(selectedItem)}
                        className="rounded-xl border border-[#24242E] bg-[#121216] px-3 py-1.5 text-xs text-zinc-300 hover:text-white cursor-pointer"
                      >
                        Sumar
                      </button>
                    </div>
                  </div>

                  {/* Copy options & Platform Bridge */}
                  <div className="rounded-2xl border border-[#1E1E26] bg-[#08080A] p-4 space-y-3">
                    <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includeScore}
                          onChange={(e) => setIncludeScore(e.target.checked)}
                          className="accent-white rounded"
                        />
                        <span>Incluir puntaje 1-100 al copiar</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includeQuote}
                          onChange={(e) => setIncludeQuote(e.target.checked)}
                          className="accent-white rounded"
                        />
                        <span>Incluir cita</span>
                      </label>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <button
                        type="button"
                        onClick={() => handleCopyAndOpenPlatform(selectedItem)}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-medium text-black hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>{typeMeta.actionLabel}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>

                      <div className="flex items-center gap-2">
                        {obsidianConnected && (
                          <select
                            aria-label="Carpeta en Obsidian"
                            value={obsidianFolder}
                            onChange={(e) => setObsidianFolder(e.target.value)}
                            className="rounded-xl border border-[#24242E] bg-[#101014] px-2 py-2 text-[11px] text-zinc-300 outline-none"
                          >
                            <option value="">Raíz Vault</option>
                            {folderOptions.map((f) => (
                              <option key={f} value={f}>
                                {f}
                              </option>
                            ))}
                          </select>
                        )}
                        <button
                          type="button"
                          disabled={savingObsidian}
                          onClick={() => handleSaveToObsidian(selectedItem)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#24242E] bg-[#121216] px-3 py-2 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white disabled:opacity-50 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5 text-violet-400" />
                          <span>
                            {savingObsidian
                              ? 'Guardando...'
                              : 'Guardar en Obsidian (.md)'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {actionFeedback && (
                      <p
                        className={`flex items-center gap-1.5 text-xs ${
                          actionFeedback.type === 'error'
                            ? 'text-rose-300'
                            : 'text-emerald-300'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5 shrink-0" />
                        <span>{actionFeedback.text}</span>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
}
