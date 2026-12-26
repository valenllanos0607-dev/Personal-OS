import { useMemo, useState } from 'react';
import { Check, Flame, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  createId,
  getCurrentMonthDays,
  getCurrentWeekDays,
  getHabitStreak,
  getTodayISO,
} from '../utils/storage.js';

const MAX_HABITS = 5;

const VIEWS = [
  { id: 'diaria', label: 'Diaria' },
  { id: 'semanal', label: 'Semanal' },
  { id: 'mensual', label: 'Mensual' },
];

export default function HabitsModule({ habits, setHabits, embedded = false }) {
  const [view, setView] = useState('diaria');
  const [isEditingList, setIsEditingList] = useState(false);
  const [newHabitName, setNewHabitName] = useState('');

  const todayISO = getTodayISO();
  const weekDays = useMemo(() => getCurrentWeekDays(), []);
  const monthInfo = useMemo(() => getCurrentMonthDays(), []);

  const toggleHabitDate = (habitId, dateISO) => {
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== habitId) return h;
        const exists = h.completedDates.includes(dateISO);
        return {
          ...h,
          completedDates: exists
            ? h.completedDates.filter((d) => d !== dateISO)
            : [...h.completedDates, dateISO],
        };
      })
    );
  };

  const handleAddHabit = (e) => {
    e.preventDefault();
    const trimmed = newHabitName.trim();
    if (!trimmed || habits.length >= MAX_HABITS) return;
    setHabits((prev) => [
      ...prev,
      { id: createId('hab'), name: trimmed, completedDates: [] },
    ]);
    setNewHabitName('');
  };

  const handleRenameHabit = (id, name) => {
    setHabits((prev) => prev.map((h) => (h.id === id ? { ...h, name } : h)));
  };

  const handleDeleteHabit = (id) => {
    setHabits((prev) => prev.filter((h) => h.id !== id));
  };

  const completedTodayCount = habits.filter((h) =>
    h.completedDates.includes(todayISO)
  ).length;

  // Monthly heatmap stats
  const monthlyStats = useMemo(() => {
    const totalHabits = habits.length || 1;
    let totalChecks = 0;
    let activeDays = 0;

    const cells = monthInfo.days.map((d) => {
      const doneCount = habits.filter((h) =>
        h.completedDates.includes(d.iso)
      ).length;
      const ratio = doneCount / totalHabits;
      if (d.iso <= todayISO) {
        totalChecks += doneCount;
        activeDays += 1;
      }
      return { ...d, doneCount, ratio };
    });

    const consistency =
      activeDays > 0 && habits.length > 0
        ? Math.round((totalChecks / (activeDays * habits.length)) * 100)
        : 0;

    return { cells, totalChecks, consistency };
  }, [habits, monthInfo, todayISO]);

  const getHeatmapShade = (ratio, isFuture) => {
    if (isFuture) return 'bg-[#08080A] border-[#141418] text-zinc-700';
    if (ratio === 0) return 'bg-[#121216] border-[#1C1C22] text-zinc-500';
    if (ratio <= 0.25) return 'bg-[#26262E] border-[#32323C] text-zinc-300';
    if (ratio <= 0.5) return 'bg-[#52525E] border-[#646472] text-zinc-100';
    if (ratio < 1) return 'bg-[#A1A1AA] border-[#B4B4BC] text-black';
    return 'bg-white border-white text-black font-semibold';
  };

  return (
    <div className="space-y-5">
      {/* Header / Compact bar when embedded inside Foco */}
      {embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex items-center rounded-xl border border-[#1C1C20] bg-[#0C0C0E] p-1">
            {VIEWS.map((v) => {
              const active = view === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setView(v.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1D1D24] text-white font-medium'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  {v.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setIsEditingList((v) => !v)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs transition-colors cursor-pointer ${
              isEditingList
                ? 'border-white bg-white text-black font-medium'
                : 'border-[#1C1C20] bg-[#0C0C0E] text-zinc-300 hover:border-[#2C2C34] hover:text-white'
            }`}
          >
            {isEditingList ? (
              <>
                <X className="h-3.5 w-3.5" />
                <span>Listo</span>
              </>
            ) : (
              <>
                <Pencil className="h-3.5 w-3.5" />
                <span>Editar ({habits.length}/{MAX_HABITS})</span>
              </>
            )}
          </button>
        </div>
      ) : (
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              Hábitos
            </h1>
            <p className="text-sm text-zinc-500 mt-0.5">
              Hasta {MAX_HABITS} hábitos esenciales ·{' '}
              <span className="mono-num text-zinc-300">
                {completedTodayCount}/{habits.length}
              </span>{' '}
              completados hoy
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsEditingList((v) => !v)}
            className={`flex items-center gap-1.5 self-start sm:self-auto rounded-xl border px-3 py-2 text-xs transition-colors cursor-pointer ${
              isEditingList
                ? 'border-white bg-white text-black font-medium'
                : 'border-[#1C1C20] bg-[#0C0C0E] text-zinc-300 hover:border-[#2C2C34] hover:text-white'
            }`}
          >
            {isEditingList ? (
              <>
                <X className="h-3.5 w-3.5" />
                <span>Listo</span>
              </>
            ) : (
              <>
                <Pencil className="h-3.5 w-3.5" />
                <span>Editar hábitos ({habits.length}/{MAX_HABITS})</span>
              </>
            )}
          </button>
        </header>
      )}

      {/* Edit habits drawer */}
      {isEditingList && (
        <section className="surface-card p-4 space-y-3">
          <p className="text-xs text-zinc-400">
            Renombrá, eliminá o agregá hasta {MAX_HABITS} hábitos fijos.
          </p>
          <div className="space-y-2">
            {habits.map((h) => (
              <div key={h.id} className="flex items-center gap-2">
                <input
                  type="text"
                  value={h.name}
                  onChange={(e) => handleRenameHabit(h.id, e.target.value)}
                  className="flex-1 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-sm text-white outline-none focus:border-zinc-500"
                />
                <button
                  type="button"
                  onClick={() => handleDeleteHabit(h.id)}
                  className="rounded-xl border border-[#222228] bg-[#060608] p-2.5 text-zinc-500 hover:text-rose-400 cursor-pointer"
                  aria-label="Eliminar hábito"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          {habits.length < MAX_HABITS && (
            <form onSubmit={handleAddHabit} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                placeholder="Nuevo hábito (ej. Meditar 10 min)"
                value={newHabitName}
                onChange={(e) => setNewHabitName(e.target.value)}
                className="flex-1 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
              />
              <button
                type="submit"
                className="flex items-center gap-1 rounded-xl bg-white px-3.5 py-2 text-sm font-medium text-black hover:opacity-90 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Agregar
              </button>
            </form>
          )}
        </section>
      )}

      {/* View switcher (standalone only) */}
      {!embedded && (
        <div className="border-b border-[#1C1C20]">
          <div className="flex items-center gap-6">
            {VIEWS.map((v) => {
              const active = view === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setView(v.id)}
                  className={`relative pb-3 text-sm transition-colors cursor-pointer ${
                    active
                      ? 'text-white font-medium'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  {v.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-white" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* View 1: Diaria */}
      {view === 'diaria' && (
        <div className="space-y-3">
          {habits.map((habit) => {
            const doneToday = habit.completedDates.includes(todayISO);
            const streak = getHabitStreak(habit.completedDates, todayISO);

            return (
              <button
                key={habit.id}
                type="button"
                onClick={() => toggleHabitDate(habit.id, todayISO)}
                className={`surface-card w-full p-4 flex items-center justify-between gap-4 text-left transition-all active:scale-[0.995] cursor-pointer ${
                  doneToday
                    ? 'border-[#2E2E38] bg-[#111115]'
                    : 'hover:border-[#26262E]'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                      doneToday
                        ? 'border-white bg-white text-black'
                        : 'border-zinc-700 bg-[#060608] text-transparent'
                    }`}
                  >
                    <Check className="h-4 w-4" strokeWidth={2.6} />
                  </div>
                  <div className="min-w-0">
                    <p
                      className={`truncate text-sm font-medium ${
                        doneToday ? 'text-white' : 'text-zinc-200'
                      }`}
                    >
                      {habit.name}
                    </p>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      {doneToday ? 'Completado hoy' : 'Tocá para marcar hoy'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 rounded-full border border-[#222228] bg-[#08080A] px-2.5 py-1 shrink-0">
                  <Flame
                    className={`h-3.5 w-3.5 ${
                      streak >= 3
                        ? 'text-amber-400'
                        : streak > 0
                        ? 'text-zinc-300'
                        : 'text-zinc-600'
                    }`}
                  />
                  <span className="mono-num text-xs text-zinc-200">
                    {streak} {streak === 1 ? 'día' : 'días'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* View 2: Semanal (L-D grid) */}
      {view === 'semanal' && (
        <section className="surface-card p-4 sm:p-5 overflow-x-auto">
          <div className="min-w-[460px] space-y-3">
            {/* Header row */}
            <div className="grid grid-cols-[1fr_repeat(7,40px)] items-center gap-2 pb-2 border-b border-[#19191E]">
              <span className="text-xs text-zinc-500">Hábito</span>
              {weekDays.map((d) => (
                <div
                  key={d.iso}
                  className={`flex flex-col items-center justify-center rounded-lg py-1 ${
                    d.isToday ? 'bg-[#18181E] text-white' : 'text-zinc-500'
                  }`}
                >
                  <span className="text-[11px] font-medium">{d.label}</span>
                  <span className="mono-num text-[10px] opacity-75">
                    {d.dayNum}
                  </span>
                </div>
              ))}
            </div>

            {/* Rows */}
            <div className="divide-y divide-[#151519]">
              {habits.map((habit) => (
                <div
                  key={habit.id}
                  className="grid grid-cols-[1fr_repeat(7,40px)] items-center gap-2 py-3"
                >
                  <span className="truncate pr-2 text-sm text-zinc-200">
                    {habit.name}
                  </span>
                  {weekDays.map((d) => {
                    const done = habit.completedDates.includes(d.iso);
                    return (
                      <div key={d.iso} className="flex justify-center">
                        <button
                          type="button"
                          onClick={() => toggleHabitDate(habit.id, d.iso)}
                          aria-label={`${habit.name} - ${d.iso}`}
                          className={`flex h-8 w-8 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                            done
                              ? 'border-white bg-white text-black'
                              : 'border-[#222228] bg-[#08080A] text-transparent hover:border-zinc-600'
                          }`}
                        >
                          <Check className="h-4 w-4" strokeWidth={2.5} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* View 3: Mensual (Monochrome heatmap) */}
      {view === 'mensual' && (
        <section className="surface-card p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-medium text-zinc-100">
                {monthInfo.monthName}
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Mapa de calor monocromático de cumplimiento diario
              </p>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <p className="text-[11px] text-zinc-500">Consistencia</p>
                <p className="mono-num text-sm font-semibold text-white">
                  {monthlyStats.consistency}%
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-zinc-500">Checks del mes</p>
                <p className="mono-num text-sm font-semibold text-white">
                  {monthlyStats.totalChecks}
                </p>
              </div>
            </div>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-2 text-center">
            {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((label) => (
              <span key={label} className="text-[11px] text-zinc-500 pb-1">
                {label}
              </span>
            ))}

            {Array.from({ length: monthInfo.leadingBlanks }).map((_, i) => (
              <div key={`blank-${i}`} />
            ))}

            {monthlyStats.cells.map((cell) => {
              const isFuture = cell.iso > todayISO;
              return (
                <div
                  key={cell.iso}
                  title={`${cell.iso}: ${cell.doneCount}/${habits.length} hábitos`}
                  className={`aspect-square rounded-xl border flex flex-col items-center justify-center transition-colors ${getHeatmapShade(
                    cell.ratio,
                    isFuture
                  )} ${cell.isToday ? 'ring-1 ring-white/70 ring-offset-2 ring-offset-[#0C0C0E]' : ''}`}
                >
                  <span className="mono-num text-xs">{cell.day}</span>
                </div>
              );
            })}
          </div>

          {/* Monochrome scale legend */}
          <div className="flex items-center justify-end gap-2 pt-1 text-[11px] text-zinc-500">
            <span>Menos</span>
            <span className="h-3 w-3 rounded-sm bg-[#121216] border border-[#1C1C22]" />
            <span className="h-3 w-3 rounded-sm bg-[#26262E]" />
            <span className="h-3 w-3 rounded-sm bg-[#52525E]" />
            <span className="h-3 w-3 rounded-sm bg-[#A1A1AA]" />
            <span className="h-3 w-3 rounded-sm bg-white" />
            <span>Más</span>
          </div>
        </section>
      )}
    </div>
  );
}
