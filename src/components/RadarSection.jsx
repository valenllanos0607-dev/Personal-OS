import { useMemo, useState } from 'react';
import {
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Plus,
  Radar,
  Trash2,
  X,
} from 'lucide-react';
import {
  EVENT_CATEGORIES,
  buildGoogleCalendarUrl,
  buildIcsContent,
  formatEventCountdown,
  getEventDaysRemaining,
  getSortedUpcomingEvents,
} from '../utils/calendarBridge.js';
import { sanitizeNoteFilename } from '../utils/obsidianMarkdown.js';
import {
  createId,
  downloadFile,
  formatShortDate,
  getTodayISO,
  offsetDaysISO,
} from '../utils/storage.js';

export default function RadarSection({ events = [], setEvents }) {
  const todayISO = getTodayISO();
  const [showForm, setShowForm] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const [form, setForm] = useState({
    title: '',
    date: offsetDaysISO(5),
    time: '',
    category: 'deporte',
    notes: '',
  });

  const upcomingEvents = useMemo(
    () => getSortedUpcomingEvents(events, todayISO),
    [events, todayISO]
  );

  const pastEvents = useMemo(
    () =>
      [...(events || [])]
        .filter((ev) => (ev.date || '') < todayISO)
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [events, todayISO]
  );

  const handleAddEvent = (e) => {
    e.preventDefault();
    const title = form.title.trim();
    if (!title || !form.date) return;

    const newEv = {
      id: createId('ev'),
      title,
      date: form.date,
      time: form.time.trim(),
      category: EVENT_CATEGORIES[form.category] ? form.category : 'otro',
      notes: form.notes.trim(),
    };

    setEvents((prev) => [...(prev || []), newEv]);
    setForm({
      title: '',
      date: offsetDaysISO(5),
      time: '',
      category: form.category,
      notes: '',
    });
    setShowForm(false);
  };

  const handleDeleteEvent = (evId) => {
    setEvents((prev) => (prev || []).filter((e) => e.id !== evId));
  };

  const handleDownloadIcs = (ev) => {
    const content = buildIcsContent(ev);
    const safeName = sanitizeNoteFilename(ev.title || 'evento-opus')
      .toLowerCase()
      .replace(/\s+/g, '-');
    downloadFile(`${safeName}.ics`, content, 'text/calendar;charset=utf-8');
  };

  return (
    <section className="surface-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#24242C] bg-[#121216] text-zinc-200">
            <Radar className="h-4 w-4" strokeWidth={1.8} />
          </div>
          <div>
            <h2 className="text-lg text-zinc-100 leading-tight">
              Radar de eventos
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Fechas clave con puente directo a Google / Notion Calendar e .ics
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
        >
          {showForm ? (
            <>
              <X className="h-3.5 w-3.5" />
              <span>Cerrar</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              <span>Nuevo evento</span>
            </>
          )}
        </button>
      </div>

      {/* Add Event Form */}
      {showForm && (
        <form
          onSubmit={handleAddEvent}
          className="rounded-2xl border border-[#22222A] bg-[#08080A] p-4 space-y-3"
        >
          <div className="flex flex-wrap gap-1.5">
            {Object.values(EVENT_CATEGORIES).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setForm((p) => ({ ...p, category: cat.id }))}
                className={`rounded-lg border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                  form.category === cat.id
                    ? `${cat.badgeClass} font-medium`
                    : 'border-[#22222A] bg-[#0C0C0E] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <input
              type="text"
              required
              placeholder="Título (ej. UFC 315, Estreno película, Cumpleaños)"
              value={form.title}
              onChange={(e) =>
                setForm((p) => ({ ...p, title: e.target.value }))
              }
              className="sm:col-span-5 rounded-xl border border-[#222228] bg-[#0C0C0E] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
            />
            <input
              type="date"
              required
              value={form.date}
              onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
              className="mono-num sm:col-span-3 rounded-xl border border-[#222228] bg-[#0C0C0E] px-3 py-2 text-base sm:text-xs text-zinc-200 outline-none"
            />
            <input
              type="time"
              value={form.time}
              onChange={(e) => setForm((p) => ({ ...p, time: e.target.value }))}
              title="Hora opcional"
              className="mono-num sm:col-span-2 rounded-xl border border-[#222228] bg-[#0C0C0E] px-2.5 py-2 text-base sm:text-xs text-zinc-200 outline-none"
            />
            <button
              type="submit"
              className="sm:col-span-2 rounded-xl bg-white px-3 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
            >
              Agendar
            </button>
          </div>

          <input
            type="text"
            placeholder="Notas opcionales (lugar, link, recordatorio...)"
            value={form.notes}
            onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            className="w-full rounded-xl border border-[#202028] bg-[#0C0C0E] px-3 py-2 text-base sm:text-xs text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-zinc-500"
          />
        </form>
      )}

      {/* Upcoming Chronological List */}
      {upcomingEvents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#22222A] bg-[#08080A] px-4 py-5 text-center text-xs text-zinc-500">
          Sin eventos próximos en el radar.
        </div>
      ) : (
        <div className="space-y-2">
          {upcomingEvents.map((ev) => {
            const cat =
              EVENT_CATEGORIES[ev.category] || EVENT_CATEGORIES.otro;
            const days = getEventDaysRemaining(ev.date, todayISO);
            const isSoon = days !== null && days <= 3;

            return (
              <div
                key={ev.id}
                className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-[#1C1C22] bg-[#08080A] px-4 py-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${cat.badgeClass}`}
                    >
                      {cat.label}
                    </span>
                    <span
                      className={`mono-num text-xs ${
                        isSoon ? 'text-amber-300 font-medium' : 'text-zinc-300'
                      }`}
                    >
                      {formatEventCountdown(ev, todayISO)}
                    </span>
                    <span className="mono-num text-[11px] text-zinc-600">
                      ({formatShortDate(ev.date)})
                    </span>
                  </div>
                  <p className="text-sm font-medium text-zinc-100">
                    {ev.title}
                  </p>
                  {ev.notes && (
                    <p className="text-xs text-zinc-500">{ev.notes}</p>
                  )}
                </div>

                {/* Notion Calendar Bridge + .ics + Delete */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <a
                    href={buildGoogleCalendarUrl(ev)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Abrir en Google Calendar (sincroniza con Notion Calendar)"
                    className="inline-flex items-center gap-1 rounded-xl border border-[#24242E] bg-[#121216] px-2.5 py-1.5 text-[11px] text-zinc-200 hover:border-zinc-500 hover:text-white transition-colors"
                  >
                    <CalendarPlus className="h-3.5 w-3.5 text-sky-400" />
                    <span>Enviar a Calendar</span>
                    <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                  </a>

                  <button
                    type="button"
                    onClick={() => handleDownloadIcs(ev)}
                    title="Descargar archivo .ics (Notion / Apple / Google Calendar)"
                    className="inline-flex items-center gap-1 rounded-xl border border-[#22222A] bg-[#0C0C0E] px-2.5 py-1.5 text-[11px] text-zinc-400 hover:border-zinc-500 hover:text-white transition-colors cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    <span>.ics</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteEvent(ev.id)}
                    title="Eliminar evento"
                    className="rounded-lg p-1.5 text-zinc-600 hover:bg-[#14141A] hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Past Events Collapsible */}
      {pastEvents.length > 0 && (
        <div className="pt-1 border-t border-[#16161C]">
          <button
            type="button"
            onClick={() => setShowPast((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300 cursor-pointer"
          >
            {showPast ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
            <span>Eventos pasados ({pastEvents.length})</span>
          </button>

          {showPast && (
            <div className="mt-2 space-y-1.5">
              {pastEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#17171D] bg-[#070709] px-3 py-2 text-xs text-zinc-500"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="mono-num text-[11px] text-zinc-600 shrink-0">
                      {formatShortDate(ev.date)}
                    </span>
                    <span className="truncate">{ev.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteEvent(ev.id)}
                    className="p-1 text-zinc-600 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
