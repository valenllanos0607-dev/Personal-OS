import { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  EXAM_TYPES,
  formatDaysCountdown,
  formatHoursValue,
  getExamDaysRemaining,
  getExamStudiedHours,
  getSortedActiveExams,
} from '../utils/exams.js';
import {
  createId,
  formatShortDate,
  getTodayISO,
  offsetDaysISO,
} from '../utils/storage.js';

const EMPTY_FORM = () => ({
  subject: '',
  type: 'Parcial',
  date: offsetDaysISO(10),
  targetHours: '15',
});

export default function ExamsSection({
  exams = [],
  setExams,
  workPulse,
  nowMs,
  onStartStudyExam,
}) {
  const todayISO = getTodayISO();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showCompleted, setShowCompleted] = useState(false);

  const activeExams = useMemo(() => getSortedActiveExams(exams), [exams]);
  const completedExams = useMemo(
    () =>
      [...(exams || [])]
        .filter((e) => e.completed)
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [exams]
  );

  const handleOpenNew = () => {
    setEditingId(null);
    setForm(EMPTY_FORM());
    setShowForm((v) => !v);
  };

  const handleEdit = (exam) => {
    setEditingId(exam.id);
    setForm({
      subject: exam.subject || '',
      type: exam.type || 'Parcial',
      date: exam.date || todayISO,
      targetHours: String(exam.targetHours ?? 15),
    });
    setShowForm(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const subject = form.subject.trim();
    if (!subject) return;
    const targetHours = Math.max(
      1,
      Number.parseFloat(String(form.targetHours).replace(',', '.')) || 10
    );

    if (editingId) {
      setExams((prev) =>
        (prev || []).map((ex) =>
          ex.id === editingId
            ? {
                ...ex,
                subject,
                type: EXAM_TYPES[form.type] ? form.type : 'Parcial',
                date: form.date || todayISO,
                targetHours,
              }
            : ex
        )
      );
    } else {
      const nextExam = {
        id: createId('exam'),
        subject,
        type: EXAM_TYPES[form.type] ? form.type : 'Parcial',
        date: form.date || todayISO,
        targetHours,
        manualHours: 0,
        completed: false,
      };
      setExams((prev) => [...(prev || []), nextExam]);
    }

    setEditingId(null);
    setForm(EMPTY_FORM());
    setShowForm(false);
  };

  const handleToggleCompleted = (examId) => {
    setExams((prev) =>
      (prev || []).map((ex) =>
        ex.id === examId ? { ...ex, completed: !ex.completed } : ex
      )
    );
  };

  const handleDelete = (examId) => {
    setExams((prev) => (prev || []).filter((ex) => ex.id !== examId));
    if (editingId === examId) {
      setEditingId(null);
      setShowForm(false);
    }
  };

  return (
    <section className="surface-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#24242C] bg-[#121216] text-zinc-200">
            <GraduationCap className="h-4 w-4" strokeWidth={1.8} />
          </div>
          <div>
            <h2 className="text-lg text-zinc-100 leading-tight">
              Próximos exámenes
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Las horas de foco en WorkPulse se suman solas al progreso
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenNew}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-medium text-black hover:opacity-90 transition-opacity cursor-pointer"
        >
          {showForm ? (
            <>
              <X className="h-3.5 w-3.5" />
              <span>Cerrar</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              <span>Nuevo examen</span>
            </>
          )}
        </button>
      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-[#22222A] bg-[#08080A] p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {Object.values(EXAM_TYPES).map((t) => {
              const selected = form.type === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, type: t.id }))}
                  className={`rounded-lg border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                    selected
                      ? `${t.badgeClass} font-medium`
                      : 'border-[#22222A] bg-[#0C0C0E] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <input
              type="text"
              required
              placeholder="Materia (ej. Análisis Matemático II)"
              value={form.subject}
              onChange={(e) =>
                setForm((p) => ({ ...p, subject: e.target.value }))
              }
              className="sm:col-span-5 rounded-xl border border-[#222228] bg-[#0C0C0E] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
            />
            <input
              type="date"
              required
              value={form.date}
              onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
              className="mono-num sm:col-span-3 rounded-xl border border-[#222228] bg-[#0C0C0E] px-3 py-2 text-base sm:text-xs text-zinc-200 outline-none focus:border-zinc-500"
            />
            <div className="relative sm:col-span-2">
              <input
                type="number"
                min="1"
                step="0.5"
                inputMode="decimal"
                placeholder="15"
                value={form.targetHours}
                onChange={(e) =>
                  setForm((p) => ({ ...p, targetHours: e.target.value }))
                }
                className="mono-num w-full rounded-xl border border-[#222228] bg-[#0C0C0E] pl-3 pr-9 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
              />
              <span className="mono-num pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-zinc-500">
                hs
              </span>
            </div>
            <button
              type="submit"
              className="sm:col-span-2 rounded-xl bg-white px-3 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
            >
              {editingId ? 'Guardar' : 'Agregar'}
            </button>
          </div>
        </form>
      )}

      {/* Active Exams List */}
      {activeExams.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#22222A] bg-[#08080A] px-4 py-5 text-center space-y-1">
          <BookOpen className="h-5 w-5 mx-auto text-zinc-600" />
          <p className="text-xs text-zinc-400">
            No tenés parciales, finales ni entregas cargadas.
          </p>
          <p className="text-[11px] text-zinc-600">
            Agregá una fecha y etiquetá tus sesiones de WorkPulse para trackear
            tus horas reales.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {activeExams.map((exam) => {
            const typeMeta = EXAM_TYPES[exam.type] || EXAM_TYPES.Parcial;
            const daysLeft = getExamDaysRemaining(exam.date, todayISO);
            const studiedHours = getExamStudiedHours(exam, workPulse, nowMs);
            const targetHours = Math.max(1, Number(exam.targetHours) || 1);
            const pct = Math.min(
              100,
              Math.round((studiedHours / targetHours) * 100)
            );
            const isUrgent = daysLeft !== null && daysLeft >= 0 && daysLeft <= 4;
            const isActiveStudying =
              workPulse?.active?.state === 'trabajo' &&
              workPulse?.active?.examId === exam.id;

            return (
              <div
                key={exam.id}
                className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                  isActiveStudying
                    ? 'border-emerald-500/40 bg-emerald-500/[0.05]'
                    : 'border-[#1C1C22] bg-[#08080A]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${typeMeta.badgeClass}`}
                      >
                        {typeMeta.label}
                      </span>
                      <span className="mono-num text-[11px] text-zinc-500">
                        {formatShortDate(exam.date)}
                      </span>
                      {isActiveStudying && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          Estudiando
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-zinc-100 truncate">
                      {exam.subject}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {onStartStudyExam && (
                      <button
                        type="button"
                        onClick={() => onStartStudyExam(exam.id)}
                        title="Iniciar foco en WorkPulse para este examen"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#262630] bg-[#121216] px-2 py-1 text-[11px] text-zinc-200 hover:border-zinc-500 hover:text-white cursor-pointer"
                      >
                        <Play className="h-3 w-3" />
                        <span>Foco</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleEdit(exam)}
                      title="Editar examen"
                      className="rounded-lg p-1.5 text-zinc-500 hover:bg-[#14141A] hover:text-zinc-200 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleCompleted(exam.id)}
                      title="Marcar como rendido"
                      className="rounded-lg p-1.5 text-zinc-500 hover:bg-[#14141A] hover:text-emerald-400 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(exam.id)}
                      title="Eliminar"
                      className="rounded-lg p-1.5 text-zinc-600 hover:bg-[#14141A] hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Countdown + Hours Progress */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`mono-num ${
                        isUrgent
                          ? 'text-amber-300 font-medium'
                          : 'text-zinc-300'
                      }`}
                    >
                      {formatDaysCountdown(daysLeft)} ·{' '}
                      <span className="text-white font-medium">
                        {formatHoursValue(studiedHours)}
                      </span>{' '}
                      / {formatHoursValue(targetHours)} hs estudiadas
                    </span>
                    <span className="mono-num text-[11px] text-zinc-500">
                      {pct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#18181E]">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full rounded-full transition-all duration-300 ${
                        pct >= 100
                          ? 'bg-emerald-400'
                          : isUrgent
                          ? 'bg-amber-400'
                          : 'bg-white'
                      }`}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Completed exams toggle */}
      {completedExams.length > 0 && (
        <div className="pt-1 border-t border-[#16161C]">
          <button
            type="button"
            onClick={() => setShowCompleted((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300 cursor-pointer"
          >
            {showCompleted ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
            <span>Rendidos / entregados ({completedExams.length})</span>
          </button>

          {showCompleted && (
            <div className="mt-2.5 space-y-1.5">
              {completedExams.map((ex) => {
                const studied = getExamStudiedHours(ex, workPulse, nowMs);
                return (
                  <div
                    key={ex.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#17171D] bg-[#070709] px-3 py-2 text-xs text-zinc-500"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      <span className="line-through truncate">{ex.subject}</span>
                      <span className="mono-num text-[11px] text-zinc-600 shrink-0">
                        {formatHoursValue(studied)}/{ex.targetHours} hs
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleCompleted(ex.id)}
                        className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                      >
                        Reactivar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(ex.id)}
                        className="p-1 text-zinc-600 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
