import { getDaySessions } from '../data/trainingTaxonomy.js';
import { getTodayISO, offsetDaysISO, parseLocalISO } from './storage.js';

/**
 * Computes sRPE load for a single training session: Duration (min) x RPE (1-10).
 */
export function computeSessionLoad(session) {
  if (!session) return 0;
  const dur = Number(session.durationMin) || 0;
  const rpe = Number(session.rpe) || 0;
  if (dur <= 0 || rpe <= 0) return 0;
  return Math.round(dur * rpe);
}

/**
 * Computes total daily sRPE load across all sessions in a day log.
 */
export function computeDayLoad(dayLog) {
  return getDaySessions(dayLog).reduce(
    (sum, s) => sum + computeSessionLoad(s),
    0
  );
}

/**
 * Computes acute (7d) sRPE load, 4-week chronic weekly average, simplified ACWR,
 * fatigue status classification, and 7-day bar chart series.
 */
export function computeWeeklyLoadMetrics(trainingLogs = {}) {
  const logs = trainingLogs || {};

  // Build 28-day daily loads: index 0 is 27 days ago, index 27 is today
  const dayLoads28 = [];
  for (let i = 27; i >= 0; i--) {
    const iso = offsetDaysISO(-i);
    const log = logs[iso] || null;
    const sessions = getDaySessions(log);
    const load = sessions.reduce((s, ses) => s + computeSessionLoad(ses), 0);
    const minutes = sessions.reduce(
      (s, ses) => s + (Number(ses.durationMin) || 0),
      0
    );
    dayLoads28.push({
      date: iso,
      load,
      minutes,
      sessionsCount: sessions.length,
    });
  }

  // 4 weekly buckets: w3 (oldest) -> w0 (current 7 days)
  const weekBuckets = [0, 1, 2, 3].map((idx) => {
    const slice = dayLoads28.slice(idx * 7, idx * 7 + 7);
    return slice.reduce((sum, d) => sum + d.load, 0);
  });

  const acuteLoad = weekBuckets[3];
  const priorWeeksTotal = weekBuckets[0] + weekBuckets[1] + weekBuckets[2];
  const hasBaseline = priorWeeksTotal > 0;

  // Use 4-week rolling average when prior history exists (avoid false overload on week 1)
  const activeWeeksCount = Math.max(
    1,
    weekBuckets.filter((w) => w > 0).length
  );
  const chronicWeeklyAvg = hasBaseline
    ? Math.round(
        (weekBuckets[0] + weekBuckets[1] + weekBuckets[2] + weekBuckets[3]) /
          activeWeeksCount
      )
    : acuteLoad;

  const acwr =
    chronicWeeklyAvg > 0
      ? Number((acuteLoad / chronicWeeklyAvg).toFixed(2))
      : 0;
  const deltaPct =
    chronicWeeklyAvg > 0
      ? Math.round(((acuteLoad - chronicWeeklyAvg) / chronicWeeklyAvg) * 100)
      : 0;

  // Status classification with subtle micro-accent styling
  let status;
  if (
    acuteLoad === 0 ||
    (hasBaseline && acwr < 0.8) ||
    (!hasBaseline && acuteLoad < 600)
  ) {
    status = {
      id: 'low',
      label: 'Recuperación / Baja',
      badgeClass: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
      dotClass: 'bg-sky-400',
      barColor: '#38BDF8',
      hint:
        acuteLoad === 0
          ? 'Registrá duración y RPE en tus turnos para activar el índice de carga.'
          : 'Volumen liviano esta semana · ideal para descarga o recuperar frescura.',
    };
  } else if (
    (hasBaseline && acwr > 1.3) ||
    (!hasBaseline && acuteLoad > 2600)
  ) {
    status = {
      id: 'high',
      label: 'Fatiga alta / Riesgo de sobrecarga',
      badgeClass: 'border-rose-500/25 bg-rose-500/10 text-rose-300',
      dotClass: 'bg-rose-400',
      barColor: '#FB7185',
      hint:
        'Pico agudo alto frente a tu base · regulá volumen o descanso antes de sparring pesado.',
    };
  } else {
    status = {
      id: 'optimal',
      label: 'Zona óptima',
      badgeClass: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
      dotClass: 'bg-emerald-400',
      barColor: '#34D399',
      hint: 'Carga bien dosificada frente a tu promedio de las últimas 4 semanas.',
    };
  }

  // Last 7 days bar series
  const last7 = dayLoads28.slice(21).map((d) => {
    const shortDay = new Intl.DateTimeFormat('es-AR', {
      weekday: 'short',
    })
      .format(parseLocalISO(d.date))
      .replace('.', '')
      .slice(0, 3);
    return {
      ...d,
      label: shortDay,
      isToday: d.date === getTodayISO(),
    };
  });

  const totalWeekMinutes = last7.reduce((s, d) => s + d.minutes, 0);
  const totalWeekSessions = last7.reduce((s, d) => s + d.sessionsCount, 0);

  return {
    acuteLoad,
    chronicWeeklyAvg,
    hasBaseline,
    acwr,
    deltaPct,
    status,
    dailyBars: last7,
    totalWeekMinutes,
    totalWeekSessions,
  };
}
