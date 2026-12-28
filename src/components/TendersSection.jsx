import { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  Clock,
  Download,
  Landmark,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildGoogleCalendarUrl,
  buildIcsContent,
  getEventDaysRemaining,
} from '../utils/calendarBridge.js';
import {
  createId,
  downloadFile,
  getTodayISO,
} from '../utils/storage.js';

export const TENDER_TYPES = {
  tesoro: {
    id: 'tesoro',
    label: 'Tesoro',
    badgeClass: 'border-orange-500/25 bg-orange-500/10 text-orange-300',
  },
  on: {
    id: 'on',
    label: 'ON',
    badgeClass: 'border-indigo-500/25 bg-indigo-500/10 text-indigo-300',
  },
};

export const TENDER_STATUSES = {
  evaluando: {
    id: 'evaluando',
    label: 'Evaluando',
    badgeClass: 'border-zinc-500/30 bg-zinc-500/10 text-zinc-300',
    next: 'licitado',
  },
  licitado: {
    id: 'licitado',
    label: 'Licitado',
    badgeClass: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
    next: 'adjudicado',
  },
  adjudicado: {
    id: 'adjudicado',
    label: 'Adjudicado',
    badgeClass: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
    next: 'evaluando',
  },
};

function formatDateDM(iso) {
  if (!iso) return 'Sin fecha';
  const [y, m, d] = String(iso).split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y.slice(-2)}`;
}

function buildCalendarEventFromTender(tender) {
  const typeLabel = TENDER_TYPES[tender.type]?.label || 'Licitación';
  const statusLabel = TENDER_STATUSES[tender.status]?.label || 'Evaluando';
  const detailLines = [
    `Emisión primaria (${typeLabel})`,
    tender.currency ? `Moneda: ${tender.currency}` : null,
    tender.estimatedRate ? `Tasa / TNA estimada: ${tender.estimatedRate}` : null,
    `Estado: ${statusLabel}`,
    tender.notes?.trim() || null,
  ].filter(Boolean);

  return {
    id: tender.id,
    title: `Cierre Licitación: ${tender.name}`,
    date: tender.closingDate || getTodayISO(),
    time: tender.closingTime || '15:00',
    category: 'otro',
    notes: detailLines.join('\n'),
  };
}

export default function TendersSection({ tenders = [], onChangeTenders }) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    name: '',
    type: 'tesoro',
    closingDate: getTodayISO(),
    closingTime: '15:00',
    currency: 'ARS',
    estimatedRate: '',
    status: 'evaluando',
    notes: '',
  });

  const sortedTenders = useMemo(() => {
    const list = [...(tenders || [])];
    list.sort((a, b) => {
      const aDone = a.status === 'adjudicado' ? 1 : 0;
      const bDone = b.status === 'adjudicado' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      const dateCmp = String(a.closingDate || '9999-99-99').localeCompare(
        String(b.closingDate || '9999-99-99')
      );
      if (dateCmp !== 0) return dateCmp;
      return String(a.closingTime || '23:59').localeCompare(
        String(b.closingTime || '23:59')
      );
    });
    return list;
  }, [tenders]);

  const resetForm = () => {
    setForm({
      name: '',
      type: 'tesoro',
      closingDate: getTodayISO(),
      closingTime: '15:00',
      currency: 'ARS',
      estimatedRate: '',
      status: 'evaluando',
      notes: '',
    });
    setEditingId(null);
    setShowForm(false);
  };

  const handleOpenEdit = (t) => {
    setEditingId(t.id);
    setForm({
      name: t.name || '',
      type: t.type || 'tesoro',
      closingDate: t.closingDate || getTodayISO(),
      closingTime: t.closingTime || '15:00',
      currency: t.currency || 'ARS',
      estimatedRate: t.estimatedRate || '',
      status: t.status || 'evaluando',
      notes: t.notes || '',
    });
    setShowForm(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return;

    const payload = {
      id: editingId || createId('tender'),
      name,
      type: form.type === 'on' ? 'on' : 'tesoro',
      closingDate: form.closingDate || getTodayISO(),
      closingTime: form.closingTime || '15:00',
      currency: form.currency || 'ARS',
      estimatedRate: form.estimatedRate.trim(),
      status: TENDER_STATUSES[form.status] ? form.status : 'evaluando',
      notes: form.notes.trim(),
    };

    onChangeTenders((prev) => {
      const list = prev || [];
      if (editingId) {
        return list.map((item) => (item.id === editingId ? payload : item));
      }
      return [payload, ...list];
    });
    resetForm();
  };

  const handleCycleStatus = (id) => {
    onChangeTenders((prev) =>
      (prev || []).map((item) => {
        if (item.id !== id) return item;
        const cur = TENDER_STATUSES[item.status] || TENDER_STATUSES.evaluando;
        return { ...item, status: cur.next };
      })
    );
  };

  const handleDelete = (id) => {
    onChangeTenders((prev) => (prev || []).filter((item) => item.id !== id));
    if (editingId === id) resetForm();
  };

  const handleSendToGoogleCalendar = (tender) => {
    const url = buildGoogleCalendarUrl(buildCalendarEventFromTender(tender));
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleDownloadIcs = (tender) => {
    const ics = buildIcsContent(buildCalendarEventFromTender(tender));
    const slug = String(tender.name || 'licitacion')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 32);
    downloadFile(ics, `licitacion-${slug}.ics`, 'text/calendar;charset=utf-8');
  };

  const todayISO = getTodayISO();

  return (
    <section className="surface-card overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#18181E] bg-[#0A0A0E] px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#22222C] bg-[#121218] text-zinc-300">
            <Landmark className="h-4 w-4" strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="text-base text-white leading-tight">
              Licitaciones
            </h3>
            <p className="text-[11px] text-zinc-500">
              Agenda de emisiones primarias del Tesoro y ONs
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (showForm) resetForm();
            else setShowForm(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
        >
          {showForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          <span>{showForm ? 'Cerrar' : 'Nueva licitación'}</span>
        </button>
      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="border-b border-[#1A1A22] bg-[#07070A] p-4 space-y-3"
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-6">
            <input
              type="text"
              required
              placeholder="Nombre / Emisor (ej. LECAP S30Y6, ON YPF XXXIV)"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              className="sm:col-span-3 rounded-xl border border-[#222228] bg-[#0C0C0E] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
            />

            <select
              value={form.type}
              onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
              className="rounded-xl border border-[#222228] bg-[#0C0C0E] px-2.5 py-2 text-xs text-zinc-200 outline-none"
            >
              <option value="tesoro">Tipo: Tesoro</option>
              <option value="on">Tipo: ON</option>
            </select>

            <select
              value={form.currency}
              onChange={(e) =>
                setForm((p) => ({ ...p, currency: e.target.value }))
              }
              className="rounded-xl border border-[#222228] bg-[#0C0C0E] px-2.5 py-2 text-xs text-zinc-200 outline-none"
            >
              <option value="ARS">ARS</option>
              <option value="USD">USD (MEP/CCL)</option>
              <option value="USD Linked">USD Linked</option>
            </select>

            <select
              value={form.status}
              onChange={(e) =>
                setForm((p) => ({ ...p, status: e.target.value }))
              }
              className="rounded-xl border border-[#222228] bg-[#0C0C0E] px-2.5 py-2 text-xs text-zinc-200 outline-none"
            >
              <option value="evaluando">Evaluando</option>
              <option value="licitado">Licitado</option>
              <option value="adjudicado">Adjudicado</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
            <div className="sm:col-span-2">
              <label className="block text-[10px] text-zinc-500 mb-1">
                Fecha de cierre
              </label>
              <input
                type="date"
                required
                value={form.closingDate}
                onChange={(e) =>
                  setForm((p) => ({ ...p, closingDate: e.target.value }))
                }
                className="mono-num w-full rounded-xl border border-[#222228] bg-[#0C0C0E] px-3 py-2 text-xs text-white outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] text-zinc-500 mb-1">
                Hora corte
              </label>
              <input
                type="time"
                value={form.closingTime}
                onChange={(e) =>
                  setForm((p) => ({ ...p, closingTime: e.target.value }))
                }
                className="mono-num w-full rounded-xl border border-[#222228] bg-[#0C0C0E] px-2.5 py-2 text-xs text-white outline-none"
              />
            </div>

            <div className="col-span-2 sm:col-span-2">
              <label className="block text-[10px] text-zinc-500 mb-1">
                Tasa / TNA estimada
              </label>
              <input
                type="text"
                placeholder="Ej. 38% TNA · 8% anual"
                value={form.estimatedRate}
                onChange={(e) =>
                  setForm((p) => ({ ...p, estimatedRate: e.target.value }))
                }
                className="mono-num w-full rounded-xl border border-[#222228] bg-[#0C0C0E] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
              />
            </div>

            <div className="col-span-2 sm:col-span-1 flex items-end">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{editingId ? 'Guardar' : 'Agendar'}</span>
              </button>
            </div>
          </div>

          <input
            type="text"
            placeholder="Notas opcionales (ej. monto mínimo, vencimiento, broker...)"
            value={form.notes}
            onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            className="w-full rounded-xl border border-[#222228] bg-[#0C0C0E] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
          />
        </form>
      )}

      {/* List */}
      {sortedTenders.length === 0 ? (
        <div className="p-6 text-center space-y-1">
          <p className="text-xs text-zinc-400">
            No tenés licitaciones agendadas todavía.
          </p>
          <p className="text-[11px] text-zinc-500">
            Cargá emisiones del Tesoro u ONs para seguir la hora de corte y
            mandarlas a Google Calendar / Notion Calendar.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#15151B]">
          {sortedTenders.map((t) => {
            const typeMeta = TENDER_TYPES[t.type] || TENDER_TYPES.tesoro;
            const statusMeta =
              TENDER_STATUSES[t.status] || TENDER_STATUSES.evaluando;
            const days = getEventDaysRemaining(t.closingDate, todayISO);
            const isPast = days !== null && days < 0;
            const isToday = days === 0;
            const isSoon = days !== null && days > 0 && days <= 3;

            const countdownText =
              days === null
                ? ''
                : isToday
                ? 'Cierra hoy'
                : days === 1
                ? 'Mañana'
                : days > 1
                ? `En ${days}d`
                : `Hace ${Math.abs(days)}d`;

            return (
              <div
                key={t.id}
                className={`flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between px-4 py-3.5 hover:bg-[#101015] transition-colors ${
                  t.status === 'adjudicado' ? 'opacity-75' : ''
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-medium text-white">
                      {t.name}
                    </span>
                    <span
                      className={`rounded-md border px-1.5 py-0.5 text-[10px] leading-none ${typeMeta.badgeClass}`}
                    >
                      {typeMeta.label}
                    </span>
                    <span className="mono-num rounded-md border border-[#24242E] bg-[#121216] px-1.5 py-0.5 text-[10px] text-zinc-300">
                      {t.currency}
                    </span>
                    {t.estimatedRate && (
                      <span className="mono-num rounded-md border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-300">
                        {t.estimatedRate}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-zinc-500">
                    <span className="mono-num inline-flex items-center gap-1 text-zinc-300">
                      <Clock className="h-3 w-3 text-zinc-500" />
                      {formatDateDM(t.closingDate)}
                      {t.closingTime ? ` · ${t.closingTime} hs` : ''}
                    </span>
                    {countdownText && (
                      <span
                        className={`mono-num ${
                          isToday
                            ? 'text-amber-300 font-medium'
                            : isSoon
                            ? 'text-sky-300'
                            : isPast
                            ? 'text-zinc-600'
                            : 'text-zinc-500'
                        }`}
                      >
                        {countdownText}
                      </span>
                    )}
                    {t.notes && (
                      <span className="truncate max-w-[260px] text-zinc-500">
                        · {t.notes}
                      </span>
                    )}
                  </div>
                </div>

                {/* Right Controls: Status Cycle + Calendar Bridge + Edit/Delete */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCycleStatus(t.id)}
                    title="Tocá para cambiar estado (Evaluando → Licitado → Adjudicado)"
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${statusMeta.badgeClass}`}
                  >
                    {statusMeta.label}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSendToGoogleCalendar(t)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#24242E] bg-[#121218] px-2.5 py-1 text-[11px] text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
                    title="Abrir en Google Calendar (sincroniza con Notion Calendar)"
                  >
                    <CalendarPlus className="h-3 w-3 text-sky-400" />
                    <span>Calendar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadIcs(t)}
                    className="rounded-lg border border-[#22222A] bg-[#0D0D12] p-1.5 text-zinc-400 hover:border-zinc-500 hover:text-white cursor-pointer"
                    title="Descargar archivo .ics"
                    aria-label="Descargar .ics"
                  >
                    <Download className="h-3 w-3" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenEdit(t)}
                    className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
                    title="Editar licitación"
                    aria-label="Editar licitación"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(t.id)}
                    className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                    title="Eliminar licitación"
                    aria-label="Eliminar licitación"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
