const DOLAR_CACHE_KEY = 'pos_dolar_cache_v1';
const CRYPTO_CACHE_KEY = 'pos_crypto_cache_v1';
const CRYPTO_CACHE_TTL_MS = 5 * 60 * 1000; // 5 min cache to respect CoinGecko rate limits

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
