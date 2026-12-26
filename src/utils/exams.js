import { getTodayISO, parseLocalISO } from './storage.js';

export const EXAM_TYPES = {
  Parcial: {
    id: 'Parcial',
    label: 'Parcial',
    badgeClass: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
    dotClass: 'bg-amber-400',
  },
  Final: {
    id: 'Final',
    label: 'Final',
    badgeClass: 'border-rose-500/25 bg-rose-500/10 text-rose-300',
    dotClass: 'bg-rose-400',
  },
  Entrega: {
    id: 'Entrega',
    label: 'Entrega',
    badgeClass: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
    dotClass: 'bg-sky-400',
  },
};

export function getExamDaysRemaining(examDateISO, todayISO = getTodayISO()) {
  if (!examDateISO) return null;
  const target = parseLocalISO(examDateISO);
  const today = parseLocalISO(todayISO);
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function formatDaysCountdown(days) {
  if (days === null || days === undefined) return 'Sin fecha';
  if (days === 0) return 'Es hoy';
  if (days === 1) return 'Falta 1 día';
  if (days > 1) return `Faltan ${days} días`;
  if (days === -1) return 'Fue ayer';
  return `Hace ${Math.abs(days)} días`;
}

/**
 * Computes real studied seconds for a given exam from WorkPulse saved logs + live session.
 */
export function getExamStudiedSeconds(examId, workPulse, nowMs = Date.now()) {
  if (!examId) return 0;
  let totalSec = 0;
  for (const log of workPulse?.logs || []) {
    if (log.state === 'trabajo' && log.examId === examId) {
      totalSec += Number(log.durationSec) || 0;
    }
  }
  if (
    workPulse?.active &&
    workPulse.active.state === 'trabajo' &&
    workPulse.active.examId === examId
  ) {
    totalSec += Math.max(
      0,
      Math.floor((nowMs - workPulse.active.startedAt) / 1000)
    );
  }
  return totalSec;
}

export function getExamStudiedHours(exam, workPulse, nowMs = Date.now()) {
  if (!exam) return 0;
  const loggedHours = getExamStudiedSeconds(exam.id, workPulse, nowMs) / 3600;
  const manual = Number(exam.manualHours) || 0;
  return Number((loggedHours + manual).toFixed(1));
}

export function formatHoursValue(hours) {
  const num = Number(hours) || 0;
  if (Math.abs(num - Math.round(num)) < 0.05) {
    return String(Math.round(num));
  }
  return num.toFixed(1).replace('.', ',');
}

/**
 * Returns sorted active (non-completed) exams ordered by nearest date first.
 */
export function getSortedActiveExams(exams = []) {
  return [...(exams || [])]
    .filter((e) => !e.completed)
    .sort((a, b) => (a.date || '9999-12-31').localeCompare(b.date || '9999-12-31'));
}

/**
 * Returns the nearest upcoming exam (today or future; falls back to nearest active).
 */
export function getNearestExam(exams = [], todayISO = getTodayISO()) {
  const active = getSortedActiveExams(exams);
  if (active.length === 0) return null;
  const upcoming = active.find((e) => (e.date || '') >= todayISO);
  return upcoming || active[0];
}
