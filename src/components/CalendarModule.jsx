import { useMemo, useRef, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  GraduationCap,
  Landmark,
  Link2,
  Plus,
  Repeat,
  Settings2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  EVENT_CATEGORIES,
  buildGoogleCalendarEmbedUrl,
  buildGoogleCalendarUrl,
  buildIcsContent,
  buildMultiEventIcsContent,
  parseIcsContent,
} from '../utils/calendarBridge.js';
import {
  capitalizeFirst,
  createId,
  downloadFile,
  formatDateHeading,
  formatShortDate,
  getTodayISO,
  parseLocalISO,
  toLocalISO,
} from '../utils/storage.js';

export const DEFAULT_CALENDAR_CONFIG = {
  googleCalendarInput: '',
  embedMode: 'MONTH', // 'MONTH' | 'WEEK' | 'AGENDA'
  darkEmbed: true,
  showExams: true,
  showFinance: true,
};

const WEEKDAY_HEADERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

const SOURCE_STYLES = {
  radar: {
    label: 'Evento',
    dot: 'bg-sky-400',
    badge: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
  },
  exam: {
    label: 'Examen',
    dot: 'bg-amber-400',
    badge: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
  },
  tender: {
    label: 'Licitación',
    dot: 'bg-orange-400',
    badge: 'border-orange-500/25 bg-orange-500/10 text-orange-300',
  },
  coupon: {
    label: 'Cupón',
    dot: 'bg-teal-400',
    badge: 'border-teal-500/25 bg-teal-500/10 text-teal-300',
  },
  subscription: {
    label: 'Suscripción',
    dot: 'bg-violet-400',
    badge: 'border-violet-500/25 bg-violet-500/10 text-violet-300',
  },
};

function getMonthGrid(year, month) {
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = firstDay.getDay(); // 0=Sun
  const leadingBlanks = firstWeekday === 0 ? 6 : firstWeekday - 1;
  const monthLabel = capitalizeFirst(
    new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(
      firstDay
    )
  );

  const days = [];
  for (let d = 1; d <= daysInMonth; d++) {
    days.push({
      day: d,
      iso: toLocalISO(new Date(year, month, d)),
    });
  }

  return { year, month, daysInMonth, leadingBlanks, monthLabel, days };
}

export default function CalendarModule({
  radarEvents = [],
  setRadarEvents,
  exams = [],
  finance = {},
  calendarConfig = DEFAULT_CALENDAR_CONFIG,
  setCalendarConfig,
}) {
  const todayISO = getTodayISO();
  const todayDate = parseLocalISO(todayISO);

  const [viewMode, setViewMode] = useState('opus'); // 'opus' | 'gcal'
  const [cursorYear, setCursorYear] = useState(todayDate.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(todayDate.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [showConnectPanel, setShowConnectPanel] = useState(false);
  const [showNewEventForm, setShowNewEventForm] = useState(false);
  const [importFeedback, setImportFeedback] = useState('');
  const icsInputRef = useRef(null);

  const cfg = {
    ...DEFAULT_CALENDAR_CONFIG,
    ...(calendarConfig || {}),
  };

  const [connectDraft, setConnectDraft] = useState(cfg.googleCalendarInput || '');
  const [newEventForm, setNewEventForm] = useState({
    title: '',
    date: todayISO,
    time: '',
    category: 'personal',
    notes: '',
    openInGcal: true,
  });

  const monthGrid = useMemo(
    () => getMonthGrid(cursorYear, cursorMonth),
    [cursorYear, cursorMonth]
  );

  const embedUrl = useMemo(
    () =>
      buildGoogleCalendarEmbedUrl({
        input: cfg.googleCalendarInput,
        mode: cfg.embedMode || 'MONTH',
      }),
    [cfg.googleCalendarInput, cfg.embedMode]
  );

  const isGcalLinked = Boolean(embedUrl);

  // Merge all Opus events (Radar/Calendar + Exams + Tenders + Coupons + Monthly Subscriptions)
  const unifiedEvents = useMemo(() => {
    const items = [];

    // 1. User events (Radar / Calendar + imported .ics)
    for (const ev of radarEvents || []) {
      if (!ev?.date) continue;
      const catMeta = EVENT_CATEGORIES[ev.category] || EVENT_CATEGORIES.otro;
      items.push({
        id: ev.id,
        rawId: ev.id,
        source: 'radar',
        sourceLabel: catMeta.label,
        title: ev.title,
        date: ev.date,
        time: ev.time || '',
        category: ev.category || 'otro',
        notes: ev.notes || '',
        dotClass: catMeta.dotClass,
        badgeClass: catMeta.badgeClass,
        deletable: true,
      });
    }

    // 2. Exams
    if (cfg.showExams) {
      for (const ex of exams || []) {
        if (!ex?.date || ex.completed) continue;
        items.push({
          id: `exam_${ex.id}`,
          source: 'exam',
          sourceLabel: ex.type || 'Examen',
          title: `${ex.type || 'Examen'}: ${ex.subject}`,
          date: ex.date,
          time: '',
          category: 'otro',
          notes: ex.notes || '',
          dotClass: SOURCE_STYLES.exam.dot,
          badgeClass: SOURCE_STYLES.exam.badge,
          deletable: false,
        });
      }
    }

    // 3. Finance events (Licitaciones + Próximos cupones + Suscripciones del mes visible)
    if (cfg.showFinance) {
      for (const t of finance?.tenders || []) {
        if (!t?.closingDate) continue;
        items.push({
          id: `tender_${t.id}`,
          source: 'tender',
          sourceLabel: 'Licitación',
          title: `Cierre licitación: ${t.name}`,
          date: t.closingDate,
          time: t.closingTime || '15:00',
          category: 'otro',
          notes: [
            t.currency ? `Moneda: ${t.currency}` : null,
            t.estimatedRate ? `Tasa est.: ${t.estimatedRate}` : null,
            t.notes || null,
          ]
            .filter(Boolean)
            .join(' · '),
          dotClass: SOURCE_STYLES.tender.dot,
          badgeClass: SOURCE_STYLES.tender.badge,
          deletable: false,
        });
      }

      for (const a of finance?.assets || []) {
        if (!a?.nextCouponDate) continue;
        items.push({
          id: `coupon_${a.id}`,
          source: 'coupon',
          sourceLabel: 'Cupón',
          title: `Cobro cupón: ${a.ticker || a.name}`,
          date: a.nextCouponDate,
          time: '',
          category: 'otro',
          notes: [
            a.paymentCurrency ? `Paga en ${a.paymentCurrency}` : null,
            a.couponRate ? `Cupón ${a.couponRate}%` : null,
          ]
            .filter(Boolean)
            .join(' · '),
          dotClass: SOURCE_STYLES.coupon.dot,
          badgeClass: SOURCE_STYLES.coupon.badge,
          deletable: false,
        });
      }

      // Map active subscriptions onto the currently displayed month
      for (const sub of finance?.subscriptions || []) {
        if (sub.active === false) continue;
        const day = Math.min(
          monthGrid.daysInMonth,
          Math.max(1, Number(sub.billingDay) || 1)
        );
        const subDate = toLocalISO(new Date(cursorYear, cursorMonth, day));
        items.push({
          id: `sub_${sub.id}_${cursorYear}_${cursorMonth}`,
          source: 'subscription',
          sourceLabel: 'Suscripción',
          title: `Cobro ${sub.name}`,
          date: subDate,
          time: '',
          category: 'otro',
          notes: `${sub.currency || 'ARS'} ${sub.amount}`,
          dotClass: SOURCE_STYLES.subscription.dot,
          badgeClass: SOURCE_STYLES.subscription.badge,
          deletable: false,
        });
      }
    }

    return items.sort((a, b) => {
      const cmp = a.date.localeCompare(b.date);
      if (cmp !== 0) return cmp;
      return (a.time || '99:99').localeCompare(b.time || '99:99');
    });
  }, [
    radarEvents,
    exams,
    finance,
    cfg.showExams,
    cfg.showFinance,
    cursorYear,
    cursorMonth,
    monthGrid.daysInMonth,
  ]);

  const eventsByDate = useMemo(() => {
    const map = new Map();
    for (const ev of unifiedEvents) {
      if (!map.has(ev.date)) map.set(ev.date, []);
      map.get(ev.date).push(ev);
    }
    return map;
  }, [unifiedEvents]);

  const selectedDayEvents = eventsByDate.get(selectedDate) || [];

  const upcomingEvents = useMemo(
    () => unifiedEvents.filter((e) => e.date >= todayISO).slice(0, 8),
    [unifiedEvents, todayISO]
  );

  const handlePrevMonth = () => {
    if (cursorMonth === 0) {
      setCursorYear((y) => y - 1);
      setCursorMonth(11);
    } else {
      setCursorMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (cursorMonth === 11) {
      setCursorYear((y) => y + 1);
      setCursorMonth(0);
    } else {
      setCursorMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    const now = parseLocalISO(todayISO);
    setCursorYear(now.getFullYear());
    setCursorMonth(now.getMonth());
    setSelectedDate(todayISO);
  };

  const handleSaveCalendarConnection = (e) => {
    e.preventDefault();
    const cleaned = connectDraft.trim();
    setCalendarConfig?.((prev) => ({
      ...(prev || DEFAULT_CALENDAR_CONFIG),
      googleCalendarInput: cleaned,
    }));
    setShowConnectPanel(false);
    if (cleaned) {
      setViewMode('gcal');
    }
  };

  const handleAddEvent = (e) => {
    e.preventDefault();
    const title = newEventForm.title.trim();
    if (!title || !newEventForm.date) return;

    const created = {
      id: createId('ev'),
      title,
      date: newEventForm.date,
      time: newEventForm.time.trim(),
      category: newEventForm.category,
      notes: newEventForm.notes.trim(),
    };

    setRadarEvents?.((prev) => [...(prev || []), created]);
    setSelectedDate(created.date);

    if (newEventForm.openInGcal) {
      window.open(
        buildGoogleCalendarUrl(created),
        '_blank',
        'noopener,noreferrer'
      );
    }

    setNewEventForm({
      title: '',
      date: selectedDate,
      time: '',
      category: 'personal',
      notes: '',
      openInGcal: true,
    });
    setShowNewEventForm(false);
  };

  const handleDeleteEvent = (rawId) => {
    setRadarEvents?.((prev) => (prev || []).filter((e) => e.id !== rawId));
  };

  const handleExportAllIcs = () => {
    const exportable = unifiedEvents.filter((e) => e.date >= todayISO);
    const ics = buildMultiEventIcsContent(
      exportable.length > 0 ? exportable : unifiedEvents
    );
    downloadFile(
      `opus-calendario-${todayISO}.ics`,
      ics,
      'text/calendar;charset=utf-8'
    );
  };

  const handleImportIcsFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const imported = parseIcsContent(text);
      if (imported.length === 0) {
        setImportFeedback('No se encontraron eventos válidos en ese archivo .ics.');
        return;
      }

      let addedCount = 0;
      setRadarEvents?.((prev) => {
        const list = prev || [];
        const existingKeys = new Set(
          list.map(
            (ev) =>
              ev.externalUid ||
              `${ev.date}|${String(ev.title || '').toLowerCase().trim()}`
          )
        );
        const fresh = [];
        for (const item of imported) {
          const k1 = item.externalUid;
          const k2 = `${item.date}|${item.title.toLowerCase().trim()}`;
          if (existingKeys.has(k1) || existingKeys.has(k2)) continue;
          existingKeys.add(k1);
          existingKeys.add(k2);
          fresh.push({
            id: createId('ev'),
            ...item,
          });
        }
        addedCount = fresh.length;
        return [...list, ...fresh];
      });

      setImportFeedback(
        addedCount > 0
          ? `Se importaron ${addedCount} eventos nuevos desde ${file.name}.`
          : `Todos los eventos de ${file.name} ya estaban cargados.`
      );
      window.setTimeout(() => setImportFeedback(''), 4500);
    } catch {
      setImportFeedback('No se pudo leer el archivo .ics.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Calendario
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Agenda unificada de Opus + puente directo con Google Calendar y
            Notion Calendar
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="https://calendar.notion.so"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#24242C] bg-[#0C0C0E] px-3 py-2 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white transition-colors"
            title="Abrir Notion Calendar"
          >
            <ExternalLink className="h-3.5 w-3.5 text-violet-400" />
            <span>Notion Calendar</span>
          </a>

          <a
            href="https://calendar.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#24242C] bg-[#0C0C0E] px-3 py-2 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white transition-colors"
            title="Abrir Google Calendar"
          >
            <ExternalLink className="h-3.5 w-3.5 text-sky-400" />
            <span>Google Calendar</span>
          </a>

          <button
            type="button"
            onClick={() => {
              setNewEventForm((p) => ({ ...p, date: selectedDate }));
              setShowNewEventForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.3} />
            <span>Nuevo evento</span>
          </button>
        </div>
      </header>

      {/* Controls Bar: Switch Opus Calendar vs Live Google/Notion Embed + Sync tools */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex items-center rounded-xl border border-[#1E1E26] bg-[#09090C] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setViewMode('opus')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
              viewMode === 'opus'
                ? 'bg-[#191922] text-white font-medium'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <CalendarIcon className="h-3.5 w-3.5" />
            <span>Agenda Opus</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isGcalLinked) {
                setConnectDraft(cfg.googleCalendarInput || '');
                setShowConnectPanel(true);
              }
              setViewMode('gcal');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
              viewMode === 'gcal'
                ? 'bg-[#191922] text-white font-medium'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Link2 className="h-3.5 w-3.5 text-sky-400" />
            <span>Google / Notion en vivo</span>
            {isGcalLinked && (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <input
            ref={icsInputRef}
            type="file"
            accept=".ics,text/calendar"
            onChange={handleImportIcsFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => icsInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#22222A] bg-[#0C0C0E] px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
            title="Importar eventos exportados desde Google Calendar o Notion Calendar (.ics)"
          >
            <Upload className="h-3.5 w-3.5 text-zinc-400" />
            <span>Importar .ics</span>
          </button>

          <button
            type="button"
            onClick={handleExportAllIcs}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#22222A] bg-[#0C0C0E] px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
            title="Exportar tus eventos de Opus en .ics para Google / Notion / Apple Calendar"
          >
            <Download className="h-3.5 w-3.5 text-zinc-400" />
            <span>Exportar .ics</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setConnectDraft(cfg.googleCalendarInput || '');
              setShowConnectPanel((v) => !v);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
              showConnectPanel
                ? 'border-white/40 bg-white text-black font-medium'
                : 'border-[#22222A] bg-[#0C0C0E] text-zinc-300 hover:border-zinc-500 hover:text-white'
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span>{isGcalLinked ? 'Conexión' : 'Conectar Google/Notion'}</span>
          </button>
        </div>
      </div>

      {importFeedback && (
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          {importFeedback}
        </div>
      )}

      {/* Connection Setup Panel (Google Calendar -> syncs automatically with Notion Calendar) */}
      {showConnectPanel && (
        <form
          onSubmit={handleSaveCalendarConnection}
          className="surface-card p-5 space-y-3.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base text-white">
                Vincular Google Calendar y Notion Calendar
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Notion Calendar usa tu cuenta de Google Calendar en tiempo real:
                al vincular tu calendario de Google acá, ves y agendás eventos
                en ambos al instante.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowConnectPanel(false)}
              className="rounded-lg p-1 text-zinc-500 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-zinc-300">
              Email de Google Calendar, Calendar ID o URL / iframe de inserción
            </label>
            <input
              type="text"
              value={connectDraft}
              onChange={(e) => setConnectDraft(e.target.value)}
              placeholder="Ej. tunombre@gmail.com o https://calendar.google.com/calendar/embed?src=..."
              className="w-full rounded-xl border border-[#222228] bg-[#060608] px-3.5 py-2.5 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
            />
            <p className="text-[11px] text-zinc-500 leading-relaxed">
              Si ya tenés sesión iniciada en Google en este navegador, con tu{' '}
              <span className="text-zinc-300">Gmail</span> alcanza. Para verlo
              también en otros dispositivos sin loguearte, en Google Calendar →
              *Configuración del calendario → Integrar el calendario* copiá el
              enlace de inserción o ID.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.showExams}
                  onChange={(e) =>
                    setCalendarConfig?.((p) => ({
                      ...(p || DEFAULT_CALENDAR_CONFIG),
                      showExams: e.target.checked,
                    }))
                  }
                  className="h-3.5 w-3.5 rounded accent-amber-400"
                />
                <span>Mostrar exámenes</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.showFinance}
                  onChange={(e) =>
                    setCalendarConfig?.((p) => ({
                      ...(p || DEFAULT_CALENDAR_CONFIG),
                      showFinance: e.target.checked,
                    }))
                  }
                  className="h-3.5 w-3.5 rounded accent-teal-400"
                />
                <span>Licitaciones, cupones y suscripciones</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              {cfg.googleCalendarInput && (
                <button
                  type="button"
                  onClick={() => {
                    setConnectDraft('');
                    setCalendarConfig?.((p) => ({
                      ...(p || DEFAULT_CALENDAR_CONFIG),
                      googleCalendarInput: '',
                    }));
                    setViewMode('opus');
                  }}
                  className="rounded-xl border border-[#24242C] px-3 py-2 text-xs text-zinc-400 hover:text-rose-300 cursor-pointer"
                >
                  Desvincular
                </button>
              )}
              <button
                type="submit"
                className="rounded-xl bg-white px-4 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
              >
                Guardar vínculo
              </button>
            </div>
          </div>
        </form>
      )}

      {/* New Event Form (creates in Opus + optionally opens directly in Google/Notion Calendar) */}
      {showNewEventForm && (
        <form
          onSubmit={handleAddEvent}
          className="surface-card p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base text-white">Nuevo evento</h3>
            <button
              type="button"
              onClick={() => setShowNewEventForm(false)}
              className="rounded-lg p-1 text-zinc-500 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <input
              type="text"
              required
              placeholder="Título (ej. Turno médico, Parcial, Reunión, Pelea UFC)"
              value={newEventForm.title}
              onChange={(e) =>
                setNewEventForm((p) => ({ ...p, title: e.target.value }))
              }
              className="sm:col-span-5 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
            />
            <input
              type="date"
              required
              value={newEventForm.date}
              onChange={(e) =>
                setNewEventForm((p) => ({ ...p, date: e.target.value }))
              }
              className="mono-num sm:col-span-3 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-xs text-zinc-200 outline-none"
            />
            <input
              type="time"
              value={newEventForm.time}
              onChange={(e) =>
                setNewEventForm((p) => ({ ...p, time: e.target.value }))
              }
              className="mono-num sm:col-span-2 rounded-xl border border-[#222228] bg-[#060608] px-2.5 py-2 text-xs text-zinc-200 outline-none"
            />
            <select
              value={newEventForm.category}
              onChange={(e) =>
                setNewEventForm((p) => ({ ...p, category: e.target.value }))
              }
              className="sm:col-span-2 rounded-xl border border-[#222228] bg-[#060608] px-2.5 py-2 text-xs text-zinc-200 outline-none"
            >
              {Object.values(EVENT_CATEGORIES).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <input
            type="text"
            placeholder="Notas opcionales (lugar, link, recordatorio...)"
            value={newEventForm.notes}
            onChange={(e) =>
              setNewEventForm((p) => ({ ...p, notes: e.target.value }))
            }
            className="w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={newEventForm.openInGcal}
                onChange={(e) =>
                  setNewEventForm((p) => ({
                    ...p,
                    openInGcal: e.target.checked,
                  }))
                }
                className="h-3.5 w-3.5 rounded accent-sky-400"
              />
              <span>
                Enviar también a Google Calendar (sincroniza con Notion Calendar)
              </span>
            </label>

            <button
              type="submit"
              className="rounded-xl bg-white px-4 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
            >
              Guardar evento
            </button>
          </div>
        </form>
      )}

      {/* ================================================================= */}
      {/* VIEW 1: OPUS UNIFIED MONTHLY CALENDAR                             */}
      {/* ================================================================= */}
      {viewMode === 'opus' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Monthly Grid */}
          <section className="surface-card p-5 lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg text-white">{monthGrid.monthLabel}</h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleJumpToday}
                  className="rounded-lg border border-[#24242C] bg-[#101014] px-2.5 py-1 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
                >
                  Hoy
                </button>
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="Mes anterior"
                  className="rounded-lg border border-[#24242C] bg-[#101014] p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="Mes siguiente"
                  className="rounded-lg border border-[#24242C] bg-[#101014] p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center">
              {WEEKDAY_HEADERS.map((h) => (
                <span key={h} className="text-[11px] text-zinc-500 pb-1">
                  {h}
                </span>
              ))}

              {Array.from({ length: monthGrid.leadingBlanks }).map((_, i) => (
                <div key={`blank_${i}`} />
              ))}

              {monthGrid.days.map((d) => {
                const dayEvents = eventsByDate.get(d.iso) || [];
                const isToday = d.iso === todayISO;
                const isSelected = d.iso === selectedDate;
                return (
                  <button
                    key={d.iso}
                    type="button"
                    onClick={() => setSelectedDate(d.iso)}
                    className={`min-h-[54px] sm:min-h-[68px] rounded-xl border p-1.5 flex flex-col items-center justify-between transition-all cursor-pointer ${
                      isSelected
                        ? 'border-white/60 bg-[#181822]'
                        : isToday
                        ? 'border-sky-500/40 bg-sky-500/[0.06]'
                        : 'border-[#18181E] bg-[#08080A] hover:border-[#2C2C36]'
                    }`}
                  >
                    <span
                      className={`mono-num text-xs ${
                        isSelected || isToday
                          ? 'font-semibold text-white'
                          : 'text-zinc-400'
                      }`}
                    >
                      {d.day}
                    </span>

                    {dayEvents.length > 0 ? (
                      <div className="flex flex-wrap items-center justify-center gap-1 max-w-full">
                        {dayEvents.slice(0, 4).map((ev) => (
                          <span
                            key={ev.id}
                            title={ev.title}
                            className={`h-1.5 w-1.5 rounded-full ${ev.dotClass}`}
                          />
                        ))}
                        {dayEvents.length > 4 && (
                          <span className="mono-num text-[9px] text-zinc-500">
                            +{dayEvents.length - 4}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="h-1.5" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Subtle Legend */}
            <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-[#16161C] text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sky-400" />
                Eventos
              </span>
              {cfg.showExams && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-amber-400" />
                  Exámenes
                </span>
              )}
              {cfg.showFinance && (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-orange-400" />
                    Licitaciones
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-teal-400" />
                    Cupones
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-violet-400" />
                    Suscripciones
                  </span>
                </>
              )}
            </div>
          </section>

          {/* Selected Day Agenda + Upcoming Feed */}
          <aside className="lg:col-span-4 space-y-4">
            <section className="surface-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base text-white">
                    {formatDateHeading(selectedDate)}
                  </h3>
                  <p className="mono-num text-[11px] text-zinc-500">
                    {selectedDate}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNewEventForm((p) => ({ ...p, date: selectedDate }));
                    setShowNewEventForm(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#24242E] bg-[#121218] px-2.5 py-1 text-[11px] text-zinc-200 hover:border-zinc-500 hover:text-white cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>Agendar</span>
                </button>
              </div>

              {selectedDayEvents.length === 0 ? (
                <p className="rounded-xl border border-[#19191E] bg-[#08080A] p-4 text-center text-xs text-zinc-500">
                  Sin eventos cargados para este día.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedDayEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-xl border border-[#1C1C24] bg-[#08080A] p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-md border px-1.5 py-0.5 text-[10px] leading-none ${ev.badgeClass}`}
                            >
                              {ev.sourceLabel}
                            </span>
                            {ev.time && (
                              <span className="mono-num inline-flex items-center gap-0.5 text-[10px] text-zinc-400">
                                <Clock className="h-2.5 w-2.5" />
                                {ev.time}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-medium text-zinc-100 leading-snug">
                            {ev.title}
                          </p>
                          {ev.notes && (
                            <p className="text-[11px] text-zinc-500 leading-snug">
                              {ev.notes}
                            </p>
                          )}
                        </div>

                        {ev.deletable && (
                          <button
                            type="button"
                            onClick={() => handleDeleteEvent(ev.rawId)}
                            className="rounded-md p-1 text-zinc-600 hover:text-rose-400 cursor-pointer shrink-0"
                            title="Eliminar evento"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 pt-1 border-t border-[#15151B]">
                        <a
                          href={buildGoogleCalendarUrl(ev)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#24242E] bg-[#101016] px-2 py-1 text-[10px] text-zinc-300 hover:border-zinc-500 hover:text-white"
                          title="Enviar a Google Calendar (aparece en Notion Calendar)"
                        >
                          <CalendarPlus className="h-3 w-3 text-sky-400" />
                          <span>Google / Notion</span>
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            downloadFile(
                              `${ev.title
                                .toLowerCase()
                                .replace(/[^a-z0-9]+/g, '-')
                                .slice(0, 28)}.ics`,
                              buildIcsContent(ev),
                              'text/calendar;charset=utf-8'
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#22222A] bg-[#0D0D12] px-2 py-1 text-[10px] text-zinc-400 hover:text-white cursor-pointer"
                        >
                          <Download className="h-3 w-3" />
                          <span>.ics</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Próximos eventos */}
            <section className="surface-card p-4 space-y-2.5">
              <p className="text-xs font-medium text-zinc-300">
                Próximos en tu agenda
              </p>
              {upcomingEvents.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No hay eventos próximos registrados.
                </p>
              ) : (
                <div className="divide-y divide-[#15151B]">
                  {upcomingEvents.map((ev) => (
                    <button
                      key={`up_${ev.id}`}
                      type="button"
                      onClick={() => {
                        const dt = parseLocalISO(ev.date);
                        setCursorYear(dt.getFullYear());
                        setCursorMonth(dt.getMonth());
                        setSelectedDate(ev.date);
                      }}
                      className="w-full flex items-center justify-between gap-2 py-2 text-left hover:text-white transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${ev.dotClass}`}
                        />
                        <span className="text-xs text-zinc-200 truncate">
                          {ev.title}
                        </span>
                      </div>
                      <span className="mono-num text-[10px] text-zinc-500 shrink-0">
                        {formatShortDate(ev.date)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </aside>
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 2: LIVE GOOGLE CALENDAR EMBED (SYNCED WITH NOTION CALENDAR)  */}
      {/* ================================================================= */}
      {viewMode === 'gcal' && (
        <section className="surface-card overflow-hidden">
          {isGcalLinked ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#18181E] bg-[#0A0A0E] px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span className="text-xs font-medium text-zinc-200">
                    Google Calendar en vivo (sincronizado con Notion Calendar)
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {['MONTH', 'WEEK', 'AGENDA'].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        setCalendarConfig?.((p) => ({
                          ...(p || DEFAULT_CALENDAR_CONFIG),
                          embedMode: m,
                        }))
                      }
                      className={`rounded-lg border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                        (cfg.embedMode || 'MONTH') === m
                          ? 'border-white/35 bg-white text-black font-medium'
                          : 'border-[#24242C] bg-[#121216] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {m === 'MONTH' ? 'Mes' : m === 'WEEK' ? 'Semana' : 'Agenda'}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarConfig?.((p) => ({
                        ...(p || DEFAULT_CALENDAR_CONFIG),
                        darkEmbed: !cfg.darkEmbed,
                      }))
                    }
                    className="rounded-lg border border-[#24242C] bg-[#121216] px-2.5 py-1 text-[11px] text-zinc-300 hover:text-white cursor-pointer"
                  >
                    {cfg.darkEmbed ? 'Tema oscuro' : 'Tema claro'}
                  </button>
                </div>
              </div>

              <div className="relative w-full h-[640px] bg-[#0C0C0E] overflow-hidden">
                <iframe
                  title="Google Calendar"
                  src={embedUrl}
                  className="w-full h-full border-0"
                  style={
                    cfg.darkEmbed
                      ? { filter: 'invert(0.92) hue-rotate(180deg) contrast(0.95)' }
                      : undefined
                  }
                />
              </div>
            </>
          ) : (
            <div className="p-8 text-center space-y-3">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-[#24242E] bg-[#121218] text-sky-400">
                <CalendarIcon className="h-5 w-5" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="text-base text-white">
                  Conectá tu Google Calendar y Notion Calendar
                </h3>
                <p className="text-xs text-zinc-500 leading-relaxed">
                  Pegá tu Gmail o el enlace de inserción de Google Calendar para
                  ver tu calendario en vivo dentro de Opus (como Notion Calendar
                  sincroniza con Google Calendar, ves todo unificado).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowConnectPanel(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>Vincular ahora</span>
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
