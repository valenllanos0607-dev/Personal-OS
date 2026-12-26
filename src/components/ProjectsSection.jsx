import { useState } from 'react';
import {
  Calendar,
  Check,
  Flag,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  createId,
  formatShortDate,
  getTodayISO,
  parseLocalISO,
} from '../utils/storage.js';

function getDaysToTarget(dateISO) {
  if (!dateISO) return null;
  const target = parseLocalISO(dateISO);
  const today = parseLocalISO(getTodayISO());
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export default function ProjectsSection({ projects = [], setProjects }) {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: '',
    tag: '',
    targetDate: '',
    firstMilestone: '',
  });
  const [milestoneInputs, setMilestoneInputs] = useState({});

  const handleAddProject = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return;

    const initialMilestones = form.firstMilestone.trim()
      ? [{ id: createId('ms'), text: form.firstMilestone.trim(), done: false }]
      : [];

    const newProject = {
      id: createId('proj'),
      name,
      tag: form.tag.trim(),
      targetDate: form.targetDate || '',
      milestones: initialMilestones,
    };

    setProjects((prev) => [newProject, ...(prev || [])]);
    setForm({ name: '', tag: '', targetDate: '', firstMilestone: '' });
    setShowForm(false);
  };

  const handleDeleteProject = (projId) => {
    setProjects((prev) => (prev || []).filter((p) => p.id !== projId));
  };

  const handleToggleMilestone = (projId, msId) => {
    setProjects((prev) =>
      (prev || []).map((p) => {
        if (p.id !== projId) return p;
        return {
          ...p,
          milestones: (p.milestones || []).map((m) =>
            m.id === msId ? { ...m, done: !m.done } : m
          ),
        };
      })
    );
  };

  const handleAddMilestone = (projId) => {
    const text = (milestoneInputs[projId] || '').trim();
    if (!text) return;
    setProjects((prev) =>
      (prev || []).map((p) => {
        if (p.id !== projId) return p;
        return {
          ...p,
          milestones: [
            ...(p.milestones || []),
            { id: createId('ms'), text, done: false },
          ],
        };
      })
    );
    setMilestoneInputs((prev) => ({ ...prev, [projId]: '' }));
  };

  const handleDeleteMilestone = (projId, msId) => {
    setProjects((prev) =>
      (prev || []).map((p) => {
        if (p.id !== projId) return p;
        return {
          ...p,
          milestones: (p.milestones || []).filter((m) => m.id !== msId),
        };
      })
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg text-zinc-100 leading-tight">
            Proyectos y Side Quests
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Metas personales divididas en hitos accionables
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
        >
          {showForm ? (
            <>
              <X className="h-3.5 w-3.5" />
              <span>Cerrar</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              <span>Nuevo proyecto</span>
            </>
          )}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleAddProject}
          className="surface-card p-4 space-y-3"
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <input
              type="text"
              required
              placeholder="Nombre del proyecto (ej. Lanzar app, Correr 10K)"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              className="sm:col-span-5 rounded-xl border border-[#222228] bg-[#070709] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
            />
            <input
              type="text"
              placeholder="Etiqueta opcional (ej. Tech)"
              value={form.tag}
              onChange={(e) => setForm((p) => ({ ...p, tag: e.target.value }))}
              className="sm:col-span-3 rounded-xl border border-[#222228] bg-[#070709] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
            />
            <input
              type="date"
              value={form.targetDate}
              onChange={(e) =>
                setForm((p) => ({ ...p, targetDate: e.target.value }))
              }
              title="Fecha objetivo opcional"
              className="mono-num sm:col-span-2 rounded-xl border border-[#222228] bg-[#070709] px-2.5 py-2 text-xs text-zinc-200 outline-none"
            />
            <button
              type="submit"
              className="sm:col-span-2 rounded-xl bg-white px-3 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
            >
              Crear
            </button>
          </div>
          <input
            type="text"
            placeholder="Primer hito opcional (ej. Definir alcance y primeros pasos)"
            value={form.firstMilestone}
            onChange={(e) =>
              setForm((p) => ({ ...p, firstMilestone: e.target.value }))
            }
            className="w-full rounded-xl border border-[#202028] bg-[#070709] px-3 py-2 text-base sm:text-xs text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-zinc-500"
          />
        </form>
      )}

      {projects.length === 0 ? (
        <div className="surface-card p-8 text-center space-y-1.5">
          <Flag className="h-5 w-5 mx-auto text-zinc-600" />
          <p className="text-xs text-zinc-400">
            Todavía no tenés proyectos ni side quests activos.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {projects.map((proj) => {
            const list = proj.milestones || [];
            const doneCount = list.filter((m) => m.done).length;
            const totalCount = list.length;
            const pct =
              totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
            const daysLeft = getDaysToTarget(proj.targetDate);

            return (
              <section
                key={proj.id}
                className="surface-card p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3.5">
                  {/* Project Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {proj.tag && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#262630] bg-[#14141A] px-2 py-0.5 text-[10px] text-zinc-300">
                            <Tag className="h-2.5 w-2.5 text-zinc-500" />
                            {proj.tag}
                          </span>
                        )}
                        {proj.targetDate && (
                          <span className="mono-num inline-flex items-center gap-1 text-[11px] text-zinc-500">
                            <Calendar className="h-3 w-3" />
                            {formatShortDate(proj.targetDate)}
                            {daysLeft !== null && daysLeft >= 0
                              ? ` (${daysLeft === 0 ? 'hoy' : `${daysLeft}d`})`
                              : ''}
                          </span>
                        )}
                      </div>
                      <h3 className="text-lg text-white leading-snug">
                        {proj.name}
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteProject(proj.id)}
                      title="Eliminar proyecto"
                      className="rounded-lg p-1.5 text-zinc-600 hover:bg-[#14141A] hover:text-rose-400 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="mono-num text-zinc-300">
                        {doneCount}/{totalCount}{' '}
                        {totalCount === 1 ? 'hito' : 'hitos'} ·{' '}
                        <span className="text-white font-medium">{pct}%</span>
                      </span>
                      {pct === 100 && totalCount > 0 && (
                        <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300">
                          Completado
                        </span>
                      )}
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#18181E]">
                      <div
                        style={{ width: `${pct}%` }}
                        className={`h-full rounded-full transition-all duration-300 ${
                          pct === 100 && totalCount > 0
                            ? 'bg-emerald-400'
                            : 'bg-white'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Milestones Checklist */}
                  <div className="space-y-1.5">
                    {list.map((ms) => (
                      <div
                        key={ms.id}
                        className="group flex items-center gap-2.5 rounded-xl border border-[#19191F] bg-[#08080A] px-3 py-2"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleMilestone(proj.id, ms.id)}
                          aria-label="Completar hito"
                          className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                            ms.done
                              ? 'border-white bg-white text-black'
                              : 'border-zinc-700 hover:border-zinc-500'
                          }`}
                        >
                          {ms.done && (
                            <Check className="h-3 w-3" strokeWidth={2.6} />
                          )}
                        </button>
                        <span
                          className={`flex-1 text-xs leading-snug ${
                            ms.done
                              ? 'line-through text-zinc-500'
                              : 'text-zinc-200'
                          }`}
                        >
                          {ms.text}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteMilestone(proj.id, ms.id)}
                          aria-label="Eliminar hito"
                          className="rounded p-1 text-zinc-600 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Inline Add Milestone */}
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={milestoneInputs[proj.id] || ''}
                    onChange={(e) =>
                      setMilestoneInputs((prev) => ({
                        ...prev,
                        [proj.id]: e.target.value,
                      }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddMilestone(proj.id);
                      }
                    }}
                    placeholder="+ Agregar hito..."
                    className="flex-1 rounded-xl border border-[#1E1E26] bg-[#070709] px-3 py-1.5 text-base sm:text-xs text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddMilestone(proj.id)}
                    className="rounded-xl border border-[#24242E] bg-[#121216] px-3 py-1.5 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
                  >
                    Sumar
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
