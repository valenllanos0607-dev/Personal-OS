import { useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  CalendarCheck2,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Flame,
  GraduationCap,
  Moon,
  Pencil,
  Pin,
  Play,
  Plus,
  Radar,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import WorkPulseSection from './WorkPulseSection.jsx';
import {
  DEFAULT_TRAINING_TAXONOMY,
  formatSessionTag,
  getDaySessions,
} from '../data/trainingTaxonomy.js';
import {
  EXAM_TYPES,
  formatDaysCountdown,
  formatHoursValue,
  getExamDaysRemaining,
  getExamStudiedHours,
  getNearestExam,
} from '../utils/exams.js';
import {
  EVENT_CATEGORIES,
  buildGoogleCalendarUrl,
  formatEventCountdown,
  getSortedUpcomingEvents,
} from '../utils/calendarBridge.js';
import { getHabitIconMeta, getPendingStreakBreak } from '../utils/habitIcons.js';
import {
  createId,
  formatARS,
  formatFullDateAR,
  formatShortDate,
  getTodayISO,
} from '../utils/storage.js';

const DEFAULT_BLOCK_ORDER = [
  'exam',
  'radar',
  'mental_notes',
  'workpulse',
  'priorities',
  'summary',
  'night_journal',
];

const BLOCK_LABELS = {
  exam: 'Próximo examen',
  radar: 'Radar · Próximo evento',
  mental_notes: 'Notas mentales · Recordatorios rápidos',
  workpulse: 'Deep work · WorkPulse',
  priorities: 'Prioridades de hoy',
  summary: 'Resumen diario en tiempo real',
  night_journal: 'Bitácora nocturna · Cierre del día',
};

function formatMentalNoteTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = getTodayISO();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const dateISO = `${y}-${m}-${day}`;
  const hhmm = new Intl.DateTimeFormat('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
  if (dateISO === today) return `Hoy ${hhmm}`;
  return `${formatShortDate(dateISO)} · ${hhmm}`;
}

export default function HomeModule({
  home,
  setHome,
  workPulse,
  nowMs,
  onSwitchWorkState,
  onStopWorkPulse,
  onDeleteWorkLog,
  selectedExamId = '',
  onSelectWorkExam,
  onStartStudyExam,
  exams = [],
  radarEvents = [],
  nightJournal = {},
  setNightJournal,
  habits,
  onToggleHabitToday,
  trainingLogs,
  trainingTaxonomy = DEFAULT_TRAINING_TAXONOMY,
  finance,
  planning,
  onNavigate,
  onOpenWeeklyReview,
}) {
  const [editingHome, setEditingHome] = useState(false);
  const [nightOpen, setNightOpen] = useState(false);
  const [showPastClosures, setShowPastClosures] = useState(false);
  const [mentalNoteInput, setMentalNoteInput] = useState('');

  const todayISO = getTodayISO();
  const nowDate = new Date();
  const isSunday = nowDate.getDay() === 0;
  const isEvening = nowDate.getHours() >= 20;
  const todayFormatted = formatFullDateAR(nowDate);

  const homeTitle = home.title || 'Centro de control';
  const homeSubtitle = home.subtitle || '';
  const storedOrder =
    Array.isArray(home.blockOrder) && home.blockOrder.length > 0
      ? home.blockOrder
      : DEFAULT_BLOCK_ORDER;
  const topAutoBlocks = ['exam', 'radar', 'mental_notes'];
  const blockOrder = [
    ...topAutoBlocks.filter((id) => !storedOrder.includes(id)),
    ...storedOrder.filter((id) => DEFAULT_BLOCK_ORDER.includes(id)),
    ...DEFAULT_BLOCK_ORDER.filter(
      (id) => !topAutoBlocks.includes(id) && !storedOrder.includes(id)
    ),
  ];

  // Quick mental notes (scratchpad reminders synced via pos_home_v1)
  const mentalNotes = Array.isArray(home.mentalNotes) ? home.mentalNotes : [];
  const sortedMentalNotes = [...mentalNotes].sort((a, b) => {
    const doneDiff = (a.done ? 1 : 0) - (b.done ? 1 : 0);
    if (doneDiff !== 0) return doneDiff;
    const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });
  const activeMentalNotesCount = mentalNotes.filter((n) => !n.done).length;
  const doneMentalNotesCount = mentalNotes.length - activeMentalNotesCount;

  const handleAddMentalNote = (e) => {
    e.preventDefault();
    const text = mentalNoteInput.trim();
    if (!text) return;
    setHome((prev) => ({
      ...prev,
      mentalNotes: [
        {
          id: createId('mn'),
          text,
          done: false,
          pinned: false,
          createdAt: new Date().toISOString(),
        },
        ...(Array.isArray(prev.mentalNotes) ? prev.mentalNotes : []),
      ],
    }));
    setMentalNoteInput('');
  };

  const handleToggleMentalNote = (id) => {
    setHome((prev) => ({
      ...prev,
      mentalNotes: (prev.mentalNotes || []).map((n) =>
        n.id === id ? { ...n, done: !n.done } : n
      ),
    }));
  };

  const handlePinMentalNote = (id) => {
    setHome((prev) => ({
      ...prev,
      mentalNotes: (prev.mentalNotes || []).map((n) =>
        n.id === id ? { ...n, pinned: !n.pinned } : n
      ),
    }));
  };

  const handleDeleteMentalNote = (id) => {
    setHome((prev) => ({
      ...prev,
      mentalNotes: (prev.mentalNotes || []).filter((n) => n.id !== id),
    }));
  };

  const handleClearDoneMentalNotes = () => {
    setHome((prev) => ({
      ...prev,
      mentalNotes: (prev.mentalNotes || []).filter((n) => !n.done),
    }));
  };
  const hiddenBlocks = Array.isArray(home.hiddenBlocks) ? home.hiddenBlocks : [];
  const nearestExam = getNearestExam(exams, todayISO);
  const nearestEvent = getSortedUpcomingEvents(radarEvents, todayISO)[0] || null;

  const todayClosure = nightJournal?.[todayISO] || {
    date: todayISO,
    good: '',
    learning: '',
    tomorrowFocus: '',
  };
  const todayClosureCount = [
    todayClosure.good,
    todayClosure.learning,
    todayClosure.tomorrowFocus,
  ].filter((v) => String(v || '').trim()).length;

  const recentClosures = Object.values(nightJournal || {})
    .filter(
      (e) =>
        e &&
        e.date !== todayISO &&
        (e.good?.trim() || e.learning?.trim() || e.tomorrowFocus?.trim())
    )
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);

  const updateTodayClosure = (field, value) => {
    setNightJournal?.((prev) => {
      const cur = prev?.[todayISO] || {
        date: todayISO,
        good: '',
        learning: '',
        tomorrowFocus: '',
      };
      return {
        ...(prev || {}),
        [todayISO]: {
          ...cur,
          [field]: value,
          updatedAt: new Date().toISOString(),
        },
      };
    });
  };

  // Editable Home layout helpers
  const moveBlock = (blockId, direction) => {
    const idx = blockOrder.indexOf(blockId);
    if (idx === -1) return;
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= blockOrder.length) return;
    const nextOrder = [...blockOrder];
    const [removed] = nextOrder.splice(idx, 1);
    nextOrder.splice(nextIdx, 0, removed);
    setHome((prev) => ({ ...prev, blockOrder: nextOrder }));
  };

  const toggleBlockVisibility = (blockId) => {
    setHome((prev) => {
      const curHidden = Array.isArray(prev.hiddenBlocks)
        ? prev.hiddenBlocks
        : [];
      const exists = curHidden.includes(blockId);
      return {
        ...prev,
        hiddenBlocks: exists
          ? curHidden.filter((id) => id !== blockId)
          : [...curHidden, blockId],
      };
    });
  };

  // Priorities handlers
  const handleTogglePriority = (id) => {
    setHome((prev) => ({
      ...prev,
      prioritiesDate: todayISO,
      priorities: prev.priorities.map((p) =>
        p.id === id ? { ...p, done: !p.done } : p
      ),
    }));
  };

  const handleEditPriority = (id, text) => {
    setHome((prev) => ({
      ...prev,
      prioritiesDate: todayISO,
      priorities: prev.priorities.map((p) =>
        p.id === id ? { ...p, text } : p
      ),
    }));
  };

  const handleAddPriority = () => {
    setHome((prev) => ({
      ...prev,
      prioritiesDate: todayISO,
      priorities: [
        ...prev.priorities,
        { id: createId('p'), text: '', done: false },
      ],
    }));
  };

  const handleDeletePriority = (id) => {
    setHome((prev) => ({
      ...prev,
      priorities: prev.priorities.filter((p) => p.id !== id),
    }));
  };

  const prioritiesDone = home.priorities.filter(
    (p) => p.done && p.text.trim()
  ).length;

  // Live connected summary: Habits
  const habitsDoneToday = habits.filter((h) =>
    h.completedDates.includes(todayISO)
  ).length;

  // Live connected summary: Training
  const todayTraining = trainingLogs[todayISO] || null;
  const latestWeightEntry = Object.values(trainingLogs)
    .filter((l) => typeof l.weight === 'number')
    .sort((a, b) => b.date.localeCompare(a.date))[0];

  const todayActivities = getDaySessions(todayTraining).map((s) =>
    formatSessionTag(s, trainingTaxonomy)
  );

  // Live connected summary: Finance & Planning
  const spentTodayARS = finance.transactions
    .filter((tx) => tx.date === todayISO && tx.type !== 'income')
    .reduce(
      (sum, tx) =>
        sum +
        (tx.currency === 'USD'
          ? (Number(tx.amount) || 0) * (finance.usdRate || 1)
          : Number(tx.amount) || 0),
      0
    );

  const urgentPendingCount = planning.filter(
    (t) => t.quadrant === 'do' && !t.done
  ).length;

  const renderBlock = (blockId) => {
    if (!editingHome && hiddenBlocks.includes(blockId)) return null;
    const isHidden = hiddenBlocks.includes(blockId);

    const wrapEditable = (content) => {
      if (!editingHome) return content;
      const idx = blockOrder.indexOf(blockId);
      return (
        <div
          key={blockId}
          className={`space-y-2 rounded-2xl border border-dashed p-2.5 transition-opacity ${
            isHidden
              ? 'border-zinc-800 opacity-45'
              : 'border-[#2E2E3A] bg-[#060608]'
          }`}
        >
          <div className="flex items-center justify-between px-2 py-1">
            <span className="text-xs font-medium text-zinc-300">
              {BLOCK_LABELS[blockId]}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => moveBlock(blockId, -1)}
                className="rounded-lg border border-[#22222A] bg-[#101014] p-1 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
                aria-label="Subir bloque"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={idx === blockOrder.length - 1}
                onClick={() => moveBlock(blockId, 1)}
                className="rounded-lg border border-[#22222A] bg-[#101014] p-1 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
                aria-label="Bajar bloque"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => toggleBlockVisibility(blockId)}
                className="flex items-center gap-1 rounded-lg border border-[#22222A] bg-[#101014] px-2 py-1 text-[11px] text-zinc-300 hover:text-white cursor-pointer"
              >
                {isHidden ? (
                  <>
                    <Eye className="h-3 w-3" />
                    <span>Mostrar</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3 w-3" />
                    <span>Ocultar</span>
                  </>
                )}
              </button>
            </div>
          </div>
          {!isHidden && content}
        </div>
      );
    };

    if (blockId === 'exam') {
      if (!nearestExam && !editingHome) return null;
      const typeMeta = nearestExam
        ? EXAM_TYPES[nearestExam.type] || EXAM_TYPES.Parcial
        : EXAM_TYPES.Parcial;
      const daysLeft = nearestExam
        ? getExamDaysRemaining(nearestExam.date, todayISO)
        : null;
      const studiedHours = nearestExam
        ? getExamStudiedHours(nearestExam, workPulse, nowMs)
        : 0;
      const targetHours = nearestExam
        ? Math.max(1, Number(nearestExam.targetHours) || 1)
        : 1;
      const pct = Math.min(100, Math.round((studiedHours / targetHours) * 100));
      const isUrgent = daysLeft !== null && daysLeft >= 0 && daysLeft <= 4;

      return wrapEditable(
        nearestExam ? (
          <section
            key="exam"
            className="surface-card px-4 py-3.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#24242C] bg-[#121216] text-zinc-200">
                <GraduationCap className="h-4 w-4" strokeWidth={1.8} />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${typeMeta.badgeClass}`}
                  >
                    {typeMeta.label}
                  </span>
                  <p className="text-sm font-medium text-zinc-100 truncate">
                    {nearestExam.subject}
                  </p>
                  <span className="mono-num text-[11px] text-zinc-500">
                    · {formatShortDate(nearestExam.date)}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`mono-num text-xs shrink-0 ${
                      isUrgent ? 'text-amber-300 font-medium' : 'text-zinc-400'
                    }`}
                  >
                    {formatDaysCountdown(daysLeft)} ·{' '}
                    <span className="text-zinc-100 font-medium">
                      {formatHoursValue(studiedHours)}
                    </span>{' '}
                    / {formatHoursValue(targetHours)} hs estudiadas
                  </span>
                  <div className="hidden sm:block h-1.5 flex-1 max-w-[160px] overflow-hidden rounded-full bg-[#18181E]">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full rounded-full transition-all ${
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
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onStartStudyExam && (
                <button
                  type="button"
                  onClick={() => onStartStudyExam(nearestExam.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
                >
                  <Play className="h-3 w-3" />
                  <span>Estudiar</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('foco')}
                className="inline-flex items-center gap-1 rounded-xl border border-[#24242C] bg-[#101014] px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
              >
                <span>Ver todos</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>
        ) : (
          <section
            key="exam"
            className="surface-card px-4 py-3 text-xs text-zinc-500 flex items-center justify-between"
          >
            <span>Sin exámenes próximos cargados</span>
            <button
              type="button"
              onClick={() => onNavigate('foco')}
              className="text-zinc-300 hover:text-white underline underline-offset-2 cursor-pointer"
            >
              Cargar en Foco
            </button>
          </section>
        )
      );
    }

    if (blockId === 'radar') {
      if (!nearestEvent && !editingHome) return null;
      const cat = nearestEvent
        ? EVENT_CATEGORIES[nearestEvent.category] || EVENT_CATEGORIES.otro
        : EVENT_CATEGORIES.otro;

      return wrapEditable(
        nearestEvent ? (
          <section
            key="radar"
            className="surface-card px-4 py-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#24242C] bg-[#121216] text-zinc-200">
                <Radar className="h-4 w-4" strokeWidth={1.8} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${cat.badgeClass}`}
                  >
                    {cat.label}
                  </span>
                  <p className="text-sm font-medium text-zinc-100 truncate">
                    {nearestEvent.title}
                  </p>
                </div>
                <p className="mono-num text-xs text-zinc-400 mt-0.5">
                  {formatEventCountdown(nearestEvent, todayISO)} ·{' '}
                  <span className="text-zinc-500">
                    {formatShortDate(nearestEvent.date)}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <a
                href={buildGoogleCalendarUrl(nearestEvent)}
                target="_blank"
                rel="noopener noreferrer"
                title="Enviar a Google / Notion Calendar"
                className="inline-flex items-center gap-1 rounded-xl border border-[#24242C] bg-[#121216] px-2.5 py-1.5 text-xs text-zinc-200 hover:border-zinc-500 hover:text-white"
              >
                <CalendarPlus className="h-3.5 w-3.5 text-sky-400" />
                <span>Calendar</span>
              </a>
              <button
                type="button"
                onClick={() => onNavigate('foco')}
                className="inline-flex items-center gap-1 rounded-xl border border-[#24242C] bg-[#101014] px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
              >
                <span>Radar</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>
        ) : (
          <section
            key="radar"
            className="surface-card px-4 py-3 text-xs text-zinc-500 flex items-center justify-between"
          >
            <span>Sin eventos próximos en el Radar</span>
            <button
              type="button"
              onClick={() => onNavigate('foco')}
              className="text-zinc-300 hover:text-white underline underline-offset-2 cursor-pointer"
            >
              Agendar en Foco
            </button>
          </section>
        )
      );
    }

    if (blockId === 'mental_notes') {
      return wrapEditable(
        <section
          key="mental_notes"
          className="surface-card p-5 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-300">
                <StickyNote className="h-4 w-4" strokeWidth={1.85} />
              </div>
              <div>
                <h2 className="text-lg text-zinc-100 leading-tight">
                  Notas mentales
                </h2>
                <p className="text-xs text-zinc-500">
                  Anotá en 2 patadas para no olvidarte
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {activeMentalNotesCount > 0 && (
                <span className="mono-num rounded-full border border-[#24242A] bg-[#141418] px-2.5 py-0.5 text-[11px] text-zinc-300">
                  {activeMentalNotesCount}{' '}
                  {activeMentalNotesCount === 1 ? 'pendiente' : 'pendientes'}
                </span>
              )}
              {doneMentalNotesCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearDoneMentalNotes}
                  className="text-[11px] text-zinc-500 hover:text-zinc-200 underline underline-offset-2 cursor-pointer"
                >
                  Limpiar tachadas ({doneMentalNotesCount})
                </button>
              )}
            </div>
          </div>

          {/* 1-line ultra-fast capture bar */}
          <form
            onSubmit={handleAddMentalNote}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={mentalNoteInput}
              onChange={(e) => setMentalNoteInput(e.target.value)}
              placeholder="Ej. Dejé el buzo en el auto, descongelar comida, mandar mail..."
              className="flex-1 rounded-xl border border-[#222228] bg-[#060608] px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
            />
            <button
              type="submit"
              disabled={!mentalNoteInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2.5 text-xs font-medium text-black hover:opacity-90 disabled:opacity-35 transition-opacity cursor-pointer shrink-0"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
              <span>Anotar</span>
            </button>
          </form>

          {/* Compact scratchpad list */}
          {sortedMentalNotes.length > 0 && (
            <div className="divide-y divide-[#15151B] rounded-xl border border-[#19191E] bg-[#08080A] overflow-hidden">
              {sortedMentalNotes.map((note) => (
                <div
                  key={note.id}
                  className={`group flex items-center justify-between gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-[#101015] ${
                    note.done ? 'opacity-50' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleToggleMentalNote(note.id)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        note.done
                          ? 'border-white bg-white text-black'
                          : note.pinned
                          ? 'border-amber-400/50 bg-amber-500/10'
                          : 'border-zinc-700 bg-transparent hover:border-zinc-500'
                      }`}
                    >
                      {note.done && (
                        <Check className="h-3.5 w-3.5" strokeWidth={2.6} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm leading-snug break-words ${
                          note.done
                            ? 'line-through text-zinc-500'
                            : 'text-zinc-100'
                        }`}
                      >
                        {note.text}
                      </p>
                      {note.createdAt && (
                        <p className="mono-num text-[10px] text-zinc-600 mt-0.5">
                          {formatMentalNoteTime(note.createdAt)}
                        </p>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {!note.done && (
                      <button
                        type="button"
                        onClick={() => handlePinMentalNote(note.id)}
                        aria-label="Fijar nota"
                        title={note.pinned ? 'Quitar fijado' : 'Fijar arriba'}
                        className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                          note.pinned
                            ? 'text-amber-400 bg-amber-500/10'
                            : 'text-zinc-600 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:text-zinc-200'
                        }`}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteMentalNote(note.id)}
                      aria-label="Eliminar nota"
                      className="rounded-lg p-1.5 text-zinc-600 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      );
    }

    if (blockId === 'workpulse') {
      return wrapEditable(
        <WorkPulseSection
          key="wp"
          workPulse={workPulse}
          nowMs={nowMs}
          onSwitchState={onSwitchWorkState}
          onStopAll={onStopWorkPulse}
          onDeleteLog={onDeleteWorkLog}
          exams={exams}
          selectedExamId={selectedExamId}
          onSelectExam={onSelectWorkExam}
        />
      );
    }

    if (blockId === 'priorities') {
      return wrapEditable(
        <section
          key="priorities"
          className="surface-card p-5 flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg text-zinc-100">
                ¿Cuáles son tus prioridades de hoy?
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Tocá cualquier línea para editarla o sumá más objetivos
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="mono-num rounded-full border border-[#24242A] bg-[#141418] px-2.5 py-1 text-xs text-zinc-300">
                {prioritiesDone}/{home.priorities.length}
              </span>
              <button
                type="button"
                onClick={handleAddPriority}
                className="flex items-center gap-1 rounded-xl border border-[#24242A] bg-[#121216] px-2.5 py-1 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Agregar</span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {home.priorities.map((item, idx) => (
              <div
                key={item.id}
                className="group flex items-center gap-3 rounded-xl border border-[#19191E] bg-[#08080A] px-3.5 py-2.5 transition-colors focus-within:border-[#30303A]"
              >
                <button
                  type="button"
                  onClick={() => handleTogglePriority(item.id)}
                  aria-label={`Marcar prioridad ${idx + 1}`}
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                    item.done
                      ? 'border-white bg-white text-black'
                      : 'border-zinc-700 bg-transparent hover:border-zinc-500'
                  }`}
                >
                  {item.done && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                </button>
                <input
                  type="text"
                  value={item.text}
                  placeholder={`Prioridad ${idx + 1}...`}
                  onChange={(e) => handleEditPriority(item.id, e.target.value)}
                  className={`w-full bg-transparent text-base sm:text-sm outline-none placeholder:text-zinc-600 ${
                    item.done ? 'line-through text-zinc-500' : 'text-zinc-100'
                  }`}
                />
                {home.priorities.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeletePriority(item.id)}
                    aria-label="Eliminar prioridad"
                    className="rounded-lg p-1 text-zinc-600 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('finanzas')}
              className="flex items-center justify-between rounded-xl border border-[#19191E] bg-[#08080A] px-3.5 py-2.5 text-left hover:border-[#2A2A32] transition-colors cursor-pointer"
            >
              <div>
                <p className="text-[11px] text-zinc-500">Gastado hoy</p>
                <p className="mono-num text-sm font-medium text-zinc-100 mt-0.5">
                  {formatARS(spentTodayARS)}
                </p>
              </div>
              <ArrowUpRight className="h-4 w-4 text-zinc-600" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('foco', 'matriz')}
              className="flex items-center justify-between rounded-xl border border-[#19191E] bg-[#08080A] px-3.5 py-2.5 text-left hover:border-[#2A2A32] transition-colors cursor-pointer"
            >
              <div>
                <p className="text-[11px] text-zinc-500">Hacer ahora</p>
                <p className="mono-num text-sm font-medium text-zinc-100 mt-0.5">
                  {urgentPendingCount}{' '}
                  <span className="font-sans text-xs font-normal text-zinc-500">
                    {urgentPendingCount === 1 ? 'pendiente' : 'pendientes'}
                  </span>
                </p>
              </div>
              <ArrowUpRight className="h-4 w-4 text-zinc-600" />
            </button>
          </div>
        </section>
      );
    }

    if (blockId === 'summary') {
      return wrapEditable(
        <section key="summary" className="surface-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg text-zinc-100">
                Resumen diario en tiempo real
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Conectado con Hábitos y Entreno
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {/* Habits live card */}
            <div className="rounded-2xl border border-[#19191E] bg-[#08080A] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Flame className="h-4 w-4 text-amber-400" />
                  <span className="text-sm font-medium text-zinc-200">
                    Hábitos de hoy
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('foco', 'habitos')}
                  className="flex items-center gap-1 text-xs text-zinc-400 hover:text-white cursor-pointer"
                >
                  <span className="mono-num">
                    {habitsDoneToday}/{habits.length}
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {habits.map((h) => {
                  const done = h.completedDates.includes(todayISO);
                  const iconMeta = getHabitIconMeta(h);
                  const HabitIcon = iconMeta.icon;
                  const needsJustification = Boolean(
                    !done && getPendingStreakBreak(h, todayISO)
                  );
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() =>
                        needsJustification
                          ? onNavigate('foco', 'habitos')
                          : onToggleHabitToday(h.id)
                      }
                      title={
                        needsJustification
                          ? 'Tenés una racha perdida pendiente de justificación · tocá para justificar en Hábitos'
                          : undefined
                      }
                      className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                        done
                          ? 'border-white/30 bg-white text-black font-medium'
                          : needsJustification
                          ? 'border-amber-500/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/15'
                          : 'border-[#24242A] bg-[#0C0C0E] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {done ? (
                        <Check className="h-3 w-3" strokeWidth={2.6} />
                      ) : (
                        <HabitIcon
                          className={`h-3 w-3 ${
                            needsJustification ? 'text-amber-400' : iconMeta.accent
                          }`}
                          strokeWidth={2}
                        />
                      )}
                      <span>{h.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Training live card */}
            <button
              type="button"
              onClick={() => onNavigate('entreno')}
              className="rounded-2xl border border-[#19191E] bg-[#08080A] p-4 text-left space-y-3 hover:border-[#2A2A32] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-sky-400" />
                  <span className="text-sm font-medium text-zinc-200">
                    Entreno y nutrición
                  </span>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500" />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <p className="text-[11px] text-zinc-500">Peso actual</p>
                  <p className="mono-num text-base font-medium text-white mt-0.5">
                    {latestWeightEntry
                      ? `${String(latestWeightEntry.weight).replace('.', ',')} kg`
                      : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-500">Sesión hoy</p>
                  <p className="text-xs font-medium text-zinc-200 mt-1 truncate">
                    {todayActivities.length > 0
                      ? todayActivities.join(' · ')
                      : 'Sin registrar'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-500">Macros</p>
                  <p className="mt-1">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] ${
                        todayTraining?.macrosHit
                          ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                          : 'border-[#24242A] bg-[#141418] text-zinc-400'
                      }`}
                    >
                      {todayTraining?.macrosHit ? 'Cumplidos' : 'Pendiente'}
                    </span>
                  </p>
                </div>
              </div>
            </button>
          </div>
        </section>
      );
    }

    if (blockId === 'night_journal') {
      return wrapEditable(
        <section key="night_journal" className="surface-card overflow-hidden">
          <button
            type="button"
            onClick={() => setNightOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-[#101014] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
                  isEvening
                    ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300'
                    : 'border-[#22222A] bg-[#121216] text-zinc-400'
                }`}
              >
                <Moon className="h-4 w-4" strokeWidth={1.8} />
              </div>
              <div className="text-left min-w-0">
                <h2 className="text-base text-zinc-100 leading-tight">
                  Cierre del día
                </h2>
                <p className="text-[11px] text-zinc-500 mt-0.5 truncate">
                  Bitácora nocturna · 3 líneas rápidas conectadas al ritual del
                  domingo
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`mono-num rounded-full border px-2.5 py-0.5 text-[11px] ${
                  todayClosureCount === 3
                    ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                    : todayClosureCount > 0
                    ? 'border-indigo-500/25 bg-indigo-500/10 text-indigo-300'
                    : 'border-[#24242A] bg-[#141418] text-zinc-500'
                }`}
              >
                {todayClosureCount === 3
                  ? 'Completo 3/3'
                  : todayClosureCount > 0
                  ? `${todayClosureCount}/3`
                  : 'Pendiente'}
              </span>
              {nightOpen ? (
                <ChevronUp className="h-4 w-4 text-zinc-500" />
              ) : (
                <ChevronDown className="h-4 w-4 text-zinc-500" />
              )}
            </div>
          </button>

          {nightOpen && (
            <div className="border-t border-[#18181E] px-5 py-4 space-y-3">
              <div className="space-y-2.5">
                <div className="space-y-1">
                  <label className="block text-[11px] text-zinc-400">
                    1. Algo bueno de hoy
                  </label>
                  <input
                    type="text"
                    value={todayClosure.good || ''}
                    onChange={(e) => updateTodayClosure('good', e.target.value)}
                    placeholder="Un logro, charla, entreno o momento que sumó..."
                    className="w-full rounded-xl border border-[#202028] bg-[#070709] px-3.5 py-2 text-base sm:text-xs text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] text-zinc-400">
                    2. Un aprendizaje o ajuste
                  </label>
                  <input
                    type="text"
                    value={todayClosure.learning || ''}
                    onChange={(e) =>
                      updateTodayClosure('learning', e.target.value)
                    }
                    placeholder="Qué mejorar o evitar repetir mañana..."
                    className="w-full rounded-xl border border-[#202028] bg-[#070709] px-3.5 py-2 text-base sm:text-xs text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] text-zinc-400">
                    3. Foco principal para mañana
                  </label>
                  <input
                    type="text"
                    value={todayClosure.tomorrowFocus || ''}
                    onChange={(e) =>
                      updateTodayClosure('tomorrowFocus', e.target.value)
                    }
                    placeholder="La única cosa que hace que mañana sea un gran día..."
                    className="w-full rounded-xl border border-[#202028] bg-[#070709] px-3.5 py-2 text-base sm:text-xs text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                  />
                </div>
              </div>

              {recentClosures.length > 0 && (
                <div className="pt-2 border-t border-[#16161C]">
                  <button
                    type="button"
                    onClick={() => setShowPastClosures((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500 hover:text-zinc-300 cursor-pointer"
                  >
                    {showPastClosures ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                    <span>Cierres recientes ({recentClosures.length})</span>
                  </button>

                  {showPastClosures && (
                    <div className="mt-2 space-y-1.5">
                      {recentClosures.map((entry) => (
                        <div
                          key={entry.date}
                          className="rounded-xl border border-[#18181E] bg-[#070709] px-3 py-2 text-[11px] space-y-0.5"
                        >
                          <p className="mono-num text-zinc-400 font-medium">
                            {formatShortDate(entry.date)}
                          </p>
                          {entry.good?.trim() && (
                            <p className="text-zinc-300">
                              <span className="text-zinc-500">Bueno:</span>{' '}
                              {entry.good}
                            </p>
                          )}
                          {entry.learning?.trim() && (
                            <p className="text-zinc-300">
                              <span className="text-zinc-500">Ajuste:</span>{' '}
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
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      );
    }

    return null;
  };

  return (
    <div className="space-y-5">
      {/* Editable Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1 flex-1 min-w-0">
          <p className="text-xs text-zinc-500">{todayFormatted}</p>
          {editingHome ? (
            <div className="space-y-2 max-w-md pt-1">
              <input
                type="text"
                value={homeTitle}
                onChange={(e) =>
                  setHome((prev) => ({ ...prev, title: e.target.value }))
                }
                placeholder="Título de tu Home"
                className="font-title w-full rounded-xl border border-[#2C2C36] bg-[#0C0C0E] px-3 py-1.5 text-2xl text-white outline-none focus:border-zinc-400"
              />
              <input
                type="text"
                value={homeSubtitle}
                onChange={(e) =>
                  setHome((prev) => ({ ...prev, subtitle: e.target.value }))
                }
                placeholder="Subtítulo o lema opcional..."
                className="w-full rounded-xl border border-[#22222A] bg-[#0C0C0E] px-3 py-1.5 text-xs text-zinc-300 placeholder:text-zinc-600 outline-none focus:border-zinc-500"
              />
            </div>
          ) : (
            <>
              <h1 className="text-white">{homeTitle}</h1>
              {homeSubtitle && (
                <p className="text-xs text-zinc-400">{homeSubtitle}</p>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {onOpenWeeklyReview && (
            <button
              type="button"
              onClick={onOpenWeeklyReview}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs transition-colors cursor-pointer ${
                isSunday
                  ? 'border-amber-500/35 bg-amber-500/10 text-amber-200 hover:border-amber-400/55 hover:bg-amber-500/15'
                  : 'border-[#1C1C20] bg-[#0C0C0E] text-zinc-300 hover:border-[#2E2E38] hover:text-white'
              }`}
            >
              {isSunday && (
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
              )}
              <CalendarCheck2 className="h-3.5 w-3.5" />
              <span>{isSunday ? 'Ritual de domingo' : 'Revisión semanal'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setEditingHome((v) => !v)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs transition-colors cursor-pointer ${
              editingHome
                ? 'border-white bg-white text-black font-medium'
                : 'border-[#1C1C20] bg-[#0C0C0E] text-zinc-300 hover:border-[#2E2E38] hover:text-white'
            }`}
          >
            {editingHome ? (
              <>
                <X className="h-3.5 w-3.5" />
                <span>Listo</span>
              </>
            ) : (
              <>
                <Pencil className="h-3.5 w-3.5" />
                <span>Editar Home</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Ordered customizable blocks */}
      <div className="space-y-5">
        {blockOrder.map((blockId) => renderBlock(blockId))}
      </div>
    </div>
  );
}
