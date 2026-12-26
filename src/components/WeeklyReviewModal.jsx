import { useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Flame,
  FolderOpen,
  Moon,
  Sparkles,
  Timer,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  buildWeeklyReviewMarkdown,
  computeWeeklyReviewMetrics,
} from '../utils/weeklyReview.js';
import {
  createId,
  downloadFile,
  formatARS,
  formatShortDate,
} from '../utils/storage.js';

export default function WeeklyReviewModal({
  isOpen,
  onClose,
  workPulse,
  nowMs,
  finance,
  habits,
  trainingLogs,
  nightJournal = {},
  obsidianConnected = false,
  obsidianFolders = [],
  onSaveToObsidian,
  weeklyReviews = [],
  setWeeklyReviews,
}) {
  const [workedWell, setWorkedWell] = useState('');
  const [nextWeekAdjust, setNextWeekAdjust] = useState('');
  const [targetFolder, setTargetFolder] = useState('00-Revisiones');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [showHistory, setShowHistory] = useState(false);

  const isSunday = new Date().getDay() === 0;

  const metrics = useMemo(
    () =>
      computeWeeklyReviewMetrics({
        workPulse,
        nowMs,
        finance,
        habits,
        trainingLogs,
        nightJournal,
      }),
    [workPulse, nowMs, finance, habits, trainingLogs, nightJournal]
  );

  const folderOptions = useMemo(() => {
    const base = ['00-Revisiones', ...(obsidianFolders || [])];
    return Array.from(new Set(base.filter(Boolean)));
  }, [obsidianFolders]);

  if (!isOpen) return null;

  const fmtDec = (n) => String(n).replace('.', ',');
  const fileName = `Revisión Semanal - ${metrics.endISO}.md`;

  const persistLocalHistory = (markdown, savedToObsidian = false) => {
    const entry = {
      id: createId('rev'),
      date: metrics.endISO,
      periodLabel: metrics.periodLabel,
      workedWell: workedWell.trim(),
      nextWeekAdjust: nextWeekAdjust.trim(),
      metricsSummary: {
        workHours: metrics.focus.workHours,
        distHours: metrics.focus.distHours,
        weekSpentARS: metrics.finance.weekSpentARS,
        habitsPct: metrics.habits.pct,
        trainingHours: metrics.training.hours,
        acuteLoad: metrics.training.acuteLoad,
      },
      savedToObsidian,
      markdown,
    };
    setWeeklyReviews?.((prev) => [
      entry,
      ...(prev || []).filter((r) => r.date !== metrics.endISO),
    ]);
  };

  const handleDownloadMd = () => {
    const markdown = buildWeeklyReviewMarkdown({
      metrics,
      workedWell,
      nextWeekAdjust,
    });
    downloadFile(fileName, markdown, 'text/markdown;charset=utf-8');
    persistLocalHistory(markdown, false);
    setFeedback({
      type: 'success',
      text: `Exportado "${fileName}" y guardado en tu historial local.`,
    });
  };

  const handlePrimarySave = async () => {
    const markdown = buildWeeklyReviewMarkdown({
      metrics,
      workedWell,
      nextWeekAdjust,
    });

    if (obsidianConnected && onSaveToObsidian) {
      setSaving(true);
      setFeedback(null);
      try {
        const cleanFolder = targetFolder.trim().replace(/^\/+|\/+$/g, '');
        const relativePath = cleanFolder
          ? `${cleanFolder}/${fileName}`
          : fileName;
        await onSaveToObsidian({
          path: relativePath,
          markdown,
          dateISO: metrics.endISO,
        });
        persistLocalHistory(markdown, true);
        setFeedback({
          type: 'success',
          text: `Guardado en Obsidian como "${relativePath}".`,
        });
      } catch (err) {
        setFeedback({
          type: 'error',
          text:
            err?.message ||
            'No se pudo guardar en Obsidian. Podés descargar el archivo .md.',
        });
      } finally {
        setSaving(false);
      }
      return;
    }

    handleDownloadMd();
  };

  const handleDeleteReview = (reviewId) => {
    setWeeklyReviews?.((prev) => (prev || []).filter((r) => r.id !== reviewId));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-[#24242E] bg-[#0C0C0E] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#1A1C22] px-5 py-4 bg-[#101218]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] ${
                  isSunday
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                    : 'border-[#262630] bg-[#14141A] text-zinc-300'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                <span>{isSunday ? 'Ritual de domingo' : 'Revisión semanal'}</span>
              </span>
              <span className="mono-num text-xs text-zinc-500">
                {metrics.periodLabel}
              </span>
            </div>
            <h2 className="text-xl text-white mt-1.5 leading-tight">
              Resumen de los últimos 7 días
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar revisión semanal"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-5">
          {/* 4 Automatic Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Focus */}
            <div className="rounded-2xl border border-[#1C1C22] bg-[#08080A] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                  <Timer className="h-3.5 w-3.5 text-emerald-400" />
                  Foco (WorkPulse)
                </span>
                <span className="mono-num rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300">
                  {metrics.focus.focusRatioPct}% foco
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="mono-num text-xl font-semibold text-white">
                  {fmtDec(metrics.focus.workHours)} hs
                </span>
                <span className="text-xs text-zinc-500">trabajo</span>
              </div>
              <p className="text-[11px] text-zinc-500">
                vs.{' '}
                <span className="mono-num text-amber-300/90">
                  {fmtDec(metrics.focus.distHours)} hs
                </span>{' '}
                de distracción
              </p>
            </div>

            {/* Finance */}
            <div className="rounded-2xl border border-[#1C1C22] bg-[#08080A] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                  <Wallet className="h-3.5 w-3.5 text-sky-400" />
                  Finanzas (7d)
                </span>
                <span className="mono-num rounded-full border border-[#262630] bg-[#14141A] px-2 py-0.5 text-[10px] text-zinc-300">
                  {metrics.finance.budgetPct}% del mes
                </span>
              </div>
              <p className="mono-num text-xl font-semibold text-white">
                {formatARS(metrics.finance.weekSpentARS)}
              </p>
              <p className="text-[11px] text-zinc-500">
                <span className="mono-num text-zinc-300">
                  {metrics.finance.txCount}
                </span>{' '}
                {metrics.finance.txCount === 1 ? 'movimiento' : 'movimientos'}{' '}
                · presup.{' '}
                <span className="mono-num">
                  {formatARS(metrics.finance.monthlyBudget)}
                </span>
              </p>
            </div>

            {/* Habits */}
            <div className="rounded-2xl border border-[#1C1C22] bg-[#08080A] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                  <Flame className="h-3.5 w-3.5 text-amber-400" />
                  Hábitos
                </span>
                <span className="mono-num text-[11px] text-zinc-500">
                  {metrics.habits.completed}/{metrics.habits.possible} checks
                </span>
              </div>
              <p className="mono-num text-xl font-semibold text-white">
                {metrics.habits.pct}%
              </p>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#18181E]">
                <div
                  style={{ width: `${metrics.habits.pct}%` }}
                  className="h-full rounded-full bg-white transition-all"
                />
              </div>
            </div>

            {/* Training + sRPE */}
            <div className="rounded-2xl border border-[#1C1C22] bg-[#08080A] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                  <Activity className="h-3.5 w-3.5 text-rose-400" />
                  Entreno
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] truncate max-w-[165px] ${metrics.training.status.badgeClass}`}
                >
                  {metrics.training.status.label}
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="mono-num text-xl font-semibold text-white">
                  {fmtDec(metrics.training.hours)} hs
                </span>
                <span className="mono-num text-xs text-zinc-400">
                  · {metrics.training.sessions}{' '}
                  {metrics.training.sessions === 1 ? 'turno' : 'turnos'}
                </span>
              </div>
              <p className="text-[11px] text-zinc-500">
                Carga semanal:{' '}
                <span className="mono-num text-zinc-200 font-medium">
                  {metrics.training.acuteLoad.toLocaleString('es-AR')} sRPE
                </span>
              </p>
            </div>
          </div>

          {/* Night Journal ("Cierre del día") Automatic Weekly Summary */}
          {metrics.nightClosures.length > 0 && (
            <div className="rounded-2xl border border-[#1C1C24] bg-[#08080A] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                  <Moon className="h-3.5 w-3.5 text-indigo-400" />
                  Cierres del día de la semana ({metrics.nightClosures.length})
                </span>
                <span className="text-[11px] text-zinc-500">
                  De tu bitácora nocturna
                </span>
              </div>

              <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                {metrics.nightClosures.map((entry) => (
                  <div
                    key={entry.date}
                    className="rounded-xl border border-[#17171D] bg-[#0C0C0E] px-3 py-2 text-xs space-y-0.5"
                  >
                    <p className="mono-num text-[11px] font-medium text-zinc-400">
                      {formatShortDate(entry.date)}
                    </p>
                    {entry.good?.trim() && (
                      <p className="text-zinc-200">
                        <span className="text-zinc-500">Bueno:</span>{' '}
                        {entry.good}
                      </p>
                    )}
                    {entry.learning?.trim() && (
                      <p className="text-zinc-300">
                        <span className="text-zinc-500">Aprendizaje:</span>{' '}
                        {entry.learning}
                      </p>
                    )}
                    {entry.tomorrowFocus?.trim() && (
                      <p className="text-zinc-300">
                        <span className="text-zinc-500">Foco:</span>{' '}
                        {entry.tomorrowFocus}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2 Brief Reflection Prompts */}
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-200">
                ¿Qué funcionó esta semana?
              </label>
              <textarea
                rows={3}
                value={workedWell}
                onChange={(e) => setWorkedWell(e.target.value)}
                placeholder="Bloques de foco sin celular, buen ritmo de entreno, gastos controlados..."
                className="w-full resize-none rounded-xl border border-[#22222A] bg-[#070709] p-3 text-base sm:text-xs text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-zinc-500 leading-relaxed"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-200">
                ¿Qué ajusto la semana que viene?
              </label>
              <textarea
                rows={3}
                value={nextWeekAdjust}
                onChange={(e) => setNextWeekAdjust(e.target.value)}
                placeholder="Bajar volumen antes del sparring, sumar horas al parcial, recortar delivery..."
                className="w-full resize-none rounded-xl border border-[#22222A] bg-[#070709] p-3 text-base sm:text-xs text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-zinc-500 leading-relaxed"
              />
            </div>
          </div>

          {/* Obsidian folder picker if connected */}
          {obsidianConnected && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E1E26] bg-[#08080A] px-3.5 py-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 text-zinc-400">
                <FolderOpen className="h-3.5 w-3.5 text-violet-400" />
                Carpeta destino en Obsidian
              </span>
              <select
                value={targetFolder}
                onChange={(e) => setTargetFolder(e.target.value)}
                className="rounded-lg border border-[#262630] bg-[#101014] px-2.5 py-1 text-xs text-zinc-200 outline-none"
              >
                <option value="">(Raíz del Vault)</option>
                {folderOptions.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Feedback banner */}
          {feedback && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                feedback.type === 'success'
                  ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/25 bg-rose-500/10 text-rose-200'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="mono-num text-[11px] text-zinc-500 truncate max-w-[260px]">
              {fileName}
            </span>

            <div className="flex items-center gap-2">
              {obsidianConnected && (
                <button
                  type="button"
                  onClick={handleDownloadMd}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#24242E] bg-[#121216] px-3 py-2 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Descargar .md</span>
                </button>
              )}

              <button
                type="button"
                disabled={saving}
                onClick={handlePrimarySave}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-medium text-black hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
              >
                {obsidianConnected ? (
                  <>
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>
                      {saving ? 'Guardando...' : 'Guardar en Obsidian'}
                    </span>
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    <span>Guardar / Exportar .md</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Local History of Weekly Reviews */}
          {weeklyReviews.length > 0 && (
            <div className="pt-3 border-t border-[#1A1C22] space-y-2.5">
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                {showHistory ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
                <span>Historial local de revisiones ({weeklyReviews.length})</span>
              </button>

              {showHistory && (
                <div className="space-y-2">
                  {weeklyReviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="rounded-xl border border-[#1A1C22] bg-[#08080A] p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="mono-num font-medium text-zinc-200">
                            {formatShortDate(rev.date)}
                          </span>
                          <span className="text-[11px] text-zinc-500">
                            {rev.periodLabel}
                          </span>
                          {rev.savedToObsidian && (
                            <span className="rounded-full border border-violet-500/25 bg-violet-500/10 px-2 py-0.5 text-[10px] text-violet-300">
                              Obsidian
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              downloadFile(
                                `Revisión Semanal - ${rev.date}.md`,
                                rev.markdown,
                                'text/markdown;charset=utf-8'
                              )
                            }
                            title="Descargar .md"
                            className="rounded-lg p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteReview(rev.id)}
                            title="Eliminar del historial"
                            className="rounded-lg p-1 text-zinc-600 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      {rev.workedWell && (
                        <p className="text-[11px] text-zinc-400 line-clamp-2">
                          <span className="text-zinc-500">Funcionó:</span>{' '}
                          {rev.workedWell}
                        </p>
                      )}
                      {rev.nextWeekAdjust && (
                        <p className="text-[11px] text-zinc-400 line-clamp-2">
                          <span className="text-zinc-500">Ajustes:</span>{' '}
                          {rev.nextWeekAdjust}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
