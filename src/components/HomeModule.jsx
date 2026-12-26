import {
  Activity,
  ArrowUpRight,
  Check,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Timer,
} from 'lucide-react';
import {
  DEFAULT_TRAINING_TAXONOMY,
  formatSessionTag,
  getDaySessions,
} from '../data/trainingTaxonomy.js';
import {
  formatARS,
  formatFullDateAR,
  getTodayISO,
} from '../utils/storage.js';

const PRESET_MINUTES = [15, 20, 45, 60];

function formatClock(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function HomeModule({
  home,
  setHome,
  timer,
  onSelectPreset,
  onToggleTimer,
  onResetTimer,
  habits,
  onToggleHabitToday,
  trainingLogs,
  trainingTaxonomy = DEFAULT_TRAINING_TAXONOMY,
  finance,
  planning,
  onNavigate,
}) {
  const todayISO = getTodayISO();
  const todayFormatted = formatFullDateAR(new Date());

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

  const prioritiesDone = home.priorities.filter((p) => p.done && p.text.trim()).length;

  // Timer progress
  const totalSec = timer.durationMinutes * 60;
  const elapsedPct =
    totalSec > 0 ? Math.min(100, ((totalSec - timer.remainingSeconds) / totalSec) * 100) : 0;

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
    .filter((tx) => tx.date === todayISO)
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

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-col gap-1">
        <p className="text-sm text-zinc-500">{todayFormatted}</p>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          Centro de control
        </h1>
      </header>

      {/* Main Grid: Priorities + Deep Work */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 3 Priorities of Today */}
        <section className="surface-card p-5 lg:col-span-7 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-zinc-100">
                ¿Cuáles son tus 3 prioridades de hoy?
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Tocá cualquier línea para editarla
              </p>
            </div>
            <span className="mono-num rounded-full border border-[#24242A] bg-[#141418] px-2.5 py-1 text-xs text-zinc-300">
              {prioritiesDone}/3
            </span>
          </div>

          <div className="space-y-2.5">
            {home.priorities.map((item, idx) => (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-xl border border-[#19191E] bg-[#08080A] px-3.5 py-2.5 transition-colors focus-within:border-[#30303A]"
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
              </div>
            ))}
          </div>

          {/* Mini quick stats bar */}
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

        {/* Deep Work Timer */}
        <section className="surface-card p-5 lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Timer className="h-4 w-4 text-zinc-400" />
              <h2 className="text-sm font-medium text-zinc-100">Deep work</h2>
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] border ${
                timer.isRunning
                  ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                  : timer.remainingSeconds === 0
                  ? 'border-sky-500/25 bg-sky-500/10 text-sky-300'
                  : 'border-[#24242A] bg-[#141418] text-zinc-400'
              }`}
            >
              {timer.isRunning
                ? 'En curso'
                : timer.remainingSeconds === 0
                ? 'Bloque completo'
                : 'En pausa'}
            </span>
          </div>

          {/* Preset pills */}
          <div className="grid grid-cols-4 gap-1.5">
            {PRESET_MINUTES.map((mins) => {
              const selected = timer.durationMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() => onSelectPreset(mins)}
                  className={`mono-num rounded-xl py-1.5 text-xs transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#1D1D24] text-white border border-[#32323D] font-medium'
                      : 'border border-[#1A1A20] bg-[#08080A] text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  {mins}m
                </button>
              );
            })}
          </div>

          {/* Clock Readout */}
          <div className="py-2 text-center">
            <p className="mono-num text-5xl font-medium tracking-tight text-white">
              {formatClock(timer.remainingSeconds)}
            </p>
            <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-[#1C1C22]">
              <div
                className="h-full rounded-full bg-white transition-all duration-500"
                style={{ width: `${elapsedPct}%` }}
              />
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleTimer}
              className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-sm font-medium text-black transition-opacity hover:opacity-90 active:scale-[0.99] cursor-pointer"
            >
              {timer.isRunning ? (
                <>
                  <Pause className="h-4 w-4" />
                  <span>Pausar</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  <span>
                    {timer.remainingSeconds === 0 ? 'Reiniciar' : 'Iniciar'}
                  </span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onResetTimer}
              aria-label="Reiniciar temporizador"
              className="flex items-center justify-center rounded-xl border border-[#24242A] bg-[#141418] p-2.5 text-zinc-300 hover:text-white hover:border-[#34343E] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </section>
      </div>

      {/* Real-time Daily Summary connected with Habits & Training */}
      <section className="surface-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-medium text-zinc-100">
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
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => onToggleHabitToday(h.id)}
                    className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                      done
                        ? 'border-white/30 bg-white text-black font-medium'
                        : 'border-[#24242A] bg-[#0C0C0E] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {done && <Check className="h-3 w-3" strokeWidth={2.6} />}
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
    </div>
  );
}
