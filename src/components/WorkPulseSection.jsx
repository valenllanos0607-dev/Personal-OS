import { useMemo, useState } from 'react';
import {
  AlignLeft,
  BarChart3,
  Briefcase,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  GraduationCap,
  StopCircle,
  Target,
  Timer,
  Trash2,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  capitalizeFirst,
  getTodayISO,
  offsetDaysISO,
  parseLocalISO,
  toLocalISO,
} from '../utils/storage.js';
import { getSortedActiveExams } from '../utils/exams.js';

export const WORKPULSE_STATES = {
  trabajo: {
    id: 'trabajo',
    label: 'Estoy trabajando',
    shortLabel: 'Trabajo',
    subtitle: 'Modo focus activo',
    icon: Briefcase,
    colorHex: '#10B981',
    textClass: 'text-emerald-400',
    dotClass: 'bg-emerald-400',
    activeCardClass:
      'border-emerald-500/45 bg-emerald-500/[0.08] ring-1 ring-emerald-500/20',
    iconBoxActive: 'bg-emerald-500/20 text-emerald-300',
    kpiBg: 'border-emerald-500/20 bg-emerald-500/[0.07]',
  },
  distraccion: {
    id: 'distraccion',
    label: 'Me estoy distrayendo',
    shortLabel: 'Distracción',
    subtitle: 'Redes sociales, distracciones...',
    icon: Zap,
    colorHex: '#F59E0B',
    textClass: 'text-amber-400',
    dotClass: 'bg-amber-400',
    activeCardClass:
      'border-amber-500/45 bg-amber-500/[0.08] ring-1 ring-amber-500/20',
    iconBoxActive: 'bg-amber-500/20 text-amber-300',
    kpiBg: 'border-amber-500/20 bg-amber-500/[0.07]',
  },
  descanso: {
    id: 'descanso',
    label: 'Descanso',
    shortLabel: 'Descanso',
    subtitle: 'Pausa, café, stretching...',
    icon: Coffee,
    colorHex: '#818CF8',
    textClass: 'text-indigo-400',
    dotClass: 'bg-indigo-400',
    activeCardClass:
      'border-indigo-500/45 bg-indigo-500/[0.08] ring-1 ring-indigo-500/20',
    iconBoxActive: 'bg-indigo-500/20 text-indigo-300',
    kpiBg: 'border-indigo-500/20 bg-indigo-500/[0.07]',
  },
};

const PULSE_TABS = [
  { id: 'focus', label: 'Focus', icon: Timer },
  { id: 'hoy', label: 'Hoy', icon: AlignLeft },
  { id: 'calendario', label: 'Calendario', icon: Calendar },
  { id: 'stats', label: 'Stats', icon: BarChart3 },
];

function formatHHMMSS(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return {
    hh: String(h).padStart(2, '0'),
    mm: String(m).padStart(2, '0'),
    ss: String(s).padStart(2, '0'),
  };
}

function formatHoursMin(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function formatClockRange(startMs, endMs) {
  const fmt = (ms) =>
    new Intl.DateTimeFormat('es-AR', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(ms));
  return `${fmt(startMs)} – ${fmt(endMs)}`;
}

function formatLongDateWithYear(iso) {
  const d = parseLocalISO(iso);
  return capitalizeFirst(
    new Intl.DateTimeFormat('es-AR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(d)
  );
}

function getFocusScoreColor(pct) {
  if (pct === null) return 'text-zinc-600';
  if (pct < 40) return 'text-rose-400';
  if (pct < 70) return 'text-amber-400';
  return 'text-emerald-400';
}

function getFocusScoreCellBg(pct) {
  if (pct === null) return 'border-transparent bg-transparent hover:bg-[#141418]';
  if (pct < 40) return 'border-rose-500/25 bg-rose-500/10 hover:bg-rose-500/15';
  if (pct < 70) return 'border-amber-500/25 bg-amber-500/10 hover:bg-amber-500/15';
  return 'border-emerald-500/25 bg-emerald-500/10 hover:bg-emerald-500/15';
}

export default function WorkPulseSection({
  workPulse,
  nowMs,
  onSwitchState,
  onStopAll,
  onDeleteLog,
  exams = [],
  selectedExamId = '',
  onSelectExam,
}) {
  const todayISO = getTodayISO();
  const [pulseTab, setPulseTab] = useState('focus');
  const [selectedDayISO, setSelectedDayISO] = useState(todayISO);
  const [calMonthOffset, setCalMonthOffset] = useState(0);

  const activeExams = useMemo(() => getSortedActiveExams(exams), [exams]);
  const examMap = useMemo(() => {
    const map = {};
    for (const ex of exams || []) map[ex.id] = ex;
    return map;
  }, [exams]);

  const active = workPulse?.active || null;
  const activeElapsedSec = active
    ? Math.max(0, Math.floor((nowMs - active.startedAt) / 1000))
    : 0;
  const clock = formatHHMMSS(activeElapsedSec);
  const activeMeta = active ? WORKPULSE_STATES[active.state] : null;
  const currentExamId =
    active?.state === 'trabajo'
      ? active.examId || ''
      : selectedExamId || '';
  const currentExam = currentExamId ? examMap[currentExamId] : null;

  // Combine saved logs + currently running session (for live stats/day totals)
  const effectiveLogs = useMemo(() => {
    const base = [...(workPulse?.logs || [])];
    if (active && activeElapsedSec > 0) {
      base.push({
        id: '__live__',
        state: active.state,
        examId: active.examId || null,
        date: toLocalISO(new Date(active.startedAt)),
        startedAt: active.startedAt,
        endedAt: nowMs,
        durationSec: activeElapsedSec,
        isLive: true,
      });
    }
    return base;
  }, [workPulse?.logs, active, activeElapsedSec, nowMs]);

  // Day totals helper
  const computeDayMetrics = (iso) => {
    const items = effectiveLogs.filter((l) => l.date === iso);
    let trabajo = 0;
    let distraccion = 0;
    let descanso = 0;
    for (const l of items) {
      if (l.state === 'trabajo') trabajo += l.durationSec;
      else if (l.state === 'distraccion') distraccion += l.durationSec;
      else if (l.state === 'descanso') descanso += l.durationSec;
    }
    const productiveDenom = trabajo + distraccion;
    const focusPct =
      productiveDenom > 0
        ? Math.round((trabajo / productiveDenom) * 100)
        : items.length > 0
        ? 0
        : null;
    return {
      items: items.sort((a, b) => b.startedAt - a.startedAt),
      trabajo,
      distraccion,
      descanso,
      total: trabajo + distraccion + descanso,
      focusPct,
    };
  };

  const dayView = useMemo(
    () => computeDayMetrics(selectedDayISO),
    [effectiveLogs, selectedDayISO]
  );

  // Calendar month data
  const calendarData = useMemo(() => {
    const now = new Date();
    const ref = new Date(now.getFullYear(), now.getMonth() + calMonthOffset, 1);
    const year = ref.getFullYear();
    const month = ref.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDow = new Date(year, month, 1).getDay();
    const leadingBlanks = firstDow === 0 ? 6 : firstDow - 1;

    const monthLabel = capitalizeFirst(
      new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(ref)
    );

    const cells = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toLocalISO(new Date(year, month, d));
      const metrics = computeDayMetrics(iso);
      cells.push({
        day: d,
        iso,
        isToday: iso === todayISO,
        focusPct: metrics.focusPct,
        hasActivity: metrics.total > 0,
      });
    }

    return { monthLabel, leadingBlanks, cells };
  }, [effectiveLogs, calMonthOffset, todayISO]);

  // 7-day & 30-day Stats
  const stats = useMemo(() => {
    const last7Days = [];
    let work7Sec = 0;
    let dist7Sec = 0;
    const focus7Values = [];

    for (let i = 6; i >= 0; i--) {
      const iso = offsetDaysISO(-i);
      const m = computeDayMetrics(iso);
      work7Sec += m.trabajo;
      dist7Sec += m.distraccion;
      if (m.focusPct !== null) focus7Values.push(m.focusPct);

      const shortDay = new Intl.DateTimeFormat('es-AR', {
        weekday: 'short',
      })
        .format(parseLocalISO(iso))
        .replace('.', '')
        .slice(0, 3);

      last7Days.push({
        iso,
        label: shortDay,
        focusPct: m.focusPct ?? 0,
        trabajoH: Number((m.trabajo / 3600).toFixed(2)),
        distraccionH: Number((m.distraccion / 3600).toFixed(2)),
        descansoH: Number((m.descanso / 3600).toFixed(2)),
      });
    }

    const focus30Values = [];
    for (let i = 29; i >= 0; i--) {
      const iso = offsetDaysISO(-i);
      const m = computeDayMetrics(iso);
      if (m.focusPct !== null) focus30Values.push(m.focusPct);
    }

    const avg7 =
      focus7Values.length > 0
        ? Math.round(
            focus7Values.reduce((s, v) => s + v, 0) / focus7Values.length
          )
        : 0;
    const avg30 =
      focus30Values.length > 0
        ? Math.round(
            focus30Values.reduce((s, v) => s + v, 0) / focus30Values.length
          )
        : 0;

    return {
      avg7,
      avg30,
      work7Sec,
      dist7Sec,
      last7Days,
    };
  }, [effectiveLogs]);

  const shiftSelectedDay = (delta) => {
    const cur = parseLocalISO(selectedDayISO);
    cur.setDate(cur.getDate() + delta);
    setSelectedDayISO(toLocalISO(cur));
  };

  return (
    <section className="surface-card overflow-hidden">
      {/* Top Bar inside Deep Work / WorkPulse */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#18181E] px-5 py-4">
        <div>
          <h2 className="text-lg text-white leading-tight">
            Deep work · WorkPulse
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Dividí tu tiempo en vivo entre enfoque, distracción y descanso
          </p>
        </div>

        {/* 4 WorkPulse Sub-Views */}
        <div className="inline-flex items-center rounded-xl border border-[#1E1E26] bg-[#070709] p-1 self-start sm:self-auto">
          {PULSE_TABS.map((t) => {
            const Icon = t.icon;
            const isSelected = pulseTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setPulseTab(t.id)}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#1A1A22] text-white font-medium'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* VIEW 1: FOCUS (Live Stopwatch + 3 State Buttons + Stop All) */}
      {pulseTab === 'focus' && (
        <div className="p-5 sm:p-6 space-y-6">
          {/* Status + Huge Stopwatch */}
          <div className="text-center space-y-2 py-2">
            <div className="inline-flex items-center gap-2 text-xs tracking-wider text-zinc-500">
              <span
                className={`h-2 w-2 rounded-full ${
                  activeMeta ? `${activeMeta.dotClass} animate-pulse` : 'bg-zinc-700'
                }`}
              />
              <span className={activeMeta ? activeMeta.textClass : 'text-zinc-500'}>
                {activeMeta ? activeMeta.shortLabel : 'Sin actividad'}
              </span>
            </div>

            <div className="mono-num flex items-baseline justify-center gap-1 select-none">
              <span
                className={`text-5xl sm:text-6xl font-semibold tracking-tight ${
                  activeMeta ? 'text-white' : 'text-zinc-600'
                }`}
              >
                {clock.hh}:{clock.mm}
              </span>
              <span
                className={`text-2xl sm:text-3xl font-medium ${
                  activeMeta ? activeMeta.textClass : 'text-zinc-700'
                }`}
              >
                :{clock.ss}
              </span>
            </div>

            {active?.state === 'trabajo' && currentExam && (
              <p className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] text-emerald-300">
                <GraduationCap className="h-3 w-3" />
                <span>Sumando a {currentExam.subject}</span>
              </p>
            )}
          </div>

          {/* Discreet Optional Exam / Subject Tag Selector */}
          {activeExams.length > 0 && onSelectExam && (
            <div className="mx-auto max-w-lg flex items-center justify-between gap-2.5 rounded-xl border border-[#1B1B22] bg-[#08080B] px-3.5 py-2">
              <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400 shrink-0">
                <GraduationCap className="h-3.5 w-3.5 text-zinc-500" />
                <span>Etiquetar foco</span>
              </span>
              <select
                aria-label="Materia o examen para WorkPulse"
                value={currentExamId}
                onChange={(e) => onSelectExam(e.target.value)}
                className="min-w-0 max-w-[230px] truncate rounded-lg border border-[#24242E] bg-[#101014] px-2.5 py-1 text-xs text-zinc-200 outline-none focus:border-zinc-500 cursor-pointer"
              >
                <option value="">Foco general (sin materia)</option>
                {activeExams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.subject} ({ex.type})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* 3 State Cards (WorkPulse workflow) */}
          <div className="mx-auto max-w-lg space-y-2.5">
            {Object.values(WORKPULSE_STATES).map((st) => {
              const Icon = st.icon;
              const isActive = active?.state === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onSwitchState(st.id)}
                  className={`w-full flex items-center justify-between gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition-all active:scale-[0.99] cursor-pointer ${
                    isActive
                      ? st.activeCardClass
                      : 'border-[#1E1E26] bg-[#101014] hover:border-[#2C2C38] hover:bg-[#14141A]'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                        isActive
                          ? st.iconBoxActive
                          : 'bg-[#191920] text-zinc-400'
                      }`}
                    >
                      <Icon className="h-5 w-5" strokeWidth={1.8} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-zinc-100">
                        {st.label}
                      </p>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        {st.subtitle}
                      </p>
                    </div>
                  </div>

                  {isActive && (
                    <span
                      className={`mono-num shrink-0 rounded-full border border-current/25 px-2.5 py-0.5 text-[11px] ${st.textClass}`}
                    >
                      Activo
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Stop All button */}
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={onStopAll}
              disabled={!active}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs text-zinc-400 hover:bg-[#14141A] hover:text-zinc-100 disabled:opacity-35 disabled:hover:bg-transparent transition-colors cursor-pointer"
            >
              <StopCircle className="h-4 w-4" />
              <span>Parar todo</span>
            </button>
          </div>
        </div>
      )}

      {/* VIEW 2: HOY (Vista del día) */}
      {pulseTab === 'hoy' && (
        <div className="p-5 space-y-5">
          {/* Date Switcher */}
          <div className="flex items-center justify-between rounded-2xl border border-[#1C1C22] bg-[#08080A] px-3 py-2.5">
            <button
              type="button"
              onClick={() => shiftSelectedDay(-1)}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-[#16161C] hover:text-white cursor-pointer"
              aria-label="Día anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="text-center">
              <p className="text-sm font-medium text-white">
                {selectedDayISO === todayISO
                  ? 'Hoy'
                  : selectedDayISO === offsetDaysISO(-1)
                  ? 'Ayer'
                  : selectedDayISO}
              </p>
              <p className="text-xs text-zinc-500">
                {formatLongDateWithYear(selectedDayISO)}
              </p>
            </div>

            <button
              type="button"
              onClick={() => shiftSelectedDay(1)}
              disabled={selectedDayISO >= todayISO}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-[#16161C] hover:text-white disabled:opacity-30 cursor-pointer"
              aria-label="Día siguiente"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* 3 Summary Cards */}
          <div className="grid grid-cols-3 gap-2.5">
            {Object.values(WORKPULSE_STATES).map((st) => {
              const Icon = st.icon;
              const secs =
                st.id === 'trabajo'
                  ? dayView.trabajo
                  : st.id === 'distraccion'
                  ? dayView.distraccion
                  : dayView.descanso;
              return (
                <div
                  key={st.id}
                  className="rounded-2xl border border-[#1C1C22] bg-[#08080A] p-3.5 text-center space-y-1.5"
                >
                  <Icon className={`h-4 w-4 mx-auto ${st.textClass}`} />
                  <p className={`mono-num text-base font-semibold ${st.textClass}`}>
                    {formatHoursMin(secs)}
                  </p>
                  <p className="text-[11px] text-zinc-500">{st.shortLabel}</p>
                </div>
              );
            })}
          </div>

          {/* Legend + Proportions Bar */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
              <div className="flex items-center gap-3.5">
                {Object.values(WORKPULSE_STATES).map((st) => (
                  <span key={st.id} className="inline-flex items-center gap-1.5">
                    <span className={`h-2 w-2 rounded-full ${st.dotClass}`} />
                    {st.shortLabel}
                  </span>
                ))}
              </div>
              {dayView.focusPct !== null && (
                <span className={`mono-num font-medium ${getFocusScoreColor(dayView.focusPct)}`}>
                  Enfoque {dayView.focusPct}%
                </span>
              )}
            </div>

            {dayView.total > 0 && (
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#18181E] gap-[2px]">
                {dayView.trabajo > 0 && (
                  <div
                    style={{ width: `${(dayView.trabajo / dayView.total) * 100}%` }}
                    className="bg-emerald-400"
                  />
                )}
                {dayView.distraccion > 0 && (
                  <div
                    style={{ width: `${(dayView.distraccion / dayView.total) * 100}%` }}
                    className="bg-amber-400"
                  />
                )}
                {dayView.descanso > 0 && (
                  <div
                    style={{ width: `${(dayView.descanso / dayView.total) * 100}%` }}
                    className="bg-indigo-400"
                  />
                )}
              </div>
            )}
          </div>

          {/* Activity Blocks Log */}
          {dayView.items.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Clock className="h-8 w-8 mx-auto text-zinc-700" />
              <p className="text-sm text-zinc-400">Sin actividad registrada</p>
              <p className="text-xs text-zinc-600">
                Pulsá un botón de estado en Focus para empezar
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#16161C] rounded-xl border border-[#1C1C22] bg-[#08080A] overflow-hidden">
              {dayView.items.map((item) => {
                const meta = WORKPULSE_STATES[item.state] || WORKPULSE_STATES.trabajo;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`h-2 w-2 rounded-full shrink-0 ${meta.dotClass}`} />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-zinc-200 flex flex-wrap items-center gap-1.5">
                          <span>{meta.shortLabel}</span>
                          {item.examId && examMap[item.examId] && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-[#262630] bg-[#14141A] px-1.5 py-0.5 text-[10px] font-normal text-zinc-300">
                              <GraduationCap className="h-2.5 w-2.5 text-sky-400" />
                              {examMap[item.examId].subject}
                            </span>
                          )}
                          {item.isLive && (
                            <span className="text-[10px] text-emerald-400">
                              · En curso
                            </span>
                          )}
                        </p>
                        <p className="mono-num text-[11px] text-zinc-500 mt-0.5">
                          {formatClockRange(item.startedAt, item.endedAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className={`mono-num text-xs font-medium ${meta.textClass}`}>
                        {formatHoursMin(item.durationSec)}
                      </span>
                      {!item.isLive && (
                        <button
                          type="button"
                          onClick={() => onDeleteLog(item.id)}
                          aria-label="Eliminar registro"
                          className="rounded-lg p-1 text-zinc-600 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: CALENDARIO (Historial de productividad) */}
      {pulseTab === 'calendario' && (
        <div className="p-5 space-y-5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setCalMonthOffset((m) => m - 1)}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-[#16161C] hover:text-white cursor-pointer"
              aria-label="Mes anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h3 className="text-base text-white">{calendarData.monthLabel}</h3>
            <button
              type="button"
              onClick={() => setCalMonthOffset((m) => Math.min(0, m + 1))}
              disabled={calMonthOffset >= 0}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-[#16161C] hover:text-white disabled:opacity-30 cursor-pointer"
              aria-label="Mes siguiente"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center">
            {['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'].map((d) => (
              <span key={d} className="text-[11px] text-zinc-500 pb-1">
                {d}
              </span>
            ))}

            {Array.from({ length: calendarData.leadingBlanks }).map((_, i) => (
              <div key={`b_${i}`} />
            ))}

            {calendarData.cells.map((cell) => (
              <button
                key={cell.iso}
                type="button"
                onClick={() => {
                  setSelectedDayISO(cell.iso);
                  setPulseTab('hoy');
                }}
                className={`aspect-square rounded-xl border flex flex-col items-center justify-center transition-colors cursor-pointer ${getFocusScoreCellBg(
                  cell.focusPct
                )} ${cell.isToday ? 'ring-1 ring-zinc-400' : ''}`}
              >
                <span className="mono-num text-xs text-zinc-300">
                  {cell.day}
                </span>
                {cell.focusPct !== null && (
                  <span
                    className={`mono-num text-[10px] leading-tight mt-0.5 ${getFocusScoreColor(
                      cell.focusPct
                    )}`}
                  >
                    {cell.focusPct}%
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-center gap-4 pt-2 border-t border-[#18181E] text-[11px] text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-400" />
              0–40%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              40–70%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              70–100%
            </span>
          </div>
        </div>
      )}

      {/* VIEW 4: STATS (Análisis de productividad) */}
      {pulseTab === 'stats' && (
        <div className="p-5 space-y-5">
          {/* 4 Tinted Metric Cards */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] p-4 space-y-1.5">
              <TrendingUp className="h-4 w-4 text-emerald-400" />
              <p className="mono-num text-2xl font-semibold text-emerald-400">
                {stats.avg7}%
              </p>
              <p className="text-xs text-zinc-400">Promedio 7 días</p>
            </div>

            <div className="rounded-2xl border border-indigo-500/20 bg-indigo-500/[0.06] p-4 space-y-1.5">
              <Target className="h-4 w-4 text-indigo-400" />
              <p className="mono-num text-2xl font-semibold text-indigo-400">
                {stats.avg30}%
              </p>
              <p className="text-xs text-zinc-400">Promedio 30 días</p>
            </div>

            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] p-4 space-y-1.5">
              <Clock className="h-4 w-4 text-emerald-400" />
              <p className="mono-num text-2xl font-semibold text-emerald-400">
                {formatHoursMin(stats.work7Sec)}
              </p>
              <p className="text-xs text-zinc-400">Trabajo (7d)</p>
            </div>

            <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.06] p-4 space-y-1.5">
              <Zap className="h-4 w-4 text-amber-400" />
              <p className="mono-num text-2xl font-semibold text-amber-400">
                {formatHoursMin(stats.dist7Sec)}
              </p>
              <p className="text-xs text-zinc-400">Distrac. (7d)</p>
            </div>
          </div>

          {/* Line Chart: Productividad últimos 7 días */}
          <div className="rounded-2xl border border-[#1C1C22] bg-[#08080A] p-4 space-y-3">
            <div>
              <h3 className="text-sm text-white">Productividad — últimos 7 días</h3>
              <p className="text-xs text-zinc-500">Porcentaje diario de enfoque</p>
            </div>
            <div className="h-[160px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={stats.last7Days}
                  margin={{ top: 8, right: 10, left: -18, bottom: 0 }}
                >
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#71717a', fontSize: 11 }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                    tick={{
                      fill: '#71717a',
                      fontSize: 11,
                      fontFamily: 'var(--font-mono)',
                    }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0C0C0E',
                      border: '1px solid #26262C',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                    formatter={(val) => [`${val}%`, 'Enfoque']}
                  />
                  <Line
                    type="monotone"
                    dataKey="focusPct"
                    stroke="#10B981"
                    strokeWidth={2}
                    dot={{ r: 3.5, fill: '#10B981', strokeWidth: 0 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Stacked Bar Chart: Distribución de tiempo */}
          <div className="rounded-2xl border border-[#1C1C22] bg-[#08080A] p-4 space-y-3">
            <div>
              <h3 className="text-sm text-white">Distribución de tiempo</h3>
              <p className="text-xs text-zinc-500">Últimos 7 días por tipo (horas)</p>
            </div>
            <div className="h-[165px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stats.last7Days}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#71717a', fontSize: 11 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}h`}
                    tick={{
                      fill: '#71717a',
                      fontSize: 11,
                      fontFamily: 'var(--font-mono)',
                    }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0C0C0E',
                      border: '1px solid #26262C',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                    formatter={(val, name) => [`${val}h`, name]}
                  />
                  <Bar
                    dataKey="trabajoH"
                    name="Trabajo"
                    stackId="a"
                    fill="#10B981"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="distraccionH"
                    name="Distracción"
                    stackId="a"
                    fill="#F59E0B"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="descansoH"
                    name="Descanso"
                    stackId="a"
                    fill="#818CF8"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="flex items-center justify-center gap-4 pt-1 border-t border-[#18181E] text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Trabajo
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                Distracción
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-indigo-400" />
                Descanso
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
