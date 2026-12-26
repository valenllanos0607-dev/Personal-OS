import { getTodayISO, parseLocalISO } from './storage.js';

export const EVENT_CATEGORIES = {
  deporte: {
    id: 'deporte',
    label: 'Deporte / UFC',
    badgeClass: 'border-rose-500/25 bg-rose-500/10 text-rose-300',
    dotClass: 'bg-rose-400',
  },
  estreno: {
    id: 'estreno',
    label: 'Estreno / Cultura',
    badgeClass: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
    dotClass: 'bg-emerald-400',
  },
  viaje: {
    id: 'viaje',
    label: 'Viaje',
    badgeClass: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
    dotClass: 'bg-sky-400',
  },
  personal: {
    id: 'personal',
    label: 'Cumpleaños / Social',
    badgeClass: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
    dotClass: 'bg-amber-400',
  },
  otro: {
    id: 'otro',
    label: 'Otro',
    badgeClass: 'border-[#2A2A34] bg-[#14141A] text-zinc-300',
    dotClass: 'bg-zinc-400',
  },
};

export function getEventDaysRemaining(dateISO, todayISO = getTodayISO()) {
  if (!dateISO) return null;
  const target = parseLocalISO(dateISO);
  const today = parseLocalISO(todayISO);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatEventCountdown(event, todayISO = getTodayISO()) {
  if (!event?.date) return 'Sin fecha';
  const days = getEventDaysRemaining(event.date, todayISO);
  const d = parseLocalISO(event.date);
  const weekday = new Intl.DateTimeFormat('es-AR', { weekday: 'short' })
    .format(d)
    .replace('.', '');
  const capWeekday = weekday.charAt(0).toUpperCase() + weekday.slice(1);

  let lead;
  if (days === 0) lead = 'Hoy';
  else if (days === 1) lead = 'Mañana';
  else if (days > 1) lead = `En ${days} días`;
  else if (days === -1) lead = 'Ayer';
  else lead = `Hace ${Math.abs(days)} días`;

  if (event.time) {
    return `${lead} · ${capWeekday} ${event.time}`;
  }
  return `${lead} · ${capWeekday}`;
}

export function getSortedUpcomingEvents(events = [], todayISO = getTodayISO()) {
  return [...(events || [])]
    .filter((ev) => (ev.date || '') >= todayISO)
    .sort((a, b) => {
      const dateCmp = (a.date || '').localeCompare(b.date || '');
      if (dateCmp !== 0) return dateCmp;
      return (a.time || '99:99').localeCompare(b.time || '99:99');
    });
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatLocalCompactDate(d) {
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
}

function formatLocalCompactDateTime(d) {
  return `${formatLocalCompactDate(d)}T${pad2(d.getHours())}${pad2(d.getMinutes())}00`;
}

function computeEventDateBounds(event) {
  const base = parseLocalISO(event.date || getTodayISO());
  if (event.time && /^\d{1,2}:\d{2}$/.test(event.time.trim())) {
    const [hh, mm] = event.time.trim().split(':').map(Number);
    const start = new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate(),
      hh,
      mm,
      0
    );
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000); // default 2h block
    return {
      allDay: false,
      startStr: formatLocalCompactDateTime(start),
      endStr: formatLocalCompactDateTime(end),
    };
  }

  const nextDay = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1);
  return {
    allDay: true,
    startStr: formatLocalCompactDate(base),
    endStr: formatLocalCompactDate(nextDay),
  };
}

/**
 * Generates a Google Calendar pre-filled template URL (syncs automatically with Notion Calendar).
 */
export function buildGoogleCalendarUrl(event) {
  const bounds = computeEventDateBounds(event);
  const catLabel = EVENT_CATEGORIES[event.category]?.label || 'Evento';
  const detailsParts = [
    event.notes?.trim(),
    `Categoría: ${catLabel} · Agendado desde Opus`,
  ].filter(Boolean);

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title || 'Evento Opus',
    dates: `${bounds.startStr}/${bounds.endStr}`,
    details: detailsParts.join('\n\n'),
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcsText(str = '') {
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Generates a standard RFC 5545 .ics calendar file (Notion Calendar, Apple Calendar, Google Calendar).
 */
export function buildIcsContent(event) {
  const bounds = computeEventDateBounds(event);
  const now = new Date();
  const dtStamp = `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(
    now.getUTCDate()
  )}T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(
    now.getUTCSeconds()
  )}Z`;

  const catLabel = EVENT_CATEGORIES[event.category]?.label || 'Evento';
  const uid = `${event.id || Date.now()}@opus.app`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Opus//Radar de Eventos//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    bounds.allDay
      ? `DTSTART;VALUE=DATE:${bounds.startStr}`
      : `DTSTART:${bounds.startStr}`,
    bounds.allDay
      ? `DTEND;VALUE=DATE:${bounds.endStr}`
      : `DTEND:${bounds.endStr}`,
    `SUMMARY:${escapeIcsText(event.title || 'Evento Opus')}`,
    `CATEGORIES:${escapeIcsText(catLabel)}`,
    ...(event.notes?.trim()
      ? [`DESCRIPTION:${escapeIcsText(event.notes.trim())}`]
      : []),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ];

  return lines.join('\r\n');
}
