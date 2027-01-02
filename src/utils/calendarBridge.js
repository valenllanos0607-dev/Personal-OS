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

/**
 * Generates a multi-event RFC 5545 .ics calendar file for batch importing
 * into Google Calendar, Notion Calendar, or Apple Calendar.
 */
export function buildMultiEventIcsContent(events = []) {
  const now = new Date();
  const dtStamp = `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(
    now.getUTCDate()
  )}T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(
    now.getUTCSeconds()
  )}Z`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Opus//Calendario Personal//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Opus',
    'X-WR-TIMEZONE:America/Argentina/Buenos_Aires',
  ];

  for (const ev of events || []) {
    if (!ev?.date) continue;
    const bounds = computeEventDateBounds(ev);
    const catLabel = EVENT_CATEGORIES[ev.category]?.label || ev.sourceLabel || 'Opus';
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.id || `${ev.date}-${Math.random().toString(36).slice(2)}`}@opus.app`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(
      bounds.allDay
        ? `DTSTART;VALUE=DATE:${bounds.startStr}`
        : `DTSTART:${bounds.startStr}`
    );
    lines.push(
      bounds.allDay
        ? `DTEND;VALUE=DATE:${bounds.endStr}`
        : `DTEND:${bounds.endStr}`
    );
    lines.push(`SUMMARY:${escapeIcsText(ev.title || 'Evento Opus')}`);
    lines.push(`CATEGORIES:${escapeIcsText(catLabel)}`);
    if (ev.notes?.trim()) {
      lines.push(`DESCRIPTION:${escapeIcsText(ev.notes.trim())}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR', '');
  return lines.join('\r\n');
}

function unescapeIcsText(str = '') {
  return String(str)
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

/**
 * Parses an RFC 5545 .ics export (from Google Calendar, Notion Calendar, or Apple Calendar)
 * into Opus event objects `{ title, date, time, notes, category, externalUid }`.
 */
export function parseIcsContent(icsText = '') {
  if (!icsText || typeof icsText !== 'string') return [];
  // Unfold folded lines (CRLF + space/tab)
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1);
  const parsed = [];

  for (const block of blocks) {
    const body = block.split(/END:VEVENT/i)[0] || '';
    const lines = body.split(/\r?\n/);

    let summary = '';
    let dtstart = '';
    let description = '';
    let uid = '';

    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const keyPart = line.slice(0, colonIdx).toUpperCase();
      const valPart = line.slice(colonIdx + 1).trim();
      const baseKey = keyPart.split(';')[0];

      if (baseKey === 'SUMMARY') summary = unescapeIcsText(valPart);
      else if (baseKey === 'DTSTART') dtstart = valPart;
      else if (baseKey === 'DESCRIPTION') description = unescapeIcsText(valPart);
      else if (baseKey === 'UID') uid = valPart;
    }

    if (!summary || !dtstart) continue;

    // Parse YYYYMMDD or YYYYMMDDTHHMMSS(Z)
    const m = dtstart.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?/);
    if (!m) continue;

    let dateISO = `${m[1]}-${m[2]}-${m[3]}`;
    let timeStr = '';

    if (m[4] && m[5]) {
      if (m[7] === 'Z') {
        const utcDate = new Date(
          Date.UTC(
            Number(m[1]),
            Number(m[2]) - 1,
            Number(m[3]),
            Number(m[4]),
            Number(m[5]),
            Number(m[6] || 0)
          )
        );
        dateISO = `${utcDate.getFullYear()}-${pad2(utcDate.getMonth() + 1)}-${pad2(
          utcDate.getDate()
        )}`;
        timeStr = `${pad2(utcDate.getHours())}:${pad2(utcDate.getMinutes())}`;
      } else {
        timeStr = `${m[4]}:${m[5]}`;
      }
    }

    parsed.push({
      externalUid: uid || `${dateISO}-${summary}`,
      title: summary,
      date: dateISO,
      time: timeStr,
      category: 'otro',
      notes: description,
      source: 'gcal_import',
    });
  }

  return parsed;
}

/**
 * Extracts a clean Google Calendar embed URL from:
 * - A raw Calendar ID / Gmail address (e.g. `usuario@gmail.com` or `abc@group.calendar.google.com`)
 * - A full `https://calendar.google.com/calendar/embed?...` URL
 * - An `<iframe src="https://calendar.google.com/calendar/embed?...">` HTML snippet
 */
export function buildGoogleCalendarEmbedUrl({
  input = '',
  mode = 'AGENDA', // 'MONTH' | 'WEEK' | 'AGENDA'
  timeZone = 'America/Argentina/Buenos_Aires',
} = {}) {
  const raw = String(input || '').trim();
  if (!raw) return '';

  // Extract src="..." if user pasted an iframe HTML snippet
  let cleaned = raw;
  const iframeMatch = raw.match(/src=["']([^"']+)["']/i);
  if (iframeMatch?.[1]) {
    cleaned = iframeMatch[1].replace(/&amp;/g, '&').trim();
  }

  try {
    if (/^https?:\/\/calendar\.google\.com\/calendar\/embed/i.test(cleaned)) {
      const url = new URL(cleaned);
      if (mode) url.searchParams.set('mode', mode);
      if (!url.searchParams.get('ctz')) url.searchParams.set('ctz', timeZone);
      url.searchParams.set('showTitle', '0');
      url.searchParams.set('showPrint', '0');
      url.searchParams.set('showTabs', '0');
      url.searchParams.set('showCalendars', '0');
      url.searchParams.set('showTz', '0');
      return url.toString();
    }
  } catch {
    // Fall through to ID-based builder
  }

  // Treat input as one or more comma-separated Calendar IDs (e.g. Gmail address)
  const ids = cleaned
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (ids.length === 0) return '';

  const params = new URLSearchParams({
    ctz: timeZone,
    mode: mode || 'AGENDA',
    wkst: '2', // Monday start
    showTitle: '0',
    showPrint: '0',
    showTabs: '0',
    showCalendars: '0',
    showTz: '0',
    bgcolor: '#0c0c0e',
  });

  const srcQuery = ids.map((id) => `src=${encodeURIComponent(id)}`).join('&');
  return `https://calendar.google.com/calendar/embed?${srcQuery}&${params.toString()}`;
}
