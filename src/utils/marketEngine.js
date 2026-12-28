import {
  fetchLiveCryptoPrices,
  resolveCoinGeckoId,
} from './marketData.js';

export const MARKET_QUOTES_STORAGE_KEY = 'pos_market_quotes_v1';
export const FINNHUB_LOCAL_KEY_STORAGE = 'pos_finnhub_api_key_v1';
export const TICKER_CACHE_TTL_MS = 90 * 1000; // 90s per-ticker TTL
export const SMART_POLL_INTERVAL_MS = 2 * 60 * 1000; // 2 min polling while market open

/**
 * Built-in reference ratios (CEDEARs per 1 US share) for common Argentine CEDEARs.
 * Used as smart defaults; users can always override per asset.
 */
export const COMMON_CEDEAR_RATIOS = {
  AAPL: 20,
  ABBV: 10,
  ABNB: 15,
  ADBE: 44,
  AMD: 10,
  AMZN: 144,
  ARKK: 10,
  ASML: 146,
  AVGO: 39,
  BA: 24,
  BABA: 9,
  BAC: 4,
  BIOX: 1,
  BRKB: 22,
  C: 3,
  CAT: 20,
  COIN: 27,
  COST: 48,
  CRM: 18,
  CSCO: 5,
  CVX: 16,
  DESP: 1,
  DIA: 20,
  DIS: 12,
  EA: 14,
  EBAY: 2,
  EWZ: 2,
  F: 1,
  GE: 8,
  GILD: 4,
  GLD: 50,
  GLOB: 18,
  GM: 6,
  GOLD: 2,
  GOOG: 58,
  GOOGL: 58,
  GS: 13,
  HD: 32,
  IBM: 15,
  INTC: 5,
  IWM: 10,
  JD: 4,
  JNJ: 15,
  JPM: 15,
  KO: 5,
  LLY: 56,
  LMT: 20,
  MA: 33,
  MCD: 24,
  MELI: 120,
  META: 24,
  MMM: 10,
  MO: 4,
  MRK: 5,
  MSFT: 30,
  MSTR: 20,
  MU: 5,
  NEM: 3,
  NFLX: 48,
  NKE: 12,
  NU: 2,
  NVDA: 24,
  NVO: 10,
  ORCL: 3,
  PANW: 50,
  PBR: 1,
  PEP: 18,
  PFE: 4,
  PG: 15,
  PLTR: 3,
  PYPL: 8,
  QCOM: 11,
  QQQ: 20,
  RIO: 8,
  SBUX: 12,
  SHOP: 107,
  SLV: 6,
  SNAP: 1,
  SONY: 8,
  SPOT: 28,
  SPY: 20,
  SQ: 20,
  T: 3,
  TGT: 24,
  TM: 15,
  TSLA: 15,
  TSM: 9,
  TXN: 9,
  UBER: 2,
  UNH: 33,
  V: 18,
  VALE: 2,
  VIST: 3,
  VZ: 4,
  WFC: 5,
  WMT: 18,
  X: 3,
  XLE: 2,
  XLF: 2,
  XOM: 10,
  ZM: 47,
};

/**
 * Clean ticker symbol for US quotes (strips `.BA` suffix if present).
 */
export function normalizeUsTicker(raw = '') {
  const cleaned = String(raw || '')
    .toUpperCase()
    .trim()
    .replace(/\.BA$/i, '')
    .replace(/[^A-Z0-9.-]/g, '');
  return cleaned;
}

/**
 * Suggests a default CEDEAR ratio from the reference table, if known.
 */
export function suggestCedearRatio(ticker = '') {
  const sym = normalizeUsTicker(ticker);
  if (!sym) return null;
  if (COMMON_CEDEAR_RATIOS[sym]) return COMMON_CEDEAR_RATIOS[sym];
  // Handle common Argentine species D/C suffix on 5-letter CEDEARs (e.g. AAPLD -> AAPL)
  if (sym.length >= 4 && (sym.endsWith('D') || sym.endsWith('C'))) {
    const base = sym.slice(0, -1);
    if (COMMON_CEDEAR_RATIOS[base]) return COMMON_CEDEAR_RATIOS[base];
  }
  return null;
}

/**
 * Reads Finnhub API Key from localStorage fallback (never synced to cloud).
 */
export function readLocalFinnhubKey() {
  try {
    return String(window.localStorage.getItem(FINNHUB_LOCAL_KEY_STORAGE) || '').trim();
  } catch {
    return '';
  }
}

export function saveLocalFinnhubKey(key) {
  try {
    const trimmed = String(key || '').trim();
    if (!trimmed) {
      window.localStorage.removeItem(FINNHUB_LOCAL_KEY_STORAGE);
    } else {
      window.localStorage.setItem(FINNHUB_LOCAL_KEY_STORAGE, trimmed);
    }
  } catch {
    // ignore storage errors
  }
}

export function hasEnvFinnhubKey() {
  return Boolean(String(import.meta.env.VITE_FINNHUB_API_KEY || '').trim());
}

export function getFinnhubApiKey() {
  const fromEnv = String(import.meta.env.VITE_FINNHUB_API_KEY || '').trim();
  if (fromEnv) return fromEnv;
  return readLocalFinnhubKey();
}

/**
 * Detects whether BYMA / US equities overlap trading window is currently open:
 * Monday to Friday, 10:30 to 18:00 Argentina time (UTC-3, America/Argentina/Buenos_Aires).
 */
export function getArgentinaMarketStatus(now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Argentina/Buenos_Aires',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const map = {};
    for (const p of parts) {
      map[p.type] = p.value;
    }

    const weekday = map.weekday || '';
    const hour = Number.parseInt(map.hour, 10) || 0;
    const minute = Number.parseInt(map.minute, 10) || 0;
    const totalMinutes = hour * 60 + minute;

    const isWeekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(weekday);
    const isWithinHours = totalMinutes >= 10 * 60 + 30 && totalMinutes < 18 * 60;
    const isOpen = isWeekday && isWithinHours;

    const arTimeStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

    return {
      isOpen,
      isWeekday,
      arTimeStr,
      label: isOpen
        ? 'Mercado abierto · En vivo'
        : 'Mercado cerrado · Último cierre',
      shortLabel: isOpen ? 'Mercado abierto' : 'Mercado cerrado · Último cierre',
      detail: isOpen
        ? 'Actualización automática cada 2 min (AR 10:30–18:00)'
        : 'Usando último cierre cacheado · Cripto 24/7',
    };
  } catch {
    // Fallback using fixed UTC-3 offset
    const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
    const arDate = new Date(utcMs - 3 * 3600000);
    const day = arDate.getDay();
    const totalMinutes = arDate.getHours() * 60 + arDate.getMinutes();
    const isOpen =
      day >= 1 && day <= 5 && totalMinutes >= 10 * 60 + 30 && totalMinutes < 18 * 60;
    return {
      isOpen,
      isWeekday: day >= 1 && day <= 5,
      arTimeStr: `${String(arDate.getHours()).padStart(2, '0')}:${String(
        arDate.getMinutes()
      ).padStart(2, '0')}`,
      label: isOpen
        ? 'Mercado abierto · En vivo'
        : 'Mercado cerrado · Último cierre',
      shortLabel: isOpen ? 'Mercado abierto' : 'Mercado cerrado · Último cierre',
      detail: isOpen
        ? 'Actualización automática cada 2 min'
        : 'Usando último cierre cacheado · Cripto 24/7',
    };
  }
}

export function createEmptyQuoteCache() {
  return {
    quotes: {},
    updatedAt: null,
  };
}

export function readMarketQuotesCache() {
  try {
    const raw = window.localStorage.getItem(MARKET_QUOTES_STORAGE_KEY);
    if (!raw) return createEmptyQuoteCache();
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.quotes) {
      return parsed;
    }
    return createEmptyQuoteCache();
  } catch {
    return createEmptyQuoteCache();
  }
}

export function writeMarketQuotesCache(payload) {
  try {
    window.localStorage.setItem(
      MARKET_QUOTES_STORAGE_KEY,
      JSON.stringify(payload || createEmptyQuoteCache())
    );
  } catch {
    // ignore storage errors
  }
}

export function quoteCacheKey(provider, symbol) {
  return `${String(provider).toLowerCase()}:${String(symbol).trim()}`;
}

export function isQuoteFresh(quote, ttlMs = TICKER_CACHE_TTL_MS) {
  if (!quote || !quote.fetchedAt || !(Number(quote.price) > 0)) return false;
  const age = Date.now() - Date.parse(quote.fetchedAt);
  return Number.isFinite(age) && age >= 0 && age < ttlMs;
}

/**
 * Routes an asset to its live pricing provider based on assetType.
 */
export function resolveAssetRoute(asset) {
  if (!asset) return { route: 'manual' };

  if (asset.assetType === 'cripto') {
    const cgId = resolveCoinGeckoId(asset.ticker, asset.coinGeckoId);
    return cgId
      ? { route: 'coingecko', id: cgId, cacheKey: quoteCacheKey('coingecko', cgId) }
      : { route: 'manual' };
  }

  if (asset.assetType === 'accion_usa') {
    const sym = normalizeUsTicker(asset.underlyingTicker || asset.ticker);
    return sym
      ? { route: 'finnhub', symbol: sym, cacheKey: quoteCacheKey('finnhub', sym) }
      : { route: 'manual' };
  }

  if (asset.assetType === 'cedear') {
    const rawUnderlying = asset.underlyingTicker || asset.ticker;
    let sym = normalizeUsTicker(rawUnderlying);
    // If user wrote AAPLD/AMZND without explicit underlyingTicker, infer US base ticker
    if (
      !asset.underlyingTicker &&
      sym.length >= 4 &&
      (sym.endsWith('D') || sym.endsWith('C')) &&
      COMMON_CEDEAR_RATIOS[sym.slice(0, -1)]
    ) {
      sym = sym.slice(0, -1);
    }
    const ratio =
      Number(asset.cedearRatio) > 0
        ? Number(asset.cedearRatio)
        : suggestCedearRatio(sym);
    if (sym && ratio > 0) {
      return {
        route: 'cedear',
        symbol: sym,
        ratio,
        cacheKey: quoteCacheKey('finnhub', sym),
      };
    }
    return { route: 'manual' };
  }

  // Local stocks (.BA), sovereign bonds, ONs, LECAPs -> ready for future Yahoo Finance Edge Function proxy
  if (
    asset.assetType === 'accion_ar' ||
    asset.assetType === 'bonos' ||
    asset.assetType === 'corporativos' ||
    asset.assetType === 'letras'
  ) {
    const localTicker = String(asset.ticker || '').toUpperCase().trim();
    return {
      route: 'local_proxy',
      symbol: localTicker ? (localTicker.endsWith('.BA') ? localTicker : `${localTicker}.BA`) : '',
      cacheKey: localTicker ? quoteCacheKey('yahoo_ba', localTicker) : null,
    };
  }

  return { route: 'manual' };
}

/**
 * Fetches a single US stock / ETF quote from Finnhub free API.
 * Endpoint: https://finnhub.io/api/v1/quote?symbol=...&token=...
 */
export async function fetchFinnhubQuote(symbol, apiKey) {
  const sym = normalizeUsTicker(symbol);
  if (!sym || !apiKey) return null;

  const url = `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(
    sym
  )}&token=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, { cache: 'no-store' });
  if (res.status === 401 || res.status === 403) {
    throw new Error('API Key de Finnhub inválida o sin permisos.');
  }
  if (res.status === 429) {
    throw new Error('Límite de consultas de Finnhub alcanzado (reintentá en 1 min).');
  }
  if (!res.ok) {
    throw new Error(`Finnhub HTTP ${res.status}`);
  }

  const data = await res.json();
  // Finnhub returns c=current, d=change, dp=percent change, pc=prev close
  const price = Number(data?.c);
  if (!Number.isFinite(price) || price <= 0) {
    return null;
  }

  const prevClose = Number(data?.pc);
  const changeAbs = Number(data?.d);
  const changePct = Number(data?.dp);

  return {
    symbol: sym,
    provider: 'finnhub',
    price,
    prevClose: Number.isFinite(prevClose) && prevClose > 0 ? prevClose : null,
    changeAbs: Number.isFinite(changeAbs) ? changeAbs : null,
    changePct: Number.isFinite(changePct) ? changePct : 0,
    currency: 'USD',
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Optional future adapter for Argentine local equities/bonds (.BA) via a
 * Supabase Edge Function proxying Yahoo Finance.
 * Set `VITE_YAHOO_PROXY_URL` when deployed (returns `{ price, prevClose, changePct, currency }`).
 */
export async function fetchLocalYahooProxyQuote(symbol) {
  const proxyUrl = String(import.meta.env.VITE_YAHOO_PROXY_URL || '').trim();
  if (!proxyUrl || !symbol) return null;

  const url = `${proxyUrl}${proxyUrl.includes('?') ? '&' : '?'}symbol=${encodeURIComponent(
    symbol
  )}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) return null;
  const data = await res.json();
  const price = Number(data?.price);
  if (!Number.isFinite(price) || price <= 0) return null;

  return {
    symbol,
    provider: 'yahoo_ba',
    price,
    prevClose: Number(data?.prevClose) || null,
    changeAbs: Number(data?.changeAbs) || null,
    changePct: Number(data?.changePct) || 0,
    currency: data?.currency || 'ARS',
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Smart quote refresh orchestrator:
 * - Crypto (CoinGecko): updates 24/7 respecting 90s per-ticker TTL.
 * - US Stocks & CEDEAR underlyings (Finnhub):
 *   - If market is OPEN: refreshes respecting 90s TTL (or forced).
 *   - If market is CLOSED: serves cached last close from localStorage/Supabase,
 *     only calling Finnhub when `force=true` or when a ticker has no cached price yet.
 * - Local `.BA` assets: uses optional Yahoo Finance Edge Function proxy if configured,
 *   otherwise keeps quick manual price editing untouched.
 */
export async function refreshPortfolioQuotes({
  assets = [],
  currentCache = null,
  force = false,
} = {}) {
  const baseCache =
    currentCache && currentCache.quotes
      ? currentCache
      : readMarketQuotesCache();
  const nextQuotes = { ...(baseCache.quotes || {}) };
  const marketStatus = getArgentinaMarketStatus();
  const finnhubKey = getFinnhubApiKey();
  const hasYahooProxy = Boolean(
    String(import.meta.env.VITE_YAHOO_PROXY_URL || '').trim()
  );

  const cryptoIdsToFetch = new Set();
  const finnhubSymbolsToFetch = new Set();
  const yahooLocalToFetch = new Set();

  let hasFinnhubAssets = false;
  let cachedCount = 0;
  let fetchedCount = 0;
  const errors = [];

  for (const asset of assets || []) {
    if (!asset) continue;
    const routed = resolveAssetRoute(asset);

    if (routed.route === 'coingecko' && routed.id) {
      const existing = nextQuotes[routed.cacheKey];
      if (!force && isQuoteFresh(existing)) {
        cachedCount += 1;
      } else {
        cryptoIdsToFetch.add(routed.id);
      }
      continue;
    }

    if (routed.route === 'finnhub' || routed.route === 'cedear') {
      hasFinnhubAssets = true;
      const existing = nextQuotes[routed.cacheKey];
      const hasCachedPrice = Boolean(existing && Number(existing.price) > 0);

      if (!force && isQuoteFresh(existing)) {
        cachedCount += 1;
        continue;
      }

      // Market closed & we already have a cached last-close quote -> serve cache
      if (!marketStatus.isOpen && !force && hasCachedPrice) {
        cachedCount += 1;
        continue;
      }

      if (finnhubKey) {
        finnhubSymbolsToFetch.add(routed.symbol);
      }
      continue;
    }

    if (routed.route === 'local_proxy' && hasYahooProxy && routed.symbol) {
      const existing = nextQuotes[routed.cacheKey];
      const hasCachedPrice = Boolean(existing && Number(existing.price) > 0);
      if (!force && isQuoteFresh(existing)) {
        cachedCount += 1;
      } else if (!marketStatus.isOpen && !force && hasCachedPrice) {
        cachedCount += 1;
      } else {
        yahooLocalToFetch.add({
          symbol: routed.symbol,
          cacheKey: routed.cacheKey,
        });
      }
    }
  }

  // 1. CoinGecko 24/7 batch request
  const cryptoList = Array.from(cryptoIdsToFetch);
  let cryptoPricesMap = null;
  if (cryptoList.length > 0) {
    try {
      const res = await fetchLiveCryptoPrices(cryptoList, { force: true });
      const fetchedAt = res.fetchedAt || new Date().toISOString();
      cryptoPricesMap = res.prices || {};
      for (const id of cryptoList) {
        const entry = cryptoPricesMap[id];
        if (entry && Number(entry.usd) > 0) {
          nextQuotes[quoteCacheKey('coingecko', id)] = {
            symbol: id,
            provider: 'coingecko',
            price: Number(entry.usd),
            prevClose: null,
            changeAbs: null,
            changePct:
              entry.change24h !== null && entry.change24h !== undefined
                ? Number(entry.change24h)
                : 0,
            currency: 'USD',
            fetchedAt,
          };
          fetchedCount += 1;
        }
      }
    } catch {
      errors.push('CoinGecko no respondió · usando último precio guardado.');
    }
  }

  // 2. Finnhub US equities / ETFs / CEDEAR underlying batch (gentle concurrency = 3)
  const finnhubList = Array.from(finnhubSymbolsToFetch);
  if (finnhubList.length > 0 && finnhubKey) {
    const chunkSize = 3;
    let stopRemaining = false;
    for (let i = 0; i < finnhubList.length && !stopRemaining; i += chunkSize) {
      const chunk = finnhubList.slice(i, i + chunkSize);
      const settled = await Promise.allSettled(
        chunk.map((sym) => fetchFinnhubQuote(sym, finnhubKey))
      );
      settled.forEach((result, idx) => {
        const sym = chunk[idx];
        if (result.status === 'fulfilled' && result.value) {
          nextQuotes[quoteCacheKey('finnhub', sym)] = result.value;
          fetchedCount += 1;
        } else if (result.status === 'rejected') {
          const msg = result.reason?.message || `Error Finnhub (${sym})`;
          if (!errors.includes(msg)) errors.push(msg);
          if (msg.includes('API Key') || msg.includes('Límite')) {
            stopRemaining = true;
          }
        }
      });
    }
  }

  // 3. Optional Supabase Edge Function Yahoo Finance proxy for `.BA` assets
  if (yahooLocalToFetch.size > 0) {
    const entries = Array.from(yahooLocalToFetch);
    const settled = await Promise.allSettled(
      entries.map((item) => fetchLocalYahooProxyQuote(item.symbol))
    );
    settled.forEach((result, idx) => {
      if (result.status === 'fulfilled' && result.value) {
        nextQuotes[entries[idx].cacheKey] = result.value;
        fetchedCount += 1;
      }
    });
  }

  const nextCache = {
    quotes: nextQuotes,
    updatedAt:
      fetchedCount > 0
        ? new Date().toISOString()
        : baseCache.updatedAt || null,
  };

  if (fetchedCount > 0) {
    writeMarketQuotesCache(nextCache);
  }

  return {
    cache: nextCache,
    cryptoPricesMap,
    marketStatus,
    fetchedCount,
    cachedCount,
    missingFinnhubKey: hasFinnhubAssets && !finnhubKey,
    errors,
  };
}

/**
 * Resolves the effective live/cached quote for a single asset.
 * Handles:
 * - Cripto (CoinGecko USD 24/7)
 * - Acciones USA / ETFs (Finnhub USD)
 * - CEDEARs: `(Precio USA * Dolar CCL) / Ratio` in ARS (or `Precio USA / Ratio` if held in USD)
 * - Local proxy `.BA` if cached
 */
export function resolveAssetLiveQuote(
  asset,
  marketQuotes = null,
  cryptoPrices = {},
  cclRate = 0,
  marketStatusOverride = null
) {
  if (!asset) return null;
  const quotes = marketQuotes?.quotes || {};
  const status = marketStatusOverride || getArgentinaMarketStatus();
  const routed = resolveAssetRoute(asset);

  if (routed.route === 'coingecko') {
    const q = quotes[routed.cacheKey];
    if (q && Number(q.price) > 0) {
      return {
        price: Number(q.price),
        changePct: Number(q.changePct) || 0,
        currency: 'USD',
        source: 'live',
        provider: 'coingecko',
        fetchedAt: q.fetchedAt,
        isMarketClosed: false,
      };
    }
    const fallback = cryptoPrices?.[routed.id];
    if (fallback && Number(fallback.usd) > 0) {
      return {
        price: Number(fallback.usd),
        changePct:
          fallback.change24h !== null && fallback.change24h !== undefined
            ? Number(fallback.change24h)
            : 0,
        currency: 'USD',
        source: 'live',
        provider: 'coingecko',
        fetchedAt: null,
        isMarketClosed: false,
      };
    }
    return null;
  }

  if (routed.route === 'finnhub') {
    const q = quotes[routed.cacheKey];
    if (q && Number(q.price) > 0) {
      return {
        price: Number(q.price),
        changePct: Number(q.changePct) || 0,
        currency: 'USD',
        source: status.isOpen ? 'live' : 'cached',
        provider: 'finnhub',
        symbol: routed.symbol,
        fetchedAt: q.fetchedAt,
        isMarketClosed: !status.isOpen,
      };
    }
    return null;
  }

  if (routed.route === 'cedear') {
    const q = quotes[routed.cacheKey];
    const ratio = Number(routed.ratio);
    const ccl = Number(cclRate);
    if (q && Number(q.price) > 0 && ratio > 0) {
      const usPrice = Number(q.price);
      const isUSD = asset.currency === 'USD';
      if (!isUSD && !(ccl > 0)) return null;
      const estimatedPrice = isUSD ? usPrice / ratio : (usPrice * ccl) / ratio;
      return {
        price: estimatedPrice,
        usPrice,
        ratio,
        cclRate: ccl,
        changePct: Number(q.changePct) || 0,
        currency: isUSD ? 'USD' : 'ARS',
        source: status.isOpen ? 'live' : 'cached',
        provider: 'cedear_ccl',
        symbol: routed.symbol,
        fetchedAt: q.fetchedAt,
        isMarketClosed: !status.isOpen,
      };
    }
    return null;
  }

  if (routed.route === 'local_proxy' && routed.cacheKey) {
    const q = quotes[routed.cacheKey];
    if (q && Number(q.price) > 0) {
      return {
        price: Number(q.price),
        changePct: Number(q.changePct) || 0,
        currency: q.currency || asset.currency || 'ARS',
        source: status.isOpen ? 'live' : 'cached',
        provider: 'yahoo_ba',
        symbol: routed.symbol,
        fetchedAt: q.fetchedAt,
        isMarketClosed: !status.isOpen,
      };
    }
  }

  return null;
}
