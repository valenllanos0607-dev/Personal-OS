import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Flame,
  History,
  Pencil,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  HABIT_ICON_OPTIONS,
  QUICK_JUSTIFICATION_CHIPS,
  getHabitIconMeta,
  getPendingStreakBreak,
} from '../utils/habitIcons.js';
import {
  createId,
  formatShortDate,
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
  const [newHabitIcon, setNewHabitIcon] = useState('flame');
  const [iconPickerOpenFor, setIconPickerOpenFor] = useState(null); // habitId | '__new__' | null

  // Per-habit justification input drafts & focus highlight
  const [justificationDrafts, setJustificationDrafts] = useState({});
  const [highlightedHabitId, setHighlightedHabitId] = useState(null);
  const [showBreaksHistory, setShowBreaksHistory] = useState(false);
  const justificationInputRefs = useRef({});

  const todayISO = getTodayISO();
  const weekDays = useMemo(() => getCurrentWeekDays(), []);
  const monthInfo = useMemo(() => getCurrentMonthDays(), []);

  // Map each habit id -> pending broken streak requiring justification (or null)
  const pendingBreakByHabitId = useMemo(() => {
    const map = {};
    for (const h of habits) {
      map[h.id] = getPendingStreakBreak(h, todayISO);
    }
    return map;
  }, [habits, todayISO]);

  const pendingBreaksCount = useMemo(
    () => Object.values(pendingBreakByHabitId).filter(Boolean).length,
    [pendingBreakByHabitId]
  );

  const allJustifications = useMemo(() => {
    const rows = [];
    for (const h of habits) {
      for (const br of h.streakBreaks || []) {
        rows.push({
          ...br,
          habitId: h.id,
          habitName: h.name,
          habitIconMeta: getHabitIconMeta(h),
        });
      }
    }
    return rows.sort((a, b) =>
      String(b.brokenOnISO || b.createdAt || '').localeCompare(
        String(a.brokenOnISO || a.createdAt || '')
      )
    );
  }, [habits]);

  const toggleHabitDate = (habitId, dateISO) => {
    // Enforce justification before checking today when a broken streak is pending
    if (dateISO === todayISO) {
      const target = habits.find((h) => h.id === habitId);
      const alreadyDone = target?.completedDates?.includes(todayISO);
      const pending = pendingBreakByHabitId[habitId];
      if (!alreadyDone && pending) {
        setHighlightedHabitId(habitId);
        const inputEl = justificationInputRefs.current[habitId];
        if (inputEl) {
          inputEl.focus();
          inputEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        window.setTimeout(() => {
          setHighlightedHabitId((cur) => (cur === habitId ? null : cur));
        }, 2500);
        return;
      }
    }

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

  const handleSubmitJustification = (habitId, { alsoCompleteToday = false } = {}) => {
    const pending = pendingBreakByHabitId[habitId];
    const reason = String(justificationDrafts[habitId] || '').trim();
    if (!pending || reason.length < 3) {
      setHighlightedHabitId(habitId);
      justificationInputRefs.current[habitId]?.focus();
      return;
    }

    const entry = {
      id: createId('sb'),
      brokenOnISO: pending.brokenOnISO,
      lastCompletedISO: pending.lastCompletedISO,
      lostStreak: pending.lostStreak,
      reason,
      createdAt: new Date().toISOString(),
    };

    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== habitId) return h;
        const nextBreaks = [entry, ...(h.streakBreaks || [])];
        const nextDates =
          alsoCompleteToday && !h.completedDates.includes(todayISO)
            ? [...h.completedDates, todayISO]
            : h.completedDates;
        return {
          ...h,
          streakBreaks: nextBreaks,
          completedDates: nextDates,
        };
      })
    );

    setJustificationDrafts((prev) => ({ ...prev, [habitId]: '' }));
    setHighlightedHabitId(null);
  };

  const handleDeleteJustification = (habitId, breakId) => {
    setHabits((prev) =>
      prev.map((h) =>
        h.id === habitId
          ? {
              ...h,
              streakBreaks: (h.streakBreaks || []).filter(
                (b) => b.id !== breakId
              ),
            }
          : h
      )
    );
  };

  const handleAddHabit = (e) => {
    e.preventDefault();
    const trimmed = newHabitName.trim();
    if (!trimmed || habits.length >= MAX_HABITS) return;
    setHabits((prev) => [
      ...prev,
      {
        id: createId('hab'),
        name: trimmed,
        icon: newHabitIcon,
        completedDates: [],
        streakBreaks: [],
      },
    ]);
    setNewHabitName('');
    setNewHabitIcon('flame');
    setIconPickerOpenFor(null);
  };

  const handleRenameHabit = (id, name) => {
    setHabits((prev) => prev.map((h) => (h.id === id ? { ...h, name } : h)));
  };

  const handleSetHabitIcon = (id, iconId) => {
    setHabits((prev) =>
      prev.map((h) => (h.id === id ? { ...h, icon: iconId } : h))
    );
    setIconPickerOpenFor(null);
  };

  const handleDeleteHabit = (id) => {
    setHabits((prev) => prev.filter((h) => h.id !== id));
    if (iconPickerOpenFor === id) setIconPickerOpenFor(null);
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

  const NewIconComponent =
    (
      HABIT_ICON_OPTIONS.find((o) => o.id === newHabitIcon) ||
      HABIT_ICON_OPTIONS[0]
    ).icon;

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
            onClick={() => {
              setIsEditingList((v) => !v);
              setIconPickerOpenFor(null);
            }}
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
                <span>
                  Editar ({habits.length}/{MAX_HABITS})
                </span>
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
            onClick={() => {
              setIsEditingList((v) => !v);
              setIconPickerOpenFor(null);
            }}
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
                <span>
                  Editar hábitos ({habits.length}/{MAX_HABITS})
                </span>
              </>
            )}
          </button>
        </header>
      )}

      {/* Edit habits drawer (Name + Icon Picker) */}
      {isEditingList && (
        <section className="surface-card p-4 space-y-3">
          <p className="text-xs text-zinc-400">
            Personalizá el loguito, renombrá o agregá hasta {MAX_HABITS}{' '}
            hábitos fijos.
          </p>
          <div className="space-y-2.5">
            {habits.map((h) => {
              const iconMeta = getHabitIconMeta(h);
              const IconComp = iconMeta.icon;
              const isPickerOpen = iconPickerOpenFor === h.id;

              return (
                <div key={h.id} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setIconPickerOpenFor(isPickerOpen ? null : h.id)
                      }
                      title="Cambiar loguito del hábito"
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors cursor-pointer ${iconMeta.bg} ${iconMeta.accent} ${
                        isPickerOpen ? 'ring-1 ring-white/60' : 'hover:opacity-90'
                      }`}
                    >
                      <IconComp className="h-4 w-4" strokeWidth={1.9} />
                    </button>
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

                  {isPickerOpen && (
                    <div className="grid grid-cols-8 gap-1.5 rounded-xl border border-[#22222C] bg-[#07070A] p-2.5">
                      {HABIT_ICON_OPTIONS.map((opt) => {
                        const OptIcon = opt.icon;
                        const selected = iconMeta.id === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSetHabitIcon(h.id, opt.id)}
                            title={opt.label}
                            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                              selected
                                ? `${opt.bg} ${opt.accent} ring-1 ring-white/60`
                                : 'border-[#1E1E26] bg-[#0E0E12] text-zinc-400 hover:text-white hover:border-zinc-600'
                            }`}
                          >
                            <OptIcon className="h-3.5 w-3.5" strokeWidth={1.9} />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {habits.length < MAX_HABITS && (
            <div className="space-y-2 pt-2 border-t border-[#1A1A20]">
              <form
                onSubmit={handleAddHabit}
                className="flex items-center gap-2"
              >
                <button
                  type="button"
                  onClick={() =>
                    setIconPickerOpenFor(
                      iconPickerOpenFor === '__new__' ? null : '__new__'
                    )
                  }
                  title="Elegir loguito para el nuevo hábito"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#2A2A34] bg-[#121218] text-amber-400 hover:border-zinc-500 cursor-pointer"
                >
                  <NewIconComponent className="h-4 w-4" strokeWidth={1.9} />
                </button>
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

              {iconPickerOpenFor === '__new__' && (
                <div className="grid grid-cols-8 gap-1.5 rounded-xl border border-[#22222C] bg-[#07070A] p-2.5">
                  {HABIT_ICON_OPTIONS.map((opt) => {
                    const OptIcon = opt.icon;
                    const selected = newHabitIcon === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setNewHabitIcon(opt.id);
                          setIconPickerOpenFor(null);
                        }}
                        title={opt.label}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                          selected
                            ? `${opt.bg} ${opt.accent} ring-1 ring-white/60`
                            : 'border-[#1E1E26] bg-[#0E0E12] text-zinc-400 hover:text-white hover:border-zinc-600'
                        }`}
                      >
                        <OptIcon className="h-3.5 w-3.5" strokeWidth={1.9} />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Pending Broken Streaks Accountability Banner */}
      {pendingBreaksCount > 0 && view === 'diaria' && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3 text-xs text-amber-200/95">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
          <p className="leading-snug">
            Tenés{' '}
            <span className="mono-num font-semibold text-amber-300">
              {pendingBreaksCount}
            </span>{' '}
            {pendingBreaksCount === 1
              ? 'racha perdida sin justificar.'
              : 'rachas perdidas sin justificar.'}{' '}
            Completá la barra de justificación debajo del hábito para retomar tu
            racha.
          </p>
        </div>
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
            const iconMeta = getHabitIconMeta(habit);
            const IconComp = iconMeta.icon;
            const pendingBreak = pendingBreakByHabitId[habit.id];
            const isHighlighted = highlightedHabitId === habit.id;
            const draftReason = justificationDrafts[habit.id] || '';
            const latestBreak = (habit.streakBreaks || [])[0] || null;

            return (
              <div
                key={habit.id}
                className={`surface-card overflow-hidden transition-all ${
                  isHighlighted
                    ? 'border-amber-400/70 ring-1 ring-amber-400/30'
                    : pendingBreak
                    ? 'border-amber-500/25'
                    : doneToday
                    ? 'border-[#2E2E38] bg-[#111115]'
                    : 'hover:border-[#26262E]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleHabitDate(habit.id, todayISO)}
                  className="w-full p-4 flex items-center justify-between gap-4 text-left active:scale-[0.997] cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                        doneToday
                          ? 'border-white bg-white text-black'
                          : pendingBreak
                          ? 'border-amber-500/40 bg-amber-500/10 text-amber-400'
                          : 'border-zinc-700 bg-[#060608] text-transparent'
                      }`}
                    >
                      {doneToday ? (
                        <Check className="h-4 w-4" strokeWidth={2.6} />
                      ) : pendingBreak ? (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      ) : (
                        <Check className="h-4 w-4" strokeWidth={2.6} />
                      )}
                    </div>

                    {/* Habit Logo Badge */}
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${iconMeta.bg} ${iconMeta.accent}`}
                    >
                      <IconComp className="h-4 w-4" strokeWidth={1.9} />
                    </div>

                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm font-medium ${
                          doneToday ? 'text-white' : 'text-zinc-200'
                        }`}
                      >
                        {habit.name}
                      </p>
                      <p className="text-xs text-zinc-500 mt-0.5 truncate">
                        {doneToday
                          ? 'Completado hoy'
                          : pendingBreak
                          ? `Racha de ${pendingBreak.lostStreak} ${
                              pendingBreak.lostStreak === 1 ? 'día' : 'días'
                            } perdida el ${formatShortDate(
                              pendingBreak.brokenOnISO
                            )}`
                          : latestBreak
                          ? `Última justificación (${formatShortDate(
                              latestBreak.brokenOnISO
                            )}): "${latestBreak.reason}"`
                          : 'Tocá para marcar hoy'}
                      </p>
                    </div>
                  </div>

                  <div
                    className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 shrink-0 ${
                      pendingBreak
                        ? 'border-amber-500/30 bg-amber-500/10'
                        : 'border-[#222228] bg-[#08080A]'
                    }`}
                  >
                    <Flame
                      className={`h-3.5 w-3.5 ${
                        pendingBreak
                          ? 'text-amber-400'
                          : streak >= 3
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

                {/* Barra de justificación obligatoria al perder racha */}
                {pendingBreak && (
                  <div className="border-t border-amber-500/20 bg-[#0A0805] px-4 py-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-amber-300/95 font-medium">
                        Perdiste una racha de{' '}
                        <span className="mono-num">
                          {pendingBreak.lostStreak}{' '}
                          {pendingBreak.lostStreak === 1 ? 'día' : 'días'}
                        </span>{' '}
                        · ¿Por qué la cortaste?
                      </span>
                      <span className="mono-num text-[10px] text-zinc-500">
                        Corte: {formatShortDate(pendingBreak.brokenOnISO)}
                      </span>
                    </div>

                    {/* Quick reason chips */}
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_JUSTIFICATION_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() =>
                            setJustificationDrafts((p) => ({
                              ...p,
                              [habit.id]: chip,
                            }))
                          }
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] transition-colors cursor-pointer ${
                            draftReason === chip
                              ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                              : 'border-[#242220] bg-[#12100E] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {chip}
                        </button>
                      ))}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSubmitJustification(habit.id, {
                          alsoCompleteToday: false,
                        });
                      }}
                      className="flex flex-col gap-2 sm:flex-row sm:items-center"
                    >
                      <input
                        ref={(el) => {
                          justificationInputRefs.current[habit.id] = el;
                        }}
                        type="text"
                        value={draftReason}
                        onChange={(e) =>
                          setJustificationDrafts((p) => ({
                            ...p,
                            [habit.id]: e.target.value,
                          }))
                        }
                        placeholder="Escribí tu justificación honesta (mín. 3 letras)..."
                        className="flex-1 rounded-xl border border-amber-500/25 bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-amber-400/60"
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="submit"
                          disabled={draftReason.trim().length < 3}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/15 px-3 py-2 text-xs font-medium text-amber-200 hover:bg-amber-500/25 disabled:opacity-40 cursor-pointer"
                        >
                          <Send className="h-3 w-3" />
                          <span>Justificar</span>
                        </button>
                        <button
                          type="button"
                          disabled={draftReason.trim().length < 3}
                          onClick={() =>
                            handleSubmitJustification(habit.id, {
                              alsoCompleteToday: true,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-medium text-black hover:opacity-90 disabled:opacity-40 cursor-pointer"
                          title="Guardar justificación y marcar el hábito como completado hoy"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Justificar y marcar hoy</span>
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* View 2: Semanal (L-D grid with habit logos) */}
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
              {habits.map((habit) => {
                const iconMeta = getHabitIconMeta(habit);
                const IconComp = iconMeta.icon;
                return (
                  <div
                    key={habit.id}
                    className="grid grid-cols-[1fr_repeat(7,40px)] items-center gap-2 py-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 pr-2">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${iconMeta.bg} ${iconMeta.accent}`}
                      >
                        <IconComp className="h-3.5 w-3.5" strokeWidth={1.9} />
                      </span>
                      <span className="truncate text-sm text-zinc-200">
                        {habit.name}
                      </span>
                    </div>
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
                );
              })}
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
                  )} ${
                    cell.isToday
                      ? 'ring-1 ring-white/70 ring-offset-2 ring-offset-[#0C0C0E]'
                      : ''
                  }`}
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

      {/* Historial de justificaciones de rachas perdidas */}
      {allJustifications.length > 0 && (
        <section className="surface-card overflow-hidden">
          <button
            type="button"
            onClick={() => setShowBreaksHistory((v) => !v)}
            className="w-full flex items-center justify-between px-4 py-3 bg-[#0A0A0D] hover:bg-[#101015] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 text-xs text-zinc-300">
              <History className="h-3.5 w-3.5 text-zinc-500" />
              <span>Bitácora de rachas perdidas</span>
              <span className="mono-num rounded-full border border-[#24242E] bg-[#14141A] px-2 py-0.5 text-[10px] text-zinc-400">
                {allJustifications.length}
              </span>
            </div>
            {showBreaksHistory ? (
              <ChevronUp className="h-4 w-4 text-zinc-500" />
            ) : (
              <ChevronDown className="h-4 w-4 text-zinc-500" />
            )}
          </button>

          {showBreaksHistory && (
            <div className="divide-y divide-[#15151B] border-t border-[#1A1A20]">
              {allJustifications.map((item) => {
                const IconComp = item.habitIconMeta.icon;
                return (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${item.habitIconMeta.bg} ${item.habitIconMeta.accent}`}
                      >
                        <IconComp className="h-3.5 w-3.5" strokeWidth={1.9} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-zinc-200">
                            {item.habitName}
                          </span>
                          <span className="mono-num text-[10px] text-amber-300/90">
                            −{item.lostStreak}{' '}
                            {item.lostStreak === 1 ? 'día' : 'días'}
                          </span>
                          <span className="mono-num text-[10px] text-zinc-500">
                            · {formatShortDate(item.brokenOnISO)}
                          </span>
                        </div>
                        <p className="text-zinc-400 mt-0.5 leading-relaxed">
                          “{item.reason}”
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleDeleteJustification(item.habitId, item.id)
                      }
                      className="rounded-lg p-1 text-zinc-600 hover:text-rose-400 cursor-pointer shrink-0"
                      title="Eliminar registro"
                      aria-label="Eliminar justificación"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
