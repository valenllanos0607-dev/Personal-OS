import { isSupabaseConfigured, supabase } from '../lib/supabase.js';

export const SUPABASE_STORE_TABLE = 'opus_store';
const KEY_TIMESTAMPS_STORAGE = 'pos_supa_key_ts_v1';

/**
 * All domain keys synchronized per-key in `opus_store` (`user_id`, `key`, `data`, `updated_at`).
 * Sensitive local PAT tokens are intentionally excluded.
 */
export const SYNCED_STORE_KEYS = [
  'pos_finance_v1',
  'pos_home_v1',
  'pos_workpulse_v1',
  'pos_habits_v1',
  'pos_planning_v1',
  'pos_exams_v1',
  'pos_weekly_reviews_v1',
  'pos_culture_archive_v1',
  'pos_night_journal_v1',
  'pos_projects_v1',
  'pos_radar_events_v1',
  'pos_training_v1',
  'pos_mind_v1',
  'pos_finance_categories_v1',
  'pos_payment_methods_v1',
  'pos_training_taxonomy_v1',
  'pos_mind_categories_v1',
  'pos_obsidian_positions_v1',
  'pos_market_quotes_v1',
  'pos_calendar_config_v1',
];

export function readLocalKeyTimestamps() {
  try {
    const raw = window.localStorage.getItem(KEY_TIMESTAMPS_STORAGE);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function writeLocalKeyTimestamps(map) {
  try {
    window.localStorage.setItem(KEY_TIMESTAMPS_STORAGE, JSON.stringify(map || {}));
  } catch {
    // ignore storage quota errors
  }
}

export function markLocalKeyTimestamp(key, iso = new Date().toISOString()) {
  const cur = readLocalKeyTimestamps();
  cur[key] = iso;
  writeLocalKeyTimestamps(cur);
  return cur;
}

/**
 * Pulls all rows belonging to `userId` from `opus_store`.
 */
export async function pullSupabaseStore(userId) {
  if (!isSupabaseConfigured || !supabase || !userId) {
    return { rowsByKey: {} };
  }

  const { data, error } = await supabase
    .from(SUPABASE_STORE_TABLE)
    .select('key, data, updated_at')
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message || 'No se pudo leer opus_store en Supabase.');
  }

  const rowsByKey = {};
  for (const row of data || []) {
    if (row?.key) {
      rowsByKey[row.key] = {
        key: row.key,
        data: row.data,
        updated_at: row.updated_at,
      };
    }
  }
  return { rowsByKey };
}

/**
 * Upserts one or more `{ key, data, updated_at }` entries into `opus_store`.
 */
export async function upsertSupabaseStore(userId, entries = []) {
  if (!isSupabaseConfigured || !supabase || !userId || entries.length === 0) {
    return { count: 0 };
  }

  const nowISO = new Date().toISOString();
  const payload = entries.map((e) => ({
    user_id: userId,
    key: e.key,
    data: e.data,
    updated_at: e.updated_at || nowISO,
  }));

  const { error } = await supabase
    .from(SUPABASE_STORE_TABLE)
    .upsert(payload, { onConflict: 'user_id,key' });

  if (error) {
    throw new Error(error.message || 'No se pudo guardar en Supabase.');
  }

  return { count: payload.length, updatedAt: nowISO };
}

/**
 * Offline-first per-key merge calculator:
 * Compares remote `opus_store` rows against local state and local timestamps.
 * - `toApplyLocally`: map of `{ [key]: { data, updated_at } }` where cloud is newer or local has no timestamp yet.
 * - `toPushRemotely`: array of `{ key, data, updated_at }` where local is newer or cloud doesn't have the key yet.
 */
export function planOfflineFirstMerge({
  localValuesByKey,
  remoteRowsByKey,
  localTimestamps,
  forceDirection = 'merge', // 'merge' | 'pull' | 'push'
}) {
  const nowISO = new Date().toISOString();
  const toApplyLocally = {};
  const toPushRemotely = [];

  for (const key of SYNCED_STORE_KEYS) {
    const localVal = localValuesByKey[key];
    const remoteRow = remoteRowsByKey[key];
    const localTsStr = localTimestamps[key] || null;
    const localMs = localTsStr ? Date.parse(localTsStr) || 0 : 0;
    const remoteMs = remoteRow?.updated_at
      ? Date.parse(remoteRow.updated_at) || 0
      : 0;

    if (forceDirection === 'pull') {
      if (remoteRow && remoteRow.data !== undefined) {
        toApplyLocally[key] = {
          data: remoteRow.data,
          updated_at: remoteRow.updated_at || nowISO,
        };
      }
      continue;
    }

    if (forceDirection === 'push') {
      if (localVal !== undefined) {
        toPushRemotely.push({
          key,
          data: localVal,
          updated_at: nowISO,
        });
      }
      continue;
    }

    // Smart per-key offline-first merge
    if (remoteRow && remoteRow.data !== undefined) {
      // Cloud wins when local has never been edited or cloud is strictly newer
      if (!localMs || remoteMs > localMs + 500) {
        toApplyLocally[key] = {
          data: remoteRow.data,
          updated_at: remoteRow.updated_at || nowISO,
        };
      } else if (localMs > remoteMs + 500 && localVal !== undefined) {
        toPushRemotely.push({
          key,
          data: localVal,
          updated_at: localTsStr || nowISO,
        });
      }
    } else if (localVal !== undefined) {
      // Cloud does not have this key yet -> seed cloud from local
      toPushRemotely.push({
        key,
        data: localVal,
        updated_at: localTsStr || nowISO,
      });
    }
  }

  return { toApplyLocally, toPushRemotely };
}
