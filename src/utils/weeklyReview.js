import { computeWeeklyLoadMetrics } from './trainingLoad.js';
import {
  formatARS,
  formatShortDate,
  getTodayISO,
  offsetDaysISO,
  toLocalISO,
} from './storage.js';

function formatHoursDecimal(seconds) {
  const hours = Math.max(0, Number(seconds) || 0) / 3600;
  return Number(hours.toFixed(1));
}

export function computeWeeklyReviewMetrics({
  workPulse,
  nowMs = Date.now(),
  finance,
  habits = [],
  trainingLogs = {},
  nightJournal = {},
}) {
  const todayISO = getTodayISO();
  const startISO = offsetDaysISO(-6);

  // 1. Focus (WorkPulse) last 7 days
  const allLogs = [...(workPulse?.logs || [])];
  if (workPulse?.active) {
    const liveSec = Math.max(
      0,
      Math.floor((nowMs - workPulse.active.startedAt) / 1000)
    );
    if (liveSec > 0) {
      allLogs.push({
        state: workPulse.active.state,
        date: toLocalISO(new Date(workPulse.active.startedAt)),
        durationSec: liveSec,
      });
    }
  }

  let workSec = 0;
  let distSec = 0;
  let restSec = 0;
  for (const l of allLogs) {
    if (l.date >= startISO && l.date <= todayISO) {
      if (l.state === 'trabajo') workSec += Number(l.durationSec) || 0;
      else if (l.state === 'distraccion') distSec += Number(l.durationSec) || 0;
      else if (l.state === 'descanso') restSec += Number(l.durationSec) || 0;
    }
  }
  const focusDenom = workSec + distSec;
  const focusRatioPct =
    focusDenom > 0 ? Math.round((workSec / focusDenom) * 100) : 0;

  // 2. Finance last 7 days
  const rate = Number(finance?.usdRate) || 1;
  const monthlyBudget = Number(finance?.monthlyBudget) || 0;
  const weekTx = (finance?.transactions || []).filter(
    (tx) => tx.date >= startISO && tx.date <= todayISO && tx.type !== 'income'
  );
  const weekSpentARS = weekTx.reduce((sum, tx) => {
    const amt = Number(tx.amount) || 0;
    return sum + (tx.currency === 'USD' ? amt * rate : amt);
  }, 0);
  const budgetPct =
    monthlyBudget > 0 ? Math.round((weekSpentARS / monthlyBudget) * 100) : 0;

  // 3. Habits last 7 days
  const last7Set = new Set();
  for (let i = 0; i < 7; i++) {
    last7Set.add(offsetDaysISO(-i));
  }
  let habitChecks = 0;
  const habitPossible = habits.length * 7;
  for (const h of habits) {
    for (const d of h.completedDates || []) {
      if (last7Set.has(d)) habitChecks += 1;
    }
  }
  const habitsPct =
    habitPossible > 0 ? Math.round((habitChecks / habitPossible) * 100) : 0;

  // 4. Training last 7 days + sRPE load
  const loadMetrics = computeWeeklyLoadMetrics(trainingLogs);
  const trainingHours = Number((loadMetrics.totalWeekMinutes / 60).toFixed(1));

  // 5. Night Journal ("Cierre del día") entries in last 7 days
  const nightClosures = Object.values(nightJournal || {})
    .filter(
      (entry) =>
        entry &&
        entry.date >= startISO &&
        entry.date <= todayISO &&
        (entry.good?.trim() ||
          entry.learning?.trim() ||
          entry.tomorrowFocus?.trim())
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  return {
    startISO,
    endISO: todayISO,
    periodLabel: `${formatShortDate(startISO)} – ${formatShortDate(todayISO)}`,
    focus: {
      workSec,
      distSec,
      restSec,
      workHours: formatHoursDecimal(workSec),
      distHours: formatHoursDecimal(distSec),
      focusRatioPct,
    },
    finance: {
      weekSpentARS: Math.round(weekSpentARS),
      txCount: weekTx.length,
      monthlyBudget,
      budgetPct,
    },
    habits: {
      completed: habitChecks,
      possible: habitPossible,
      pct: habitsPct,
    },
    training: {
      hours: trainingHours,
      minutes: loadMetrics.totalWeekMinutes,
      sessions: loadMetrics.totalWeekSessions,
      acuteLoad: loadMetrics.acuteLoad,
      deltaPct: loadMetrics.deltaPct,
      status: loadMetrics.status,
    },
    nightClosures,
  };
}

export function buildWeeklyReviewMarkdown({
  metrics,
  workedWell = '',
  nextWeekAdjust = '',
}) {
  const dateISO = metrics.endISO || getTodayISO();
  const fmtNum = (n) => String(n).replace('.', ',');
  const workedText = workedWell.trim() || '_Sin notas registradas._';
  const adjustText = nextWeekAdjust.trim() || '_Sin ajustes registrados._';

  const lines = [
    '---',
    'tipo: revision-semanal',
    `fecha: ${dateISO}`,
    `periodo: "${metrics.startISO} a ${metrics.endISO}"`,
    'estado: completada',
    'tags:',
    '  - opus',
    '  - revision-semanal',
    '---',
    '',
    `# Revisión Semanal · ${dateISO}`,
    '',
    `> Período analizado: **${metrics.periodLabel}**`,
    '',
    '## Resumen automático (últimos 7 días)',
    '',
    `- **Foco (WorkPulse)**: ${fmtNum(metrics.focus.workHours)} hs de trabajo vs. ${fmtNum(metrics.focus.distHours)} hs de distracción (enfoque: ${metrics.focus.focusRatioPct}%)`,
    `- **Finanzas**: ${formatARS(metrics.finance.weekSpentARS)} gastados (${metrics.finance.budgetPct}% del presupuesto mensual · ${metrics.finance.txCount} movimientos)`,
    `- **Hábitos**: ${metrics.habits.pct}% de cumplimiento (${metrics.habits.completed}/${metrics.habits.possible} checks)`,
    `- **Entreno**: ${fmtNum(metrics.training.hours)} hs · ${metrics.training.sessions} ${metrics.training.sessions === 1 ? 'turno' : 'turnos'} · ${metrics.training.acuteLoad} sRPE (${metrics.training.status.label})`,
    '',
    '## ¿Qué funcionó esta semana?',
    '',
    workedText,
    '',
    '## ¿Qué ajusto la semana que viene?',
    '',
    adjustText,
    '',
  ];

  if (Array.isArray(metrics.nightClosures) && metrics.nightClosures.length > 0) {
    lines.push('## Cierres del día registrados', '');
    for (const entry of metrics.nightClosures) {
      const pieces = [];
      if (entry.good?.trim()) pieces.push(`Bueno: ${entry.good.trim()}`);
      if (entry.learning?.trim())
        pieces.push(`Aprendizaje: ${entry.learning.trim()}`);
      if (entry.tomorrowFocus?.trim())
        pieces.push(`Foco sig.: ${entry.tomorrowFocus.trim()}`);
      lines.push(`- **${entry.date}**: ${pieces.join(' · ')}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}
