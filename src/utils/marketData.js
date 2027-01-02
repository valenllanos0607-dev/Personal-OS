const DOLAR_CACHE_KEY = 'pos_dolar_cache_v1';
const WALLET_DOLAR_CACHE_KEY = 'pos_wallet_dolar_cache_v1';
const WALLET_DOLAR_TTL_MS = 2 * 60 * 1000;
const CRYPTO_CACHE_KEY = 'pos_crypto_cache_v1';
const CRYPTO_CACHE_TTL_MS = 5 * 60 * 1000; // 5 min cache to respect CoinGecko rate limits

export const FEATURED_WALLET_SLUGS = [
  'global66',
  'cocos',
  'cocos-bank',
  'uala',
  'uala-mep',
  'brubank-ultra',
  'astropay',
  'fiwind-cripto',
  'takenos',
  'wallbit',
  'ripio',
  'letsbit',
  'vitawallet',
  'reba',
];

export const DOLAR_REFERENCE_OPTIONS = [
  { id: 'mep', apiCasa: 'bolsa', label: 'Dólar MEP', short: 'MEP' },
  { id: 'ccl', apiCasa: 'contadoconliqui', label: 'Dólar CCL', short: 'CCL' },
  { id: 'blue', apiCasa: 'blue', label: 'Dólar Blue', short: 'Blue' },
  { id: 'cripto', apiCasa: 'cripto', label: 'Dólar Cripto', short: 'Cripto' },
  { id: 'oficial', apiCasa: 'oficial', label: 'Dólar Oficial', short: 'Oficial' },
  { id: 'manual', apiCasa: null, label: 'Manual', short: 'Manual' },
];

export const CRYPTO_SYMBOL_TO_COINGECKO = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  USDT: 'tether',
  USDC: 'usd-coin',
  SOL: 'solana',
  BNB: 'binancecoin',
  ADA: 'cardano',
  XRP: 'ripple',
  LINK: 'chainlink',
  AVAX: 'avalanche-2',
  ARB: 'arbitrum',
  OP: 'optimism',
  MATIC: 'matic-network',
  POL: 'matic-network',
  DAI: 'dai',
  DOGE: 'dogecoin',
};

export function readDolarCache() {
  try {
    const raw = window.localStorage.getItem(DOLAR_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function fetchLiveDolarRates() {
  const response = await fetch('https://dolarapi.com/v1/dolares', {
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const list = await response.json();
  if (!Array.isArray(list)) {
    throw new Error('Respuesta inesperada de DolarAPI');
  }

  const byId = {};
  for (const opt of DOLAR_REFERENCE_OPTIONS) {
    if (!opt.apiCasa) continue;
    const found = list.find(
      (item) => String(item.casa || '').toLowerCase() === opt.apiCasa
    );
    if (found && Number(found.venta) > 0) {
      byId[opt.id] = {
        id: opt.id,
        label: opt.label,
        short: opt.short,
        compra: Number(found.compra) || Number(found.venta),
        venta: Number(found.venta),
        fechaActualizacion: found.fechaActualizacion || new Date().toISOString(),
      };
    }
  }

  const payload = {
    rates: byId,
    fetchedAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(DOLAR_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }

  return payload;
}

export function readWalletDolarCache() {
  try {
    const raw = window.localStorage.getItem(WALLET_DOLAR_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Fetches live USD buy/sell rates across Argentine virtual wallets & digital banks
 * (Global 66, Cocos, Ualá, Brubank, Astropay, Fiwind, Takenos, Wallbit, etc.)
 * via ComparaDólar public JSON API (CORS-enabled, no API key required).
 */
export async function fetchWalletDollarRates({ force = false } = {}) {
  const cached = readWalletDolarCache();
  if (
    !force &&
    cached?.fetchedAt &&
    Array.isArray(cached.items) &&
    cached.items.length > 0 &&
    Date.now() - new Date(cached.fetchedAt).getTime() < WALLET_DOLAR_TTL_MS
  ) {
    return { ...cached, fromCache: true };
  }

  const response = await fetch('https://api.comparadolar.ar/usd', {
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`ComparaDólar HTTP ${response.status}`);
  }
  const list = await response.json();
  if (!Array.isArray(list)) {
    throw new Error('Respuesta inesperada de ComparaDólar');
  }

  const items = list
    .filter(
      (item) =>
        item &&
        !item.stale &&
        (Number(item.ask) > 0 || Number(item.bid) > 0)
    )
    .map((item) => {
      const slug = String(item.slug || item.name || '').toLowerCase().trim();
      const ask = Number(item.ask) || Number(item.bid) || 0;
      const bid = Number(item.bid) || Number(item.ask) || 0;
      const featuredIdx = FEATURED_WALLET_SLUGS.indexOf(slug);
      return {
        slug,
        name: String(item.prettyName || item.name || slug).trim(),
        venta: ask,
        compra: bid,
        usdType: String(item.usdType || 'USD').trim(),
        pctVariation: Number.isFinite(Number(item.pct_variation))
          ? Number(item.pct_variation)
          : 0,
        isBank: Boolean(item.isBank),
        is24x7: Boolean(item.is24x7),
        featured: featuredIdx !== -1,
        featuredOrder: featuredIdx !== -1 ? featuredIdx : 999,
        updatedAt: item.lastSeenAt || new Date().toISOString(),
      };
    })
    .sort((a, b) => {
      if (a.featuredOrder !== b.featuredOrder) {
        return a.featuredOrder - b.featuredOrder;
      }
      if (a.isBank !== b.isBank) return a.isBank ? 1 : -1;
      return a.venta - b.venta;
    });

  const payload = {
    items,
    fetchedAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(WALLET_DOLAR_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }

  return { ...payload, fromCache: false };
}

export function readCryptoCache() {
  try {
    const raw = window.localStorage.getItem(CRYPTO_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function resolveCoinGeckoId(ticker = '', explicitId = '') {
  if (explicitId) return explicitId.toLowerCase().trim();
  const sym = String(ticker).toUpperCase().trim();
  return CRYPTO_SYMBOL_TO_COINGECKO[sym] || null;
}

export async function fetchLiveCryptoPrices(coinIds = [], { force = false } = {}) {
  const uniqueIds = Array.from(
    new Set(coinIds.filter(Boolean).map((id) => id.toLowerCase()))
  );
  if (uniqueIds.length === 0) return { prices: {}, fetchedAt: null, fromCache: true };

  const cached = readCryptoCache();
  if (
    !force &&
    cached?.fetchedAt &&
    Date.now() - new Date(cached.fetchedAt).getTime() < CRYPTO_CACHE_TTL_MS
  ) {
    const allPresent = uniqueIds.every((id) => cached.prices?.[id]?.usd > 0);
    if (allPresent) {
      return {
        prices: cached.prices,
        fetchedAt: cached.fetchedAt,
        fromCache: true,
      };
    }
  }

  const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(
    uniqueIds.join(',')
  )}&vs_currencies=usd&include_24hr_change=true`;

  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`CoinGecko HTTP ${response.status}`);
  }
  const data = await response.json();

  const mergedPrices = {
    ...(cached?.prices || {}),
  };
  for (const id of uniqueIds) {
    if (data[id]?.usd !== undefined) {
      mergedPrices[id] = {
        usd: Number(data[id].usd),
        change24h:
          data[id].usd_24h_change !== undefined
            ? Number(data[id].usd_24h_change)
            : null,
      };
    }
  }

  const payload = {
    prices: mergedPrices,
    fetchedAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(CRYPTO_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }

  return { ...payload, fromCache: false };
}

export function formatTimeHHMM(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}
