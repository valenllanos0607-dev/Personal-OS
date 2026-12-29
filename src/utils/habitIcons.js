import {
  Apple,
  BookOpen,
  Brain,
  Clock,
  Code2,
  Coffee,
  Droplets,
  Dumbbell,
  Flame,
  Heart,
  Moon,
  Music,
  Sparkles,
  Sun,
  Target,
  Wallet,
} from 'lucide-react';
import { getTodayISO, offsetDaysISO, parseLocalISO, toLocalISO } from './storage.js';

export const HABIT_ICON_OPTIONS = [
  { id: 'flame', label: 'Racha', icon: Flame, accent: 'text-amber-400', bg: 'bg-amber-500/12 border-amber-500/25' },
  { id: 'dumbbell', label: 'Entreno', icon: Dumbbell, accent: 'text-sky-400', bg: 'bg-sky-500/12 border-sky-500/25' },
  { id: 'book', label: 'Lectura', icon: BookOpen, accent: 'text-emerald-400', bg: 'bg-emerald-500/12 border-emerald-500/25' },
  { id: 'brain', label: 'Estudio', icon: Brain, accent: 'text-violet-400', bg: 'bg-violet-500/12 border-violet-500/25' },
  { id: 'droplets', label: 'Agua', icon: Droplets, accent: 'text-cyan-400', bg: 'bg-cyan-500/12 border-cyan-500/25' },
  { id: 'moon', label: 'Sueño', icon: Moon, accent: 'text-indigo-400', bg: 'bg-indigo-500/12 border-indigo-500/25' },
  { id: 'sun', label: 'Mañana', icon: Sun, accent: 'text-amber-300', bg: 'bg-amber-500/12 border-amber-500/25' },
  { id: 'code', label: 'Código', icon: Code2, accent: 'text-teal-400', bg: 'bg-teal-500/12 border-teal-500/25' },
  { id: 'heart', label: 'Salud', icon: Heart, accent: 'text-rose-400', bg: 'bg-rose-500/12 border-rose-500/25' },
  { id: 'apple', label: 'Nutrición', icon: Apple, accent: 'text-lime-400', bg: 'bg-lime-500/12 border-lime-500/25' },
  { id: 'target', label: 'Objetivo', icon: Target, accent: 'text-orange-400', bg: 'bg-orange-500/12 border-orange-500/25' },
  { id: 'clock', label: 'Rutina', icon: Clock, accent: 'text-zinc-300', bg: 'bg-zinc-500/15 border-zinc-500/30' },
  { id: 'coffee', label: 'Energía', icon: Coffee, accent: 'text-amber-400', bg: 'bg-amber-500/12 border-amber-500/25' },
  { id: 'music', label: 'Música', icon: Music, accent: 'text-fuchsia-400', bg: 'bg-fuchsia-500/12 border-fuchsia-500/25' },
  { id: 'wallet', label: 'Finanzas', icon: Wallet, accent: 'text-emerald-400', bg: 'bg-emerald-500/12 border-emerald-500/25' },
  { id: 'sparkles', label: 'Mente', icon: Sparkles, accent: 'text-violet-300', bg: 'bg-violet-500/12 border-violet-500/25' },
];

export const HABIT_ICON_MAP = Object.fromEntries(
  HABIT_ICON_OPTIONS.map((opt) => [opt.id, opt])
);

export function inferHabitIconId(habit) {
  if (habit?.icon && HABIT_ICON_MAP[habit.icon]) return habit.icon;
  const text = String(habit?.name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (/(leer|lectura|libro|pagina)/.test(text)) return 'book';
  if (/(entren|gym|bjj|correr|pesas|cardio|deporte)/.test(text)) return 'dumbbell';
  if (/(agua|hidrat|litro)/.test(text)) return 'droplets';
  if (/(dorm|suen|descans|cama|noche)/.test(text)) return 'moon';
  if (/(estudi|foco|apunt|facu|examen|medit|mente)/.test(text)) return 'brain';
  if (/(codig|program|dev|trabajo|deep)/.test(text)) return 'code';
  if (/(comid|macro|prote|dieta|nutri|creatina)/.test(text)) return 'apple';
  if (/(sol|manana|levantar|despertar)/.test(text)) return 'sun';
  if (/(gasto|finanz|ahorr|plata|invers)/.test(text)) return 'wallet';
  return 'flame';
}

export function getHabitIconMeta(habit) {
  const id = inferHabitIconId(habit);
  return HABIT_ICON_MAP[id] || HABIT_ICON_OPTIONS[0];
}

function addDaysISO(iso, deltaDays) {
  const d = parseLocalISO(iso);
  d.setDate(d.getDate() + deltaDays);
  return toLocalISO(d);
}

/**
 * Detects whether a habit has a broken streak that has not yet been justified.
 *
 * Logic:
 * - Looks at all completedDates <= todayISO.
 * - If the most recent completion was before yesterday (i.e. at least 1 full missed day
 *   ended the previous streak), calculates the length of that ended streak and the date
 *   it broke (`brokenOnISO = lastCompletedISO + 1 day`).
 * - Also checks the most recent gap before today if the user resumed today without
 *   having justified the streak they lost right before today.
 * - Returns `null` if no pending justification exists, or:
 *   `{ brokenOnISO, lastCompletedISO, lostStreak }`
 */
export function getPendingStreakBreak(habit, todayISO = getTodayISO()) {
  const rawDates = Array.isArray(habit?.completedDates)
    ? habit.completedDates
    : [];
  const uniqueSorted = Array.from(
    new Set(rawDates.filter((d) => typeof d === 'string' && d <= todayISO))
  ).sort();

  if (uniqueSorted.length === 0) return null;

  const set = new Set(uniqueSorted);
  const yesterdayISO = offsetDaysISO(-1, parseLocalISO(todayISO));
  const justifiedBrokenDates = new Set(
    (habit?.streakBreaks || []).map((b) => b.brokenOnISO)
  );

  // Case 1: Latest completion is strictly before yesterday -> active streak is 0 (broken!)
  const latestISO = uniqueSorted[uniqueSorted.length - 1];
  if (latestISO < yesterdayISO) {
    const brokenOnISO = addDaysISO(latestISO, 1);
    if (justifiedBrokenDates.has(brokenOnISO)) return null;

    // Count consecutive days ending at latestISO
    let lostStreak = 0;
    let cursor = latestISO;
    while (set.has(cursor)) {
      lostStreak += 1;
      cursor = addDaysISO(cursor, -1);
    }

    return {
      brokenOnISO,
      lastCompletedISO: latestISO,
      lostStreak,
    };
  }

  return null;
}

export const QUICK_JUSTIFICATION_CHIPS = [
  'Falta de tiempo',
  'Cansancio físico',
  'Mala planificación',
  'Me olvidé',
  'Imprevisto / viaje',
];
