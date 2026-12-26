import { useState } from 'react';
import { ArrowRightLeft, Check, Plus, Trash2 } from 'lucide-react';
import { EISENHOWER_QUADRANTS } from '../data/initialData.js';
import { createId, getTodayISO } from '../utils/storage.js';

export default function PlanningModule({ planning, setPlanning, embedded = false }) {
  const [mobileTab, setMobileTab] = useState('do');
  const [drafts, setDrafts] = useState({
    do: '',
    schedule: '',
    delegate: '',
    eliminate: '',
  });
  const [hideCompleted, setHideCompleted] = useState(false);

  const addTask = (quadrantId, e) => {
    e.preventDefault();
    const text = (drafts[quadrantId] || '').trim();
    if (!text) return;
    setPlanning((prev) => [
      {
        id: createId('task'),
        text,
        quadrant: quadrantId,
        done: false,
        createdAt: getTodayISO(),
      },
      ...prev,
    ]);
    setDrafts((prev) => ({ ...prev, [quadrantId]: '' }));
  };

  const toggleTask = (id) => {
    setPlanning((prev) =>
      prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t))
    );
  };

  const moveTask = (id, nextQuadrant) => {
    setPlanning((prev) =>
      prev.map((t) => (t.id === id ? { ...t, quadrant: nextQuadrant } : t))
    );
  };

  const deleteTask = (id) => {
    setPlanning((prev) => prev.filter((t) => t.id !== id));
  };

  const pendingTotal = planning.filter((t) => !t.done).length;

  const renderQuadrantCard = (q) => {
    const items = planning
      .filter((t) => t.quadrant === q.id && (!hideCompleted || !t.done))
      .sort((a, b) => Number(a.done) - Number(b.done));
    const activeCount = planning.filter((t) => t.quadrant === q.id && !t.done).length;

    return (
      <section
        key={q.id}
        className="surface-card p-4 sm:p-5 flex flex-col gap-3.5 min-h-[260px]"
      >
        {/* Quadrant header */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${q.dotClass}`} />
              <h2 className="text-sm font-medium text-zinc-100">{q.title}</h2>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5 pl-4">{q.subtitle}</p>
          </div>
          <span className="mono-num rounded-full border border-[#222228] bg-[#141418] px-2 py-0.5 text-xs text-zinc-300">
            {activeCount}
          </span>
        </div>

        {/* Inline add input */}
        <form onSubmit={(e) => addTask(q.id, e)} className="flex items-center gap-2">
          <input
            type="text"
            placeholder="Agregar tarea..."
            value={drafts[q.id]}
            onChange={(e) =>
              setDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
            }
            className="flex-1 rounded-xl border border-[#1E1E24] bg-[#070709] px-3 py-2 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
          />
          <button
            type="submit"
            aria-label={`Agregar tarea a ${q.title}`}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#26262E] bg-[#141418] text-zinc-200 hover:bg-white hover:text-black transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
          </button>
        </form>

        {/* Task list */}
        {items.length === 0 ? (
          <div className="flex-1 flex items-center justify-center rounded-xl border border-dashed border-[#1C1C22] py-6 text-xs text-zinc-600">
            Sin tareas en este cuadrante
          </div>
        ) : (
          <ul className="space-y-2 flex-1">
            {items.map((task) => (
              <li
                key={task.id}
                className="group flex items-start justify-between gap-2.5 rounded-xl border border-[#19191E] bg-[#08080A] px-3 py-2.5 transition-colors hover:border-[#26262E]"
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => toggleTask(task.id)}
                    aria-label="Completar tarea"
                    className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                      task.done
                        ? 'border-white bg-white text-black'
                        : 'border-zinc-700 hover:border-zinc-400'
                    }`}
                  >
                    {task.done && <Check className="h-3 w-3" strokeWidth={2.6} />}
                  </button>
                  <span
                    className={`text-sm leading-snug break-words ${
                      task.done ? 'line-through text-zinc-500' : 'text-zinc-200'
                    }`}
                  >
                    {task.text}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <div className="relative flex items-center">
                    <ArrowRightLeft className="pointer-events-none absolute left-2 h-3 w-3 text-zinc-500" />
                    <select
                      aria-label="Mover a otro cuadrante"
                      value={task.quadrant}
                      onChange={(e) => moveTask(task.id, e.target.value)}
                      className="rounded-lg border border-[#222228] bg-[#121216] pl-6 pr-2 py-1 text-[11px] text-zinc-400 hover:text-zinc-200 outline-none cursor-pointer"
                    >
                      {EISENHOWER_QUADRANTS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteTask(task.id)}
                    aria-label="Eliminar tarea"
                    className="rounded-lg p-1 text-zinc-600 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  };

  const activeMobileQuadrant =
    EISENHOWER_QUADRANTS.find((q) => q.id === mobileTab) ||
    EISENHOWER_QUADRANTS[0];

  return (
    <div className="space-y-5">
      {/* Header / Compact bar when embedded inside Foco */}
      {embedded ? (
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-zinc-500">
            Matriz de Eisenhower ·{' '}
            <span className="mono-num text-zinc-300">{pendingTotal}</span>{' '}
            {pendingTotal === 1 ? 'pendiente' : 'pendientes'}
          </p>
          <button
            type="button"
            onClick={() => setHideCompleted((v) => !v)}
            className="rounded-xl border border-[#1C1C20] bg-[#0C0C0E] px-3 py-1.5 text-xs text-zinc-300 hover:border-[#2C2C34] hover:text-white transition-colors cursor-pointer"
          >
            {hideCompleted ? 'Mostrar tachadas' : 'Ocultar tachadas'}
          </button>
        </div>
      ) : (
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              Planning
            </h1>
            <p className="text-sm text-zinc-500 mt-0.5">
              Matriz de Eisenhower ·{' '}
              <span className="mono-num text-zinc-300">{pendingTotal}</span>{' '}
              {pendingTotal === 1 ? 'tarea pendiente' : 'tareas pendientes'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setHideCompleted((v) => !v)}
            className="self-start sm:self-auto rounded-xl border border-[#1C1C20] bg-[#0C0C0E] px-3 py-2 text-xs text-zinc-300 hover:border-[#2C2C34] hover:text-white transition-colors cursor-pointer"
          >
            {hideCompleted ? 'Mostrar tachadas' : 'Ocultar tachadas'}
          </button>
        </header>
      )}

      {/* Mobile clean tabs */}
      <div className="md:hidden space-y-4">
        <div className="border-b border-[#1C1C20] overflow-x-auto">
          <div className="flex items-center gap-4 min-w-max">
            {EISENHOWER_QUADRANTS.map((q) => {
              const active = mobileTab === q.id;
              const count = planning.filter(
                (t) => t.quadrant === q.id && !t.done
              ).length;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setMobileTab(q.id)}
                  className={`relative flex items-center gap-1.5 pb-3 text-sm transition-colors ${
                    active ? 'text-white font-medium' : 'text-zinc-500'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${q.dotClass}`} />
                  <span>{q.title}</span>
                  <span className="mono-num text-xs text-zinc-500">
                    {count}
                  </span>
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-white" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {renderQuadrantCard(activeMobileQuadrant)}
      </div>

      {/* Desktop 4 quadrants (2x2 grid) */}
      <div className="hidden md:grid md:grid-cols-2 gap-4">
        {EISENHOWER_QUADRANTS.map((q) => renderQuadrantCard(q))}
      </div>
    </div>
  );
}
