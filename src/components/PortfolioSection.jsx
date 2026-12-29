import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarClock,
  CalendarPlus,
  Camera,
  Check,
  Coins,
  FileText,
  Globe,
  KeyRound,
  Landmark,
  Layers,
  Pencil,
  Percent,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CRYPTO_SYMBOL_TO_COINGECKO,
  formatTimeHHMM,
  resolveCoinGeckoId,
} from '../utils/marketData.js';
import {
  FCI_CAFCI_CATEGORIES,
  FIXED_INCOME_TYPES,
  getArgentinaMarketStatus,
  isAssetQuotedPer100,
  normalizeUsTicker,
  resolveAssetLiveQuote,
  searchCafciFunds,
  suggestCedearRatio,
  suggestFciPreset,
} from '../utils/marketEngine.js';
import {
  buildGoogleCalendarUrl,
  getEventDaysRemaining,
} from '../utils/calendarBridge.js';
import {
  createId,
  formatARS,
  formatCompactARS,
  formatShortDate,
  formatUSD,
  getTodayISO,
  parseLocalISO,
} from '../utils/storage.js';
import PortfolioCharts from './PortfolioCharts.jsx';
import TendersSection from './TendersSection.jsx';

export const ASSET_TYPES = {
  cedear: {
    id: 'cedear',
    label: 'CEDEARs',
    fullLabel: 'CEDEARs',
    barClass: 'bg-lime-400',
    accentBorderLeft: 'border-l-lime-400',
    dotClass: 'bg-lime-400',
    badgeClass: 'border-lime-500/25 bg-lime-500/10 text-lime-300',
    icon: TrendingUp,
  },
  accion_usa: {
    id: 'accion_usa',
    label: 'Acciones USA',
    fullLabel: 'Acciones USA / ETFs',
    barClass: 'bg-sky-400',
    accentBorderLeft: 'border-l-sky-400',
    dotClass: 'bg-sky-400',
    badgeClass: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
    icon: Globe,
  },
  accion_ar: {
    id: 'accion_ar',
    label: 'Acciones AR',
    fullLabel: 'Acciones AR (.BA)',
    barClass: 'bg-blue-400',
    accentBorderLeft: 'border-l-blue-400',
    dotClass: 'bg-blue-400',
    badgeClass: 'border-blue-500/25 bg-blue-500/10 text-blue-300',
    icon: TrendingUp,
  },
  cripto: {
    id: 'cripto',
    label: 'Cripto',
    fullLabel: 'Cripto',
    barClass: 'bg-amber-400',
    accentBorderLeft: 'border-l-amber-400',
    dotClass: 'bg-amber-400',
    badgeClass: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
    icon: Coins,
  },
  bonos: {
    id: 'bonos',
    label: 'Bono',
    fullLabel: 'Bono',
    barClass: 'bg-teal-400',
    accentBorderLeft: 'border-l-teal-400',
    dotClass: 'bg-teal-400',
    badgeClass: 'border-teal-500/25 bg-teal-500/10 text-teal-300',
    icon: Landmark,
  },
  corporativos: {
    id: 'corporativos',
    label: 'ON',
    fullLabel: 'ON (Obligación Negociable)',
    barClass: 'bg-indigo-400',
    accentBorderLeft: 'border-l-indigo-400',
    dotClass: 'bg-indigo-400',
    badgeClass: 'border-indigo-500/25 bg-indigo-500/10 text-indigo-300',
    icon: Landmark,
  },
  letras: {
    id: 'letras',
    label: 'Letra / Lecap',
    fullLabel: 'Letra / Lecap',
    barClass: 'bg-orange-400',
    accentBorderLeft: 'border-l-orange-400',
    dotClass: 'bg-orange-400',
    badgeClass: 'border-orange-500/25 bg-orange-500/10 text-orange-300',
    icon: Percent,
  },
  fci: {
    id: 'fci',
    label: 'FCI / Remun.',
    fullLabel: 'FCI / MP / NX',
    barClass: 'bg-violet-400',
    accentBorderLeft: 'border-l-violet-400',
    dotClass: 'bg-violet-400',
    badgeClass: 'border-violet-500/25 bg-violet-500/10 text-violet-300',
    icon: Percent,
  },
  plazo_fijo: {
    id: 'plazo_fijo',
    label: 'Plazo Fijo',
    fullLabel: 'Plazo Fijo',
    barClass: 'bg-cyan-400',
    accentBorderLeft: 'border-l-cyan-400',
    dotClass: 'bg-cyan-400',
    badgeClass: 'border-cyan-500/25 bg-cyan-500/10 text-cyan-300',
    icon: Landmark,
  },
  efectivo: {
    id: 'efectivo',
    label: 'Liquidez',
    fullLabel: 'Efectivo / Liquidez',
    barClass: 'bg-emerald-400',
    accentBorderLeft: 'border-l-emerald-400',
    dotClass: 'bg-emerald-400',
    badgeClass: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
    icon: Wallet,
  },
};

const UNIT_BASED_TYPES = new Set([
  'cedear',
  'accion_usa',
  'accion_ar',
  'bonos',
  'corporativos',
  'letras',
  'cripto',
]);

const SORT_OPTIONS = [
  { id: 'daily_pct', label: 'Rend. hoy %' },
  { id: 'daily_ars', label: 'Impacto hoy $' },
  { id: 'value', label: 'Mayor valor' },
  { id: 'pnl_pct', label: 'Mejor P&L' },
  { id: 'alpha', label: 'A–Z' },
];

function formatDateDMY(iso) {
  if (!iso) return '—';
  const [y, m, d] = String(iso).split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function calcDaysHeld(purchaseDateISO, explicitDpt) {
  if (Number.isFinite(Number(explicitDpt)) && Number(explicitDpt) > 0) {
    return Math.round(Number(explicitDpt));
  }
  if (!purchaseDateISO) return 30;
  const start = parseLocalISO(purchaseDateISO);
  const now = new Date();
  return Math.max(
    1,
    Math.round((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
  );
}

export function normalizeAsset(asset) {
  if (!asset) return null;
  if (asset.assetType && ASSET_TYPES[asset.assetType]) return asset;
  const t = String(asset.type || asset.name || '').toLowerCase();
  let assetType = 'efectivo';
  if (/(cripto|btc|eth|usdt|sol|crypto)/.test(t)) assetType = 'cripto';
  else if (/(bono|al30|gd30|ae38|al35|soberano)/.test(t)) assetType = 'bonos';
  else if (/(corporativ|obligacion|negociable|\bon\b)/.test(t))
    assetType = 'corporativos';
  else if (/(letra|lecap|boncap|lede|tesoro)/.test(t)) assetType = 'letras';
  else if (/(cedear|accion|spy|qqq|amzn|nvda|googl|gld|inversion)/.test(t))
    assetType = 'cedear';
  else if (/(fci|fondo|mercado pago|naranja|remunerada)/.test(t))
    assetType = 'fci';
  else if (/(plazo fijo)/.test(t)) assetType = 'plazo_fijo';

  return {
    ...asset,
    assetType,
    amount: Number(asset.amount) || 0,
  };
}

export function computeAssetValuation(
  rawAsset,
  usdRate,
  cryptoPrices = {},
  marketQuotes = null,
  cclRate = null,
  marketStatus = null
) {
  const asset = normalizeAsset(rawAsset);
  const rate = Number(usdRate) || 1;
  const effectiveCcl = Number(cclRate) > 0 ? Number(cclRate) : rate;
  const toARS = (val, curr) => (curr === 'USD' ? val * rate : val);

  const isUnitBased =
    (UNIT_BASED_TYPES.has(asset.assetType) || asset.assetType === 'fci') &&
    Number(asset.quantity) > 0;
  const quotedPer100 = isUnitBased && isAssetQuotedPer100(asset);
  const priceDivisor = quotedPer100 ? 100 : 1;

  let currentNative = 0;
  let costNative = 0;
  let liveUnitPrice = null;
  let change24h = null;
  let liveQuote = null;
  let effectiveUnitPrice =
    Number(asset.currentPrice) || Number(asset.avgPrice) || 0;

  if (isUnitBased) {
    const qty = Number(asset.quantity) || 0;
    const resolvedQuote = resolveAssetLiveQuote(
      asset,
      marketQuotes,
      cryptoPrices,
      effectiveCcl,
      marketStatus
    );

    if (resolvedQuote && Number(resolvedQuote.price) > 0) {
      liveQuote = resolvedQuote;
      liveUnitPrice = resolvedQuote.price;
      change24h =
        resolvedQuote.changePct !== null &&
        resolvedQuote.changePct !== undefined
          ? Number(resolvedQuote.changePct)
          : null;
      effectiveUnitPrice = liveUnitPrice;
    }

    currentNative = (qty * effectiveUnitPrice) / priceDivisor;
    const avg = Number(asset.avgPrice) || effectiveUnitPrice;
    costNative =
      Number(asset.initialValue) > 0
        ? Number(asset.initialValue)
        : (qty * avg) / priceDivisor;
  } else {
    currentNative = Number(asset.amount) || 0;
    costNative =
      Number(asset.initialValue) > 0
        ? Number(asset.initialValue)
        : currentNative;
  }

  const currentARS = toARS(currentNative, asset.currency);
  const costARS = toARS(costNative, asset.currency);
  const currentUSD = rate > 0 ? currentARS / rate : 0;
  const costUSD = rate > 0 ? costARS / rate : 0;
  const pnlNative = currentNative - costNative;
  const pnlARS = currentARS - costARS;
  const pnlUSD = currentUSD - costUSD;
  const pnlPct = costNative > 0 ? (pnlNative / costNative) * 100 : 0;

  const dpt = calcDaysHeld(asset.purchaseDate, asset.dpt);
  const computedTna =
    asset.assetType === 'fci' || asset.assetType === 'plazo_fijo'
      ? Number(asset.tna) || 0
      : dpt > 0
      ? (pnlPct / dpt) * 365
      : 0;

  // Daily performance: live change % for quoted assets; estimated daily yield for FCI/PF; manual fallback
  let dailyVarPct =
    change24h !== null ? change24h : Number(asset.dailyVariationPct) || 0;
  if (
    change24h === null &&
    !Number(asset.dailyVariationPct) &&
    (asset.assetType === 'fci' || asset.assetType === 'plazo_fijo') &&
    Number(asset.tna) > 0
  ) {
    dailyVarPct = Number(asset.tna) / 365;
  }

  // Exact daily delta: currentValue - (currentValue / (1 + pct/100))
  const dailyVarAbs =
    dailyVarPct !== 0 && 1 + dailyVarPct / 100 > 0
      ? currentNative - currentNative / (1 + dailyVarPct / 100)
      : 0;
  const dailyVarARS = toARS(dailyVarAbs, asset.currency);
  const dailyVarUSD = rate > 0 ? dailyVarARS / rate : 0;
  const dailyUnitDelta =
    isUnitBased && dailyVarPct !== 0 && 1 + dailyVarPct / 100 > 0
      ? effectiveUnitPrice - effectiveUnitPrice / (1 + dailyVarPct / 100)
      : 0;

  const monthlyYieldARS =
    (asset.assetType === 'fci' || asset.assetType === 'plazo_fijo') &&
    Number(asset.tna) > 0
      ? (currentARS * (Number(asset.tna) / 100)) / 12
      : 0;

  return {
    asset,
    isUnitBased,
    quotedPer100,
    effectiveUnitPrice,
    liveUnitPrice,
    liveQuote,
    change24h,
    dailyVarPct,
    dailyVarAbs,
    dailyVarARS,
    dailyVarUSD,
    dailyUnitDelta,
    currentNative,
    costNative,
    pnlNative,
    currentARS,
    currentUSD,
    costARS,
    costUSD,
    pnlARS,
    pnlUSD,
    pnlPct,
    dpt,
    tna: computedTna,
    monthlyYieldARS,
  };
}

function formatMoney(amount, currency, decimals = false) {
  if (currency === 'USD') return formatUSD(amount, { showDecimals: decimals });
  return formatARS(amount, { showDecimals: decimals });
}

function formatSignedMoney(amount, currency, decimals = false) {
  const sign = amount > 0 ? '+' : '';
  return `${sign}${formatMoney(amount, currency, decimals)}`;
}

function formatSignedPct(val) {
  const num = Number(val) || 0;
  const sign = num > 0 ? '+' : '';
  return `${sign}${num.toFixed(2).replace('.', ',')}%`;
}

function formatQty(qty) {
  const n = Number(qty) || 0;
  if (Number.isInteger(n)) return String(n);
  return n.toLocaleString('es-AR', { maximumFractionDigits: 6 });
}

export default function PortfolioSection({
  assets,
  onChangeAssets,
  tenders = [],
  onChangeTenders,
  portfolioHistory = [],
  onChangePortfolioHistory,
  usdRate,
  cclRate = 0,
  cryptoPrices,
  marketQuotes = null,
  marketStatus: marketStatusProp = null,
  refreshingQuotes = false,
  quoteError = '',
  missingFinnhubKey = false,
  onRefreshQuotes,
  onOpenFinanceSettings,
}) {
  const [viewMode, setViewMode] = useState('watchlist'); // 'watchlist' | 'tenders' | 'charts'
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState('daily_pct');
  const [showAddForm, setShowAddForm] = useState(false);

  // Quick inline edit state
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({});

  // Detailed thesis/notes modal
  const [analysisAssetId, setAnalysisAssetId] = useState(null);
  const [newLogNote, setNewLogNote] = useState('');

  const [form, setForm] = useState({
    assetType: 'cedear',
    fciMode: 'cuotapartes', // 'cuotapartes' | 'remunerada'
    fciPanel: 'rentaFija',
    fciFundName: '',
    ticker: '',
    underlyingTicker: '',
    cedearRatio: '',
    name: '',
    quantity: '',
    avgPrice: '',
    currentPrice: '',
    purchaseDate: getTodayISO(),
    dpt: '',
    amount: '',
    tna: '34',
    currency: 'ARS',
    quotePer100: true,
    paymentCurrency: 'USD',
    couponRate: '',
    nextCouponDate: '',
  });
  const [fciSearchResults, setFciSearchResults] = useState([]);
  const [fciSearching, setFciSearching] = useState(false);
  const [fciSearchError, setFciSearchError] = useState('');

  const marketStatus = useMemo(
    () => marketStatusProp || getArgentinaMarketStatus(),
    [marketStatusProp]
  );

  const normalizedAssets = useMemo(
    () => (assets || []).map(normalizeAsset).filter(Boolean),
    [assets]
  );

  const hasCedears = useMemo(
    () => normalizedAssets.some((a) => a.assetType === 'cedear'),
    [normalizedAssets]
  );

  const hasFixedIncome = useMemo(
    () => normalizedAssets.some((a) => FIXED_INCOME_TYPES.has(a.assetType)),
    [normalizedAssets]
  );

  const activeTendersCount = useMemo(
    () => (tenders || []).filter((t) => t.status !== 'adjudicado').length,
    [tenders]
  );

  const upcomingCoupons = useMemo(() => {
    const todayISO = getTodayISO();
    return normalizedAssets
      .filter((a) => FIXED_INCOME_TYPES.has(a.assetType) && a.nextCouponDate)
      .map((a) => ({
        asset: a,
        daysRemaining: getEventDaysRemaining(a.nextCouponDate, todayISO),
      }))
      .sort((a, b) =>
        String(a.asset.nextCouponDate).localeCompare(
          String(b.asset.nextCouponDate)
        )
      );
  }, [normalizedAssets]);

  const summary = useMemo(() => {
    const valuations = normalizedAssets.map((a) =>
      computeAssetValuation(
        a,
        usdRate,
        cryptoPrices,
        marketQuotes,
        cclRate,
        marketStatus
      )
    );
    const totalARS = valuations.reduce((s, v) => s + v.currentARS, 0);
    const totalCostARS = valuations.reduce((s, v) => s + v.costARS, 0);
    const totalPnlARS = totalARS - totalCostARS;
    const totalPnlPct = totalCostARS > 0 ? (totalPnlARS / totalCostARS) * 100 : 0;
    const totalUSD = usdRate > 0 ? totalARS / usdRate : 0;
    const totalPnlUSD = usdRate > 0 ? totalPnlARS / usdRate : 0;

    const totalDailyARS = valuations.reduce((s, v) => s + v.dailyVarARS, 0);
    const totalDailyUSD = usdRate > 0 ? totalDailyARS / usdRate : 0;
    const prevDayARS = totalARS - totalDailyARS;
    const totalDailyPct =
      prevDayARS > 0 ? (totalDailyARS / prevDayARS) * 100 : 0;

    const greenCount = valuations.filter((v) => v.dailyVarPct > 0.005).length;
    const redCount = valuations.filter((v) => v.dailyVarPct < -0.005).length;
    const monthlyYieldARS = valuations.reduce((s, v) => s + v.monthlyYieldARS, 0);

    const byType = Object.values(ASSET_TYPES)
      .map((t) => {
        const items = valuations.filter((v) => v.asset.assetType === t.id);
        const valueARS = items.reduce((s, v) => s + v.currentARS, 0);
        const pct = totalARS > 0 ? (valueARS / totalARS) * 100 : 0;
        return { ...t, items, valueARS, pct };
      })
      .filter((t) => t.items.length > 0);

    return {
      valuations,
      totalARS,
      totalUSD,
      totalPnlARS,
      totalPnlUSD,
      totalPnlPct,
      totalDailyARS,
      totalDailyUSD,
      totalDailyPct,
      greenCount,
      redCount,
      monthlyYieldARS,
      byType,
    };
  }, [normalizedAssets, usdRate, cryptoPrices, marketQuotes, cclRate, marketStatus]);

  const displayedValuations = useMemo(() => {
    const filtered =
      typeFilter === 'all'
        ? summary.valuations
        : summary.valuations.filter((v) => v.asset.assetType === typeFilter);

    const list = [...filtered];
    list.sort((a, b) => {
      if (sortBy === 'daily_pct') {
        if (b.dailyVarPct !== a.dailyVarPct) return b.dailyVarPct - a.dailyVarPct;
        return b.currentARS - a.currentARS;
      }
      if (sortBy === 'daily_ars') {
        if (b.dailyVarARS !== a.dailyVarARS) return b.dailyVarARS - a.dailyVarARS;
        return b.currentARS - a.currentARS;
      }
      if (sortBy === 'pnl_pct') {
        return b.pnlPct - a.pnlPct;
      }
      if (sortBy === 'alpha') {
        const ta = (a.asset.ticker || a.asset.name || '').toUpperCase();
        const tb = (b.asset.ticker || b.asset.name || '').toUpperCase();
        return ta.localeCompare(tb);
      }
      // default 'value'
      return b.currentARS - a.currentARS;
    });
    return list;
  }, [summary.valuations, typeFilter, sortBy]);

  const analysisValuation = useMemo(
    () =>
      summary.valuations.find((v) => v.asset.id === analysisAssetId) || null,
    [summary.valuations, analysisAssetId]
  );

  const handleTypeSelect = (nextType) => {
    setFciSearchResults([]);
    setFciSearchError('');
    setForm((p) => ({
      ...p,
      assetType: nextType,
      fciMode: 'cuotapartes',
      fciPanel: 'rentaFija',
      fciFundName: '',
      currency:
        nextType === 'cripto' ||
        nextType === 'accion_usa' ||
        nextType === 'corporativos'
          ? 'USD'
          : 'ARS',
      ticker: nextType === 'cripto' ? 'BTC' : '',
      underlyingTicker: '',
      cedearRatio: '',
      quotePer100: FIXED_INCOME_TYPES.has(nextType),
      paymentCurrency: nextType === 'letras' ? 'ARS' : 'USD',
      couponRate: '',
      nextCouponDate: '',
    }));
  };

  const handleFormTickerChange = (rawVal) => {
    const upper = rawVal.toUpperCase();
    setForm((p) => {
      if (p.assetType === 'fci' && p.fciMode === 'cuotapartes') {
        const preset = suggestFciPreset(upper);
        if (preset) {
          return {
            ...p,
            ticker: upper,
            fciPanel: preset.panel,
            fciFundName: preset.fundName,
            name: p.name || preset.fundName,
            currency: preset.currency || p.currency,
          };
        }
        return { ...p, ticker: upper };
      }
      if (p.assetType !== 'cedear') {
        return { ...p, ticker: upper };
      }
      const cleanUs = normalizeUsTicker(upper);
      const suggested = suggestCedearRatio(cleanUs);
      return {
        ...p,
        ticker: upper,
        underlyingTicker:
          !p.underlyingTicker || p.underlyingTicker === normalizeUsTicker(p.ticker)
            ? cleanUs
            : p.underlyingTicker,
        cedearRatio: suggested ? String(suggested) : p.cedearRatio,
      };
    });
  };

  const handleSearchCafci = async () => {
    const q = (form.fciFundName || form.name || form.ticker || '').trim();
    if (q.length < 2) {
      setFciSearchError('Escribí al menos 2 letras del fondo (ej. Balanz, Fima, Galileo).');
      return;
    }
    setFciSearching(true);
    setFciSearchError('');
    try {
      const results = await searchCafciFunds(q, form.fciPanel || 'rentaFija');
      setFciSearchResults(results);
      if (results.length === 0) {
        setFciSearchError('No se encontraron fondos en esa categoría. Probá otra categoría CAFCI.');
      }
    } catch {
      setFciSearchError('No se pudo consultar ArgentinaDatos ahora.');
    } finally {
      setFciSearching(false);
    }
  };

  const handleAddAsset = (e) => {
    e.preventDefault();
    const isFciCuotapartes =
      form.assetType === 'fci' && form.fciMode === 'cuotapartes';
    const isUnit = UNIT_BASED_TYPES.has(form.assetType) || isFciCuotapartes;
    const isYield =
      (form.assetType === 'fci' && !isFciCuotapartes) ||
      form.assetType === 'plazo_fijo';

    const ticker = form.ticker.toUpperCase().trim();
    const fciPreset = isFciCuotapartes ? suggestFciPreset(ticker) : null;
    const resolvedFciFundName = isFciCuotapartes
      ? (form.fciFundName || fciPreset?.fundName || form.name || '').trim()
      : '';
    const defaultPrefix =
      form.assetType === 'cedear'
        ? `CEDEAR ${ticker}`
        : form.assetType === 'accion_usa'
        ? `${ticker} (USA)`
        : form.assetType === 'accion_ar'
        ? `${ticker} (BYMA)`
        : form.assetType === 'bonos'
        ? `BONO ${ticker}`
        : form.assetType === 'corporativos'
        ? `ON ${ticker}`
        : form.assetType === 'letras'
        ? `LETRA ${ticker}`
        : isFciCuotapartes
        ? resolvedFciFundName || `FCI ${ticker}`
        : ticker;
    const name =
      form.name.trim() ||
      (ticker ? defaultPrefix : ASSET_TYPES[form.assetType]?.fullLabel);
    if (!name) return;

    let newAsset;
    if (isUnit) {
      const qty = Number.parseFloat(String(form.quantity).replace(',', '.'));
      const avg = Number.parseFloat(String(form.avgPrice).replace(',', '.'));
      const cur = Number.parseFloat(String(form.currentPrice).replace(',', '.'));
      const dptVal = Number.parseInt(String(form.dpt), 10);
      const ratioVal = Number.parseFloat(
        String(form.cedearRatio).replace(',', '.')
      );
      if (!Number.isFinite(qty) || qty <= 0) return;

      const cgId =
        form.assetType === 'cripto' ? resolveCoinGeckoId(ticker) : undefined;
      const liveFallback =
        cgId && cryptoPrices[cgId]?.usd ? cryptoPrices[cgId].usd : 0;

      const cleanUnderlying =
        form.assetType === 'cedear'
          ? normalizeUsTicker(form.underlyingTicker || ticker)
          : undefined;
      const finalRatio =
        form.assetType === 'cedear'
          ? Number.isFinite(ratioVal) && ratioVal > 0
            ? ratioVal
            : suggestCedearRatio(cleanUnderlying) || undefined
          : undefined;
      const isFixedInc = FIXED_INCOME_TYPES.has(form.assetType);
      const couponVal = Number.parseFloat(
        String(form.couponRate).replace(',', '.')
      );

      newAsset = {
        id: createId('asset'),
        name,
        assetType: form.assetType,
        ticker: ticker || name.slice(0, 5).toUpperCase(),
        underlyingTicker: cleanUnderlying || undefined,
        cedearRatio: finalRatio,
        fciPanel: isFciCuotapartes
          ? form.fciPanel || fciPreset?.panel || 'rentaFija'
          : undefined,
        fciFundName: isFciCuotapartes
          ? resolvedFciFundName || undefined
          : undefined,
        coinGeckoId: cgId || undefined,
        quantity: qty,
        avgPrice:
          Number.isFinite(avg) && avg > 0 ? avg : liveFallback || cur || 0,
        currentPrice:
          Number.isFinite(cur) && cur > 0
            ? cur
            : liveFallback || (Number.isFinite(avg) ? avg : 0),
        quotePer100: isFixedInc ? Boolean(form.quotePer100) : undefined,
        paymentCurrency: isFixedInc ? form.paymentCurrency || 'USD' : undefined,
        couponRate:
          isFixedInc && Number.isFinite(couponVal) && couponVal >= 0
            ? couponVal
            : undefined,
        nextCouponDate:
          isFixedInc && form.nextCouponDate ? form.nextCouponDate : undefined,
        purchaseDate: form.purchaseDate || getTodayISO(),
        dpt: Number.isFinite(dptVal) && dptVal > 0 ? dptVal : undefined,
        currency: form.currency,
        analysis: {},
      };
    } else {
      const amt = Number.parseFloat(String(form.amount).replace(',', '.'));
      const tna = Number.parseFloat(String(form.tna).replace(',', '.'));
      if (!Number.isFinite(amt) || amt < 0) return;
      newAsset = {
        id: createId('asset'),
        name,
        ticker: ticker || (form.assetType === 'fci' ? 'FCI' : form.currency),
        assetType: form.assetType,
        amount: amt,
        purchaseDate: form.purchaseDate || getTodayISO(),
        tna: isYield && Number.isFinite(tna) && tna > 0 ? tna : undefined,
        currency: form.currency,
        analysis: {},
      };
    }

    onChangeAssets((prev) => [...prev, newAsset]);
    setFciSearchResults([]);
    setFciSearchError('');
    setForm({
      assetType: 'cedear',
      fciMode: 'cuotapartes',
      fciPanel: 'rentaFija',
      fciFundName: '',
      ticker: '',
      underlyingTicker: '',
      cedearRatio: '',
      name: '',
      quantity: '',
      avgPrice: '',
      currentPrice: '',
      purchaseDate: getTodayISO(),
      dpt: '',
      amount: '',
      tna: '34',
      currency: 'ARS',
      quotePer100: true,
      paymentCurrency: 'USD',
      couponRate: '',
      nextCouponDate: '',
    });
    setShowAddForm(false);
  };

  const startEdit = (v) => {
    setEditingId(v.asset.id);
    const inferredUnderlying =
      v.asset.underlyingTicker ||
      (v.asset.assetType === 'cedear' ? normalizeUsTicker(v.asset.ticker) : '');
    const inferredRatio =
      v.asset.cedearRatio ||
      (v.asset.assetType === 'cedear'
        ? suggestCedearRatio(inferredUnderlying) || ''
        : '');
    const fciPreset =
      v.asset.assetType === 'fci' ? suggestFciPreset(v.asset.ticker) : null;
    setEditDraft({
      assetType: v.asset.assetType,
      fciMode: v.isUnitBased ? 'cuotapartes' : 'remunerada',
      fciPanel: v.asset.fciPanel || fciPreset?.panel || 'rentaFija',
      fciFundName: v.asset.fciFundName || fciPreset?.fundName || '',
      ticker: v.asset.ticker ?? '',
      underlyingTicker: inferredUnderlying,
      cedearRatio: inferredRatio ? String(inferredRatio) : '',
      name: v.asset.name ?? '',
      currency: v.asset.currency || 'ARS',
      quantity: v.isUnitBased ? (v.asset.quantity ?? '') : '1',
      avgPrice: v.isUnitBased
        ? (v.asset.avgPrice ?? '')
        : String(v.currentNative || ''),
      currentPrice: v.isUnitBased
        ? (v.asset.currentPrice ?? v.effectiveUnitPrice ?? '')
        : String(v.currentNative || ''),
      quotePer100: isAssetQuotedPer100(v.asset),
      manualPriceOverride: Boolean(v.asset.manualPriceOverride),
      paymentCurrency:
        v.asset.paymentCurrency ||
        (v.asset.assetType === 'letras' ? 'ARS' : 'USD'),
      couponRate:
        v.asset.couponRate !== undefined && v.asset.couponRate !== null
          ? String(v.asset.couponRate)
          : '',
      nextCouponDate: v.asset.nextCouponDate || '',
      purchaseDate: v.asset.purchaseDate || getTodayISO(),
      dpt: v.asset.dpt ?? '',
      dailyVariationPct: v.asset.dailyVariationPct ?? '0',
      amount: v.isUnitBased
        ? String(Math.round(v.currentNative * 100) / 100)
        : (v.asset.amount ?? ''),
      tna: v.asset.tna ?? '',
    });
  };

  const handleChangeAssetCategory = (assetId, nextType) => {
    if (!ASSET_TYPES[nextType]) return;
    onChangeAssets((prev) =>
      prev.map((raw) => {
        if (raw.id !== assetId) return raw;
        const a = normalizeAsset(raw);
        if (a.assetType === nextType) return a;
        const val = computeAssetValuation(
          a,
          usdRate,
          cryptoPrices,
          marketQuotes,
          cclRate,
          marketStatus
        );
        const nextIsUnit = UNIT_BASED_TYPES.has(nextType);
        const cgId =
          nextType === 'cripto'
            ? resolveCoinGeckoId(a.ticker, a.coinGeckoId)
            : undefined;

        if (nextIsUnit) {
          const hadUnits = Number(a.quantity) > 0;
          return {
            ...a,
            assetType: nextType,
            coinGeckoId: cgId || undefined,
            quantity: hadUnits ? a.quantity : 1,
            avgPrice: hadUnits
              ? a.avgPrice || val.effectiveUnitPrice
              : val.currentNative,
            currentPrice: hadUnits
              ? a.currentPrice || val.effectiveUnitPrice
              : val.currentNative,
          };
        }

        return {
          ...a,
          assetType: nextType,
          coinGeckoId: undefined,
          amount: Math.round(val.currentNative * 100) / 100,
          quantity: undefined,
          avgPrice: undefined,
          currentPrice: undefined,
        };
      })
    );
  };

  const saveEdit = (v) => {
    const nextType = ASSET_TYPES[editDraft.assetType]
      ? editDraft.assetType
      : v.asset.assetType;
    const nextIsFciCuotapartes =
      nextType === 'fci' && editDraft.fciMode === 'cuotapartes';
    const nextIsUnit =
      UNIT_BASED_TYPES.has(nextType) || nextIsFciCuotapartes;
    const nextTicker = String(editDraft.ticker ?? v.asset.ticker ?? '')
      .toUpperCase()
      .trim();
    const nextName = String(editDraft.name ?? v.asset.name ?? '').trim();
    const nextCurrency = editDraft.currency === 'USD' ? 'USD' : 'ARS';

    onChangeAssets((prev) =>
      prev.map((a) => {
        if (a.id !== v.asset.id) return a;
        const dptVal = Number.parseInt(String(editDraft.dpt), 10);
        const dailyVar = Number.parseFloat(
          String(editDraft.dailyVariationPct).replace(',', '.')
        );
        const ratioVal = Number.parseFloat(
          String(editDraft.cedearRatio).replace(',', '.')
        );
        const cgId =
          nextType === 'cripto'
            ? resolveCoinGeckoId(nextTicker || a.ticker, a.coinGeckoId)
            : undefined;

        if (nextIsUnit) {
          const qty = Number.parseFloat(
            String(editDraft.quantity).replace(',', '.')
          );
          const avg = Number.parseFloat(
            String(editDraft.avgPrice).replace(',', '.')
          );
          const cur = Number.parseFloat(
            String(editDraft.currentPrice).replace(',', '.')
          );
          const cleanUnderlying =
            nextType === 'cedear'
              ? normalizeUsTicker(
                  editDraft.underlyingTicker || nextTicker || a.ticker
                )
              : undefined;
          const isFixedInc = FIXED_INCOME_TYPES.has(nextType);
          const couponVal = Number.parseFloat(
            String(editDraft.couponRate).replace(',', '.')
          );
          const fciPreset = nextIsFciCuotapartes
            ? suggestFciPreset(nextTicker || a.ticker)
            : null;
          return {
            ...a,
            assetType: nextType,
            ticker: nextTicker || a.ticker,
            underlyingTicker: cleanUnderlying || undefined,
            cedearRatio:
              nextType === 'cedear' && Number.isFinite(ratioVal) && ratioVal > 0
                ? ratioVal
                : nextType === 'cedear'
                ? suggestCedearRatio(cleanUnderlying) || undefined
                : undefined,
            fciPanel: nextIsFciCuotapartes
              ? editDraft.fciPanel || fciPreset?.panel || 'rentaFija'
              : undefined,
            fciFundName: nextIsFciCuotapartes
              ? (editDraft.fciFundName || fciPreset?.fundName || '').trim() ||
                undefined
              : undefined,
            name: nextName || a.name,
            currency: nextCurrency,
            coinGeckoId: cgId || undefined,
            quantity:
              Number.isFinite(qty) && qty > 0 ? qty : Number(a.quantity) || 1,
            avgPrice:
              Number.isFinite(avg) && avg >= 0
                ? avg
                : Number(a.avgPrice) || v.currentNative,
            currentPrice:
              Number.isFinite(cur) && cur >= 0
                ? cur
                : Number(a.currentPrice) || v.currentNative,
            quotePer100: isFixedInc ? Boolean(editDraft.quotePer100) : undefined,
            manualPriceOverride: Boolean(editDraft.manualPriceOverride),
            paymentCurrency: isFixedInc
              ? editDraft.paymentCurrency || 'USD'
              : undefined,
            couponRate:
              isFixedInc && Number.isFinite(couponVal) && couponVal >= 0
                ? couponVal
                : undefined,
            nextCouponDate:
              isFixedInc && editDraft.nextCouponDate
                ? editDraft.nextCouponDate
                : undefined,
            purchaseDate: editDraft.purchaseDate || a.purchaseDate,
            dpt: Number.isFinite(dptVal) && dptVal > 0 ? dptVal : undefined,
            dailyVariationPct: Number.isFinite(dailyVar) ? dailyVar : 0,
            initialValue: undefined,
          };
        }
        const amt = Number.parseFloat(
          String(editDraft.amount).replace(',', '.')
        );
        const tna = Number.parseFloat(String(editDraft.tna).replace(',', '.'));
        return {
          ...a,
          assetType: nextType,
          ticker: nextTicker || a.ticker,
          name: nextName || a.name,
          currency: nextCurrency,
          coinGeckoId: undefined,
          amount:
            Number.isFinite(amt) && amt >= 0
              ? amt
              : Math.round(v.currentNative * 100) / 100,
          tna:
            nextType === 'fci' || nextType === 'plazo_fijo'
              ? Number.isFinite(tna) && tna >= 0
                ? tna
                : a.tna
              : undefined,
          quantity: undefined,
          avgPrice: undefined,
          currentPrice: undefined,
          purchaseDate: editDraft.purchaseDate || a.purchaseDate,
        };
      })
    );
    setEditingId(null);
  };

  const updateAssetAnalysis = (assetId, patch) => {
    onChangeAssets((prev) =>
      prev.map((a) =>
        a.id === assetId
          ? {
              ...a,
              analysis: {
                ...(a.analysis || {}),
                ...patch,
                updatedAt: getTodayISO(),
              },
            }
          : a
      )
    );
  };

  const handleAddAnalysisNote = (assetId) => {
    const text = newLogNote.trim();
    if (!text) return;
    onChangeAssets((prev) =>
      prev.map((a) => {
        if (a.id !== assetId) return a;
        const curNotes = a.analysis?.journal || [];
        return {
          ...a,
          analysis: {
            ...(a.analysis || {}),
            journal: [
              { id: createId('an'), date: getTodayISO(), text },
              ...curNotes,
            ],
            updatedAt: getTodayISO(),
          },
        };
      })
    );
    setNewLogNote('');
  };

  const handleDeleteAnalysisNote = (assetId, noteId) => {
    onChangeAssets((prev) =>
      prev.map((a) => {
        if (a.id !== assetId) return a;
        return {
          ...a,
          analysis: {
            ...(a.analysis || {}),
            journal: (a.analysis?.journal || []).filter((n) => n.id !== noteId),
          },
        };
      })
    );
  };

  const handleDeleteAsset = (id) => {
    onChangeAssets((prev) => prev.filter((a) => a.id !== id));
    if (analysisAssetId === id) setAnalysisAssetId(null);
    if (editingId === id) setEditingId(null);
  };

  const handleSnapshotPortfolio = () => {
    const today = getTodayISO();
    onChangePortfolioHistory?.((prev) => {
      const filtered = (prev || []).filter((p) => p.date !== today);
      return [
        ...filtered,
        {
          date: today,
          totalARS: Math.round(summary.totalARS),
          totalUSD: Math.round(summary.totalUSD),
        },
      ].sort((a, b) => a.date.localeCompare(b.date));
    });
  };

  const historyChartData = useMemo(() => {
    const base = [...(portfolioHistory || [])];
    const today = getTodayISO();
    const hasToday = base.some((p) => p.date === today);
    if (!hasToday && summary.totalARS > 0) {
      base.push({
        date: today,
        totalARS: Math.round(summary.totalARS),
        totalUSD: Math.round(summary.totalUSD),
      });
    }
    return base
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((p) => ({
        ...p,
        label: formatShortDate(p.date),
      }));
  }, [portfolioHistory, summary.totalARS, summary.totalUSD]);

  const dailyUp = summary.totalDailyARS > 0.5;
  const dailyDown = summary.totalDailyARS < -0.5;
  const pnlPositive = summary.totalPnlARS >= 0;

  return (
    <div className="space-y-4">
      {/* ================================================================ */}
      {/* 1. HERO MINIMALISTA — PATRIMONIO + RENDIMIENTO DIARIO PROTAGONISTA */}
      {/* ================================================================ */}
      <section className="surface-card p-5 space-y-5">
        {/* Top Row: Total Value + Market Status + Quick Actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-zinc-400">
                Portfolio total
              </span>
              <span
                title={marketStatus.detail}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] ${
                  marketStatus.isOpen
                    ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                    : 'border-[#23232C] bg-[#08080B] text-zinc-400'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    marketStatus.isOpen
                      ? 'bg-emerald-400 animate-pulse'
                      : 'bg-zinc-500'
                  }`}
                />
                <span>{marketStatus.shortLabel}</span>
              </span>
              {hasCedears && Number(cclRate) > 0 && (
                <span className="mono-num rounded-full border border-[#1E1E26] bg-[#08080B] px-2 py-0.5 text-[10px] text-zinc-500">
                  CCL {formatARS(cclRate)}
                </span>
              )}
              {hasFixedIncome && (
                <span
                  title="Rueda BYMA de Renta Fija vía Data912 (Lun–Vie 11:00–17:00 AR)"
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] ${
                    marketStatus.bymaOpen
                      ? 'border-teal-500/25 bg-teal-500/10 text-teal-300'
                      : 'border-[#1E1E26] bg-[#08080B] text-zinc-500'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      marketStatus.bymaOpen ? 'bg-teal-400' : 'bg-zinc-600'
                    }`}
                  />
                  <span>
                    {marketStatus.bymaOpen ? 'BYMA 11–17h' : 'BYMA cerrada'}
                  </span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <p className="mono-num text-3xl sm:text-4xl font-semibold tracking-tight text-white">
                {formatARS(summary.totalARS)}
              </p>
              <span className="mono-num text-sm text-zinc-400">
                {formatUSD(summary.totalUSD, { showDecimals: false })}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onRefreshQuotes && (
              <button
                type="button"
                onClick={() => onRefreshQuotes(true)}
                disabled={refreshingQuotes}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#22222A] bg-[#09090C] px-3 py-2 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    refreshingQuotes ? 'animate-spin' : ''
                  }`}
                />
                <span>
                  Actualizar
                  {marketQuotes?.updatedAt
                    ? ` · ${formatTimeHHMM(marketQuotes.updatedAt)}`
                    : ''}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nuevo activo</span>
            </button>
          </div>
        </div>

        {/* 2 Primary Performance Cards: HOY (Rendimiento Diario) vs ACUMULADO (P&L) */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Rendimiento de HOY */}
          <div
            className={`rounded-2xl border p-4 transition-colors ${
              dailyUp
                ? 'border-emerald-500/20 bg-emerald-500/[0.04]'
                : dailyDown
                ? 'border-rose-500/20 bg-rose-500/[0.04]'
                : 'border-[#1E1E24] bg-[#08080A]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-400">
                Rendimiento hoy
              </span>
              <span
                className={`mono-num inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                  dailyUp
                    ? 'border-emerald-500/25 bg-emerald-500/15 text-emerald-300'
                    : dailyDown
                    ? 'border-rose-500/25 bg-rose-500/15 text-rose-300'
                    : 'border-[#25252E] bg-[#121216] text-zinc-400'
                }`}
              >
                {dailyUp ? (
                  <ArrowUpRight className="h-3 w-3" />
                ) : dailyDown ? (
                  <ArrowDownRight className="h-3 w-3" />
                ) : null}
                {formatSignedPct(summary.totalDailyPct)}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <p
                className={`mono-num text-2xl font-semibold tracking-tight ${
                  dailyUp
                    ? 'text-emerald-400'
                    : dailyDown
                    ? 'text-rose-400'
                    : 'text-zinc-200'
                }`}
              >
                {formatSignedMoney(summary.totalDailyARS, 'ARS')}
              </p>
              <span
                className={`mono-num text-xs ${
                  dailyUp
                    ? 'text-emerald-300/75'
                    : dailyDown
                    ? 'text-rose-300/75'
                    : 'text-zinc-500'
                }`}
              >
                {formatSignedMoney(
                  summary.totalDailyUSD,
                  'USD',
                  Math.abs(summary.totalDailyUSD) < 100
                )}
              </span>
            </div>

            <p className="mt-1.5 text-[11px] text-zinc-500">
              {summary.greenCount > 0 || summary.redCount > 0 ? (
                <>
                  <span className="text-emerald-400/90">
                    {summary.greenCount} en alza
                  </span>
                  {' · '}
                  <span className="text-rose-400/90">
                    {summary.redCount} en baja
                  </span>
                  {!marketStatus.isOpen ? ' · Cripto 24/7' : ''}
                </>
              ) : (
                <span>Sin variaciones diarias registradas todavía</span>
              )}
            </p>
          </div>

          {/* P&L Acumulado vs Compra */}
          <div className="rounded-2xl border border-[#1E1E24] bg-[#08080A] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-400">
                P&amp;L total vs. compra
              </span>
              <span
                className={`mono-num inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                  pnlPositive
                    ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300'
                    : 'border-rose-500/20 bg-rose-500/10 text-rose-300'
                }`}
              >
                {pnlPositive ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}
                {formatSignedPct(summary.totalPnlPct)}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <p
                className={`mono-num text-2xl font-semibold tracking-tight ${
                  summary.totalPnlARS === 0
                    ? 'text-zinc-200'
                    : pnlPositive
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }`}
              >
                {formatSignedMoney(summary.totalPnlARS, 'ARS')}
              </p>
              <span className="mono-num text-xs text-zinc-400">
                {formatSignedMoney(summary.totalPnlUSD, 'USD', false)}
              </span>
            </div>

            <p className="mt-1.5 text-[11px] text-zinc-500">
              {summary.valuations.length}{' '}
              {summary.valuations.length === 1 ? 'activo' : 'activos'} en
              cartera
              {summary.monthlyYieldARS > 0 && (
                <span className="mono-num text-violet-300/90">
                  {' '}
                  · +{formatARS(summary.monthlyYieldARS)}/mes FCI/PF
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Optional alerts (Finnhub missing key or API error) */}
        {(missingFinnhubKey || quoteError) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-3.5 py-2 text-xs">
            <span className="text-amber-200/90">
              {missingFinnhubKey
                ? 'Cargá tu API Key gratuita de Finnhub para cotizaciones automáticas de Acciones USA y CEDEARs.'
                : quoteError}
            </span>
            {missingFinnhubKey && onOpenFinanceSettings && (
              <button
                type="button"
                onClick={onOpenFinanceSettings}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/25 cursor-pointer"
              >
                <KeyRound className="h-3 w-3" />
                <span>Configurar en Ajustes</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* ================================================================ */}
      {/* 2. FORMULARIO DE NUEVO ACTIVO (desplegable limpio)               */}
      {/* ================================================================ */}
      {showAddForm && (
        <form onSubmit={handleAddAsset} className="surface-card p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-base text-white">Agregar activo</h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {Object.values(ASSET_TYPES).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleTypeSelect(t.id)}
                className={`rounded-xl border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                  form.assetType === t.id
                    ? `${t.badgeClass} font-medium`
                    : 'border-[#22222A] bg-[#08080A] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {t.fullLabel}
              </button>
            ))}
          </div>

          {form.assetType === 'fci' && (
            <div className="inline-flex items-center rounded-xl border border-[#22222A] bg-[#08080A] p-0.5 text-xs">
              <button
                type="button"
                onClick={() =>
                  setForm((p) => ({ ...p, fciMode: 'cuotapartes' }))
                }
                className={`rounded-lg px-3 py-1 transition-colors cursor-pointer ${
                  form.fciMode === 'cuotapartes'
                    ? 'bg-violet-500/20 text-violet-200 font-medium'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                FCI por cuotapartes (CAFCI · ej. BCAHA)
              </button>
              <button
                type="button"
                onClick={() =>
                  setForm((p) => ({ ...p, fciMode: 'remunerada' }))
                }
                className={`rounded-lg px-3 py-1 transition-colors cursor-pointer ${
                  form.fciMode === 'remunerada'
                    ? 'bg-violet-500/20 text-violet-200 font-medium'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                Cuenta remunerada (MP / NX)
              </button>
            </div>
          )}

          {UNIT_BASED_TYPES.has(form.assetType) ||
          (form.assetType === 'fci' && form.fciMode === 'cuotapartes') ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-6">
                <input
                  type="text"
                  placeholder={
                    form.assetType === 'cripto'
                      ? 'Ticker (BTC, ETH, SOL)'
                      : form.assetType === 'accion_usa'
                      ? 'Ticker USA (AAPL, NVDA, SPY)'
                      : form.assetType === 'accion_ar'
                      ? 'Ticker BYMA (GGAL, YPFD)'
                      : form.assetType === 'bonos'
                      ? 'Ticker (AL30, GD30)'
                      : form.assetType === 'corporativos'
                      ? 'Ticker (YMCQO, MRCAO)'
                      : form.assetType === 'letras'
                      ? 'Ticker (S31E6, S28F6)'
                      : form.assetType === 'fci'
                      ? 'Ticker FCI (BCAHA, BCMMA)'
                      : 'Ticker CEDEAR (AAPL, AMZN)'
                  }
                  value={form.ticker}
                  onChange={(e) => handleFormTickerChange(e.target.value)}
                  required
                  className="mono-num rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                />
                <input
                  type="text"
                  placeholder={
                    form.assetType === 'fci'
                      ? 'Nombre (ej. Balanz Capital Ahorro)'
                      : 'Nombre (opcional)'
                  }
                  value={form.name}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, name: e.target.value }))
                  }
                  className="sm:col-span-2 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                />
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  placeholder={
                    form.assetType === 'fci' ? 'Cuotapartes' : 'Nominales'
                  }
                  value={form.quantity}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, quantity: e.target.value }))
                  }
                  required
                  className="mono-num rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                />
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  placeholder={
                    form.assetType === 'fci'
                      ? 'Precio compra (1 cp.)'
                      : 'Precio compra'
                  }
                  value={form.avgPrice}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, avgPrice: e.target.value }))
                  }
                  className="mono-num rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                />
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    placeholder={
                      (form.assetType === 'cripto' &&
                        CRYPTO_SYMBOL_TO_COINGECKO[form.ticker]) ||
                      form.assetType === 'accion_usa' ||
                      form.assetType === 'cedear' ||
                      form.assetType === 'fci' ||
                      FIXED_INCOME_TYPES.has(form.assetType)
                        ? 'Auto en vivo'
                        : 'Precio hoy'
                    }
                    value={form.currentPrice}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, currentPrice: e.target.value }))
                    }
                    className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] px-2.5 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                  />
                  <select
                    value={form.currency}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, currency: e.target.value }))
                    }
                    className="rounded-xl border border-[#222228] bg-[#060608] px-2 py-2 text-xs text-zinc-200 outline-none"
                  >
                    <option value="ARS">ARS</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
              </div>

              {form.assetType === 'fci' && form.fciMode === 'cuotapartes' && (
                <div className="rounded-xl border border-violet-500/20 bg-violet-500/[0.04] p-3 space-y-2.5">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-6 items-end">
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] text-zinc-500 mb-1">
                        Categoría CAFCI
                      </label>
                      <select
                        value={form.fciPanel}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, fciPanel: e.target.value }))
                        }
                        className="w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-xs text-zinc-200 outline-none"
                      >
                        {FCI_CAFCI_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[10px] text-zinc-500 mb-1">
                        Nombre oficial CAFCI (auto en BCAHA, BCMMA, etc.)
                      </label>
                      <input
                        type="text"
                        placeholder="Ej. Balanz Capital Ahorro - Clase A"
                        value={form.fciFundName}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, fciFundName: e.target.value }))
                        }
                        className="w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleSearchCafci}
                      disabled={fciSearching}
                      className="rounded-xl border border-violet-500/30 bg-violet-500/15 px-3 py-2 text-xs font-medium text-violet-200 hover:bg-violet-500/25 disabled:opacity-50 cursor-pointer"
                    >
                      {fciSearching ? 'Buscando...' : 'Buscar CAFCI'}
                    </button>
                  </div>

                  {fciSearchError && (
                    <p className="text-[11px] text-amber-300">{fciSearchError}</p>
                  )}

                  {fciSearchResults.length > 0 && (
                    <div className="max-h-40 overflow-y-auto divide-y divide-[#1E1E28] rounded-xl border border-[#22222C] bg-[#060608]">
                      {fciSearchResults.map((item) => (
                        <button
                          key={item.normKey}
                          type="button"
                          onClick={() => {
                            setForm((p) => ({
                              ...p,
                              fciFundName: item.fundName,
                              name: p.name || item.fundName,
                              currentPrice: String(
                                Number(item.price.toFixed(4))
                              ),
                            }));
                            setFciSearchResults([]);
                          }}
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-[#12121A] cursor-pointer"
                        >
                          <span className="text-zinc-200 truncate">
                            {item.fundName}
                          </span>
                          <span className="mono-num shrink-0 text-[11px] text-violet-300">
                            ${item.price.toFixed(2)} ({formatSignedPct(item.changePct)})
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {form.assetType === 'cedear' && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-6 items-center rounded-xl border border-lime-500/15 bg-lime-500/[0.03] p-2.5">
                  <input
                    type="text"
                    placeholder="Ticker USA subyacente (ej. AAPL)"
                    value={form.underlyingTicker}
                    onChange={(e) => {
                      const nextUs = e.target.value.toUpperCase();
                      const suggested = suggestCedearRatio(nextUs);
                      setForm((p) => ({
                        ...p,
                        underlyingTicker: nextUs,
                        cedearRatio: suggested
                          ? String(suggested)
                          : p.cedearRatio,
                      }));
                    }}
                    className="mono-num sm:col-span-2 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
                  />
                  <div className="relative sm:col-span-1">
                    <input
                      type="number"
                      step="any"
                      inputMode="decimal"
                      placeholder="Ratio (20)"
                      value={form.cedearRatio}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, cedearRatio: e.target.value }))
                      }
                      className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] pl-3 pr-8 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
                    />
                    <span className="mono-num pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-zinc-500">
                      :1
                    </span>
                  </div>
                  <p className="sm:col-span-3 text-[11px] text-zinc-400">
                    Precio por nominal estimado:{' '}
                    <span className="mono-num text-zinc-200">
                      (USA × CCL) ÷ Ratio
                    </span>
                  </p>
                </div>
              )}

              {FIXED_INCOME_TYPES.has(form.assetType) && (
                <div className="rounded-xl border border-teal-500/15 bg-teal-500/[0.03] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(form.quotePer100)}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            quotePer100: e.target.checked,
                          }))
                        }
                        className="h-3.5 w-3.5 rounded accent-teal-400 cursor-pointer"
                      />
                      <span>Precio cada 100 VN (estándar BYMA)</span>
                    </label>
                    <span className="mono-num text-[10px] text-zinc-500">
                      {form.quotePer100
                        ? 'Posición = nominales × precio ÷ 100'
                        : 'Posición = nominales × precio'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <div>
                      <label className="block text-[10px] text-zinc-500 mb-1">
                        Moneda de pago (opcional)
                      </label>
                      <select
                        value={form.paymentCurrency}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            paymentCurrency: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-xs text-zinc-200 outline-none"
                      >
                        <option value="USD">Paga en USD</option>
                        <option value="ARS">Paga en ARS</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-zinc-500 mb-1">
                        Tasa / Cupón anual % (opc.)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        placeholder="Ej. 8,5"
                        value={form.couponRate}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, couponRate: e.target.value }))
                        }
                        className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-zinc-500 mb-1">
                        Próx. pago renta / amort.
                      </label>
                      <input
                        type="date"
                        value={form.nextCouponDate}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            nextCouponDate: e.target.value,
                          }))
                        }
                        className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-xs text-zinc-200 outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-6">
                <input
                  type="date"
                  value={form.purchaseDate}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, purchaseDate: e.target.value }))
                  }
                  className="mono-num sm:col-span-2 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-xs text-zinc-200 outline-none"
                />
                <input
                  type="number"
                  placeholder="Días tenencia (opcional)"
                  value={form.dpt}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, dpt: e.target.value }))
                  }
                  className="mono-num sm:col-span-2 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-xs text-white placeholder:text-zinc-600 outline-none"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 rounded-xl bg-white px-3 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
                >
                  Agregar activo
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-5">
              <input
                type="text"
                placeholder={
                  form.assetType === 'fci'
                    ? 'Ej. Mercado Pago / FCI Ahorro'
                    : form.assetType === 'plazo_fijo'
                    ? 'Ej. Plazo Fijo Banco'
                    : 'Ej. Caja de ahorro USD'
                }
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                required
                className="sm:col-span-2 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
              />
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  placeholder="Saldo / Capital"
                  value={form.amount}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, amount: e.target.value }))
                  }
                  required
                  className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
                />
                <select
                  value={form.currency}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, currency: e.target.value }))
                  }
                  className="rounded-xl border border-[#222228] bg-[#060608] px-2 py-2 text-xs text-zinc-200 outline-none"
                >
                  <option value="ARS">ARS</option>
                  <option value="USD">USD</option>
                </select>
              </div>
              {form.assetType === 'fci' || form.assetType === 'plazo_fijo' ? (
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    inputMode="decimal"
                    placeholder="TNA %"
                    value={form.tna}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, tna: e.target.value }))
                    }
                    className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] pl-3 pr-10 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
                  />
                  <span className="mono-num pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-zinc-500">
                    TNA
                  </span>
                </div>
              ) : (
                <div className="hidden sm:block" />
              )}
              <button
                type="submit"
                className="rounded-xl bg-white px-3 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
              >
                Agregar
              </button>
            </div>
          )}
        </form>
      )}

      {/* ================================================================ */}
      {/* 3. BARRA DE VISTA, FILTROS Y ORDEN                               */}
      {/* ================================================================ */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        {/* Segmented View Toggle: Precios y Hoy | Licitaciones | Gráficos */}
        <div className="inline-flex items-center self-start rounded-xl border border-[#1E1E26] bg-[#09090C] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setViewMode('watchlist')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
              viewMode === 'watchlist'
                ? 'bg-[#191922] text-white font-medium'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Precios y hoy</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('tenders')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
              viewMode === 'tenders'
                ? 'bg-[#191922] text-white font-medium'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Landmark className="h-3.5 w-3.5" />
            <span>Licitaciones</span>
            {activeTendersCount > 0 && (
              <span className="mono-num rounded-full bg-white/10 px-1.5 py-0.2 text-[10px] text-zinc-200">
                {activeTendersCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('charts')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
              viewMode === 'charts'
                ? 'bg-[#191922] text-white font-medium'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Gráficos</span>
          </button>
        </div>

        {/* Sort selector when in Watchlist view */}
        {viewMode === 'watchlist' && summary.valuations.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <span className="text-[11px] text-zinc-500 shrink-0 mr-0.5">
              Orden:
            </span>
            {SORT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                  sortBy === opt.id
                    ? 'border-zinc-500 bg-[#17171E] text-white font-medium'
                    : 'border-[#1C1C22] bg-[#0A0A0D] text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ================================================================ */}
      {/* MINI RESUMEN DISCRETO: PRÓXIMOS CUPONES (RENTA FIJA)             */}
      {/* ================================================================ */}
      {upcomingCoupons.length > 0 && viewMode !== 'charts' && (
        <section className="surface-card px-4 py-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
              <CalendarClock className="h-3.5 w-3.5 text-teal-400" />
              <span>Próximos cupones</span>
            </div>
            <span className="mono-num text-[10px] text-zinc-500">
              {upcomingCoupons.length}{' '}
              {upcomingCoupons.length === 1 ? 'pago' : 'pagos'}
            </span>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {upcomingCoupons.map(({ asset, daysRemaining }) => {
              const typeMeta = ASSET_TYPES[asset.assetType] || ASSET_TYPES.bonos;
              const isToday = daysRemaining === 0;
              const isPast = daysRemaining !== null && daysRemaining < 0;
              const countdown =
                daysRemaining === null
                  ? ''
                  : isToday
                  ? 'Hoy'
                  : daysRemaining === 1
                  ? 'Mañana'
                  : daysRemaining > 1
                  ? `En ${daysRemaining}d`
                  : `Hace ${Math.abs(daysRemaining)}d`;

              const couponCalendarUrl = buildGoogleCalendarUrl({
                id: `coupon_${asset.id}`,
                title: `Pago Cupón / Renta: ${asset.ticker || asset.name}`,
                date: asset.nextCouponDate,
                category: 'otro',
                notes: [
                  `${typeMeta.fullLabel}: ${asset.name}`,
                  asset.paymentCurrency
                    ? `Moneda de pago: ${asset.paymentCurrency}`
                    : null,
                  asset.couponRate ? `Tasa/Cupón anual: ${asset.couponRate}%` : null,
                ]
                  .filter(Boolean)
                  .join('\n'),
              });

              return (
                <div
                  key={asset.id}
                  className={`shrink-0 flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs ${
                    isToday
                      ? 'border-teal-500/35 bg-teal-500/10'
                      : isPast
                      ? 'border-[#1E1E24] bg-[#08080A] opacity-60'
                      : 'border-[#1E1E26] bg-[#08080B]'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="mono-num font-semibold text-white">
                        {asset.ticker || asset.name}
                      </span>
                      <span
                        className={`rounded px-1 py-0.5 text-[9px] leading-none border ${typeMeta.badgeClass}`}
                      >
                        {asset.paymentCurrency || 'USD'}
                      </span>
                      {Number(asset.couponRate) > 0 && (
                        <span className="mono-num text-[10px] text-emerald-300">
                          {asset.couponRate}%
                        </span>
                      )}
                    </div>
                    <p className="mono-num text-[10px] text-zinc-400 mt-0.5">
                      {formatDateDMY(asset.nextCouponDate)}
                      {countdown && (
                        <span
                          className={`ml-1.5 ${
                            isToday ? 'text-teal-300 font-medium' : 'text-zinc-500'
                          }`}
                        >
                          · {countdown}
                        </span>
                      )}
                    </p>
                  </div>
                  <a
                    href={couponCalendarUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-800 hover:text-sky-300"
                    title="Agendar cobro de cupón en Google Calendar"
                    aria-label="Agendar cupón"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                  </a>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ================================================================ */}
      {/* VISTA A: WATCHLIST MINIMALISTA (PRECIO NOMINAL + RENDIMIENTO HOY) */}
      {/* ================================================================ */}
      {viewMode === 'watchlist' && (
        <div className="space-y-3">
          {/* Category Filter Chips */}
          {summary.byType.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setTypeFilter('all')}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer ${
                  typeFilter === 'all'
                    ? 'border-white/25 bg-white text-black font-medium'
                    : 'border-[#1E1E26] bg-[#0A0A0D] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Todos ({summary.valuations.length})
              </button>
              {summary.byType.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setTypeFilter(g.id)}
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer ${
                    typeFilter === g.id
                      ? `${g.badgeClass} font-medium`
                      : 'border-[#1E1E26] bg-[#0A0A0D] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${g.dotClass}`} />
                  <span>{g.label}</span>
                  <span className="mono-num opacity-75">({g.items.length})</span>
                </button>
              ))}
            </div>
          )}

          {/* Clean Watchlist Container */}
          {displayedValuations.length === 0 ? (
            <div className="surface-card p-10 text-center space-y-2">
              <p className="text-sm text-zinc-300">
                No hay activos en esta vista todavía.
              </p>
              <p className="text-xs text-zinc-500">
                Tocá <span className="text-zinc-300">Nuevo activo</span> para
                seguir CEDEARs, acciones USA, cripto o liquidez en vivo.
              </p>
            </div>
          ) : (
            <section className="surface-card overflow-hidden">
              {/* Desktop Column Guide (ultra-clean 4 columns) */}
              <div className="hidden md:grid md:grid-cols-12 items-center gap-3 border-b border-[#18181E] bg-[#09090C] px-4 py-2.5 text-[11px] font-medium text-zinc-500">
                <div className="col-span-4">Activo y nominales</div>
                <div className="col-span-3 text-right">Precio / nominal</div>
                <div className="col-span-3 text-right">Rendimiento hoy</div>
                <div className="col-span-2 text-right">Posición y P&amp;L</div>
              </div>

              <div className="divide-y divide-[#15151B]">
                {displayedValuations.map((v) => {
                  const typeMeta =
                    ASSET_TYPES[v.asset.assetType] || ASSET_TYPES.efectivo;
                  const isEditing = editingId === v.asset.id;
                  const dayPos = v.dailyVarPct > 0.005;
                  const dayNeg = v.dailyVarPct < -0.005;
                  const pnlPos = v.pnlNative >= 0;
                  const hasAnalysis = Boolean(
                    v.asset.analysis?.thesis ||
                      v.asset.analysis?.targetPrice ||
                      (v.asset.analysis?.journal?.length || 0) > 0
                  );
                  const tickerDisplay =
                    v.asset.ticker ||
                    v.asset.name.slice(0, 6).toUpperCase();

                  return (
                    <div
                      key={v.asset.id}
                      className="transition-colors hover:bg-[#101015]"
                    >
                      {/* ================= DESKTOP ROW ================= */}
                      <div className="hidden md:grid md:grid-cols-12 items-center gap-3 px-4 py-3.5 group">
                        {/* Col 1-4: Identity */}
                        <div className="col-span-4 min-w-0 flex items-center gap-3">
                          <span
                            className={`h-8 w-1 rounded-full shrink-0 ${typeMeta.barClass} opacity-80`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setAnalysisAssetId(v.asset.id)}
                                className="mono-num text-sm font-semibold text-white hover:text-sky-300 transition-colors cursor-pointer truncate"
                                title="Ver tesis y análisis del activo"
                              >
                                {tickerDisplay}
                              </button>
                              <span
                                className={`rounded-md border px-1.5 py-0.5 text-[10px] leading-none shrink-0 ${typeMeta.badgeClass}`}
                              >
                                {v.liveQuote?.provider === 'cedear_ccl'
                                  ? `CEDEAR ${v.liveQuote.ratio}:1`
                                  : v.asset.assetType === 'fci' ||
                                    v.asset.assetType === 'plazo_fijo'
                                  ? v.asset.tna
                                    ? `${typeMeta.label} ${v.asset.tna}%`
                                    : typeMeta.label
                                  : typeMeta.label}
                              </span>
                              {hasAnalysis && (
                                <span
                                  title="Tiene análisis guardado"
                                  className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0"
                                />
                              )}
                            </div>
                            <p className="text-xs text-zinc-500 truncate mt-0.5">
                              {v.isUnitBased ? (
                                <>
                                  <span className="mono-num text-zinc-300">
                                    {formatQty(v.asset.quantity)}{' '}
                                    {v.asset.assetType === 'fci'
                                      ? 'cp.'
                                      : 'nom.'}
                                  </span>
                                  {Number(v.asset.avgPrice) > 0 && (
                                    <span className="mono-num text-zinc-500">
                                      {' '}
                                      · prom.{' '}
                                      {formatMoney(
                                        v.asset.avgPrice,
                                        v.asset.currency,
                                        true
                                      )}
                                    </span>
                                  )}
                                  {FIXED_INCOME_TYPES.has(v.asset.assetType) &&
                                    (Number(v.asset.couponRate) > 0 ||
                                      v.asset.paymentCurrency) && (
                                      <span className="mono-num text-zinc-500">
                                        {' '}
                                        ·{' '}
                                        {Number(v.asset.couponRate) > 0
                                          ? `${v.asset.couponRate}% `
                                          : ''}
                                        {v.asset.paymentCurrency || ''}
                                      </span>
                                    )}
                                </>
                              ) : (
                                <span>{v.asset.name}</span>
                              )}
                            </p>
                          </div>
                        </div>

                        {/* Col 5-7: Precio por nominal (PROTAGONISTA #1) */}
                        <div className="col-span-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              isEditing ? setEditingId(null) : startEdit(v)
                            }
                            className="inline-flex flex-col items-end cursor-pointer group/price"
                            title={
                              v.liveQuote?.provider === 'cedear_ccl'
                                ? `(${v.liveQuote.symbol} ${formatUSD(
                                    v.liveQuote.usPrice,
                                    { showDecimals: true }
                                  )} × CCL ${formatARS(v.liveQuote.cclRate)}) ÷ ${
                                    v.liveQuote.ratio
                                  } · Tocá para editar`
                                : 'Tocá para editar precio o nominales'
                            }
                          >
                            <span className="mono-num text-[15px] font-semibold text-white group-hover/price:text-sky-300 transition-colors">
                              {v.isUnitBased
                                ? formatMoney(
                                    v.effectiveUnitPrice,
                                    v.asset.currency,
                                    true
                                  )
                                : formatMoney(v.currentNative, v.asset.currency)}
                              {v.quotedPer100 && (
                                <span className="ml-1 text-[10px] font-normal text-zinc-500">
                                  c/100
                                </span>
                              )}
                            </span>
                            <span className="mt-0.5 inline-flex items-center gap-1.5 text-[10px] text-zinc-500">
                              {v.liveQuote ? (
                                <>
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      v.liveQuote.source === 'live'
                                        ? 'bg-emerald-400'
                                        : 'bg-zinc-500'
                                    }`}
                                  />
                                  <span>
                                    {v.liveQuote.provider === 'cedear_ccl'
                                      ? `USA ${formatUSD(v.liveQuote.usPrice, {
                                          showDecimals: true,
                                        })}`
                                      : v.liveQuote.provider === 'data912'
                                      ? v.liveQuote.source === 'live'
                                        ? 'BYMA en vivo'
                                        : 'BYMA cierre'
                                      : v.liveQuote.provider === 'cafci'
                                      ? `CAFCI${
                                          v.liveQuote.quoteDate
                                            ? ` · ${formatDateDMY(
                                                v.liveQuote.quoteDate
                                              ).slice(0, 5)}`
                                            : ''
                                        }`
                                      : v.liveQuote.source === 'live'
                                      ? 'En vivo'
                                      : 'Últ. cierre'}
                                  </span>
                                </>
                              ) : (
                                <span>
                                  {v.isUnitBased ? 'Precio manual' : 'Saldo'}
                                </span>
                              )}
                            </span>
                          </button>
                        </div>

                        {/* Col 8-10: Rendimiento diario (PROTAGONISTA #2) */}
                        <div className="col-span-3 flex flex-col items-end">
                          <span
                            className={`mono-num inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-medium ${
                              dayPos
                                ? 'border-emerald-500/25 bg-emerald-500/12 text-emerald-300'
                                : dayNeg
                                ? 'border-rose-500/25 bg-rose-500/12 text-rose-300'
                                : 'border-[#23232C] bg-[#111116] text-zinc-400'
                            }`}
                          >
                            {dayPos ? (
                              <ArrowUpRight className="h-3 w-3" />
                            ) : dayNeg ? (
                              <ArrowDownRight className="h-3 w-3" />
                            ) : null}
                            {formatSignedPct(v.dailyVarPct)}
                          </span>
                          <span
                            className={`mono-num mt-1 text-[11px] ${
                              dayPos
                                ? 'text-emerald-400/90'
                                : dayNeg
                                ? 'text-rose-400/90'
                                : 'text-zinc-500'
                            }`}
                          >
                            {v.dailyVarAbs !== 0
                              ? `${formatSignedMoney(
                                  v.dailyVarARS,
                                  'ARS'
                                )} hoy`
                              : 'Sin cambio hoy'}
                          </span>
                        </div>

                        {/* Col 11-12: Posición total + P&L + Acciones */}
                        <div className="col-span-2 flex items-center justify-end gap-2">
                          <div className="text-right min-w-0">
                            <p className="mono-num text-xs font-medium text-zinc-100">
                              {formatMoney(v.currentNative, v.asset.currency)}
                            </p>
                            <p
                              className={`mono-num text-[10px] mt-0.5 ${
                                v.pnlNative === 0
                                  ? 'text-zinc-500'
                                  : pnlPos
                                  ? 'text-emerald-400/85'
                                  : 'text-rose-400/85'
                              }`}
                              title={`P&L total: ${formatSignedMoney(
                                v.pnlARS,
                                'ARS'
                              )} / ${formatSignedMoney(v.pnlUSD, 'USD')}`}
                            >
                              {formatSignedPct(v.pnlPct)} ·{' '}
                              {v.asset.currency === 'USD'
                                ? formatCompactARS(v.currentARS)
                                : formatUSD(v.currentUSD, {
                                    showDecimals: false,
                                  })}
                            </p>
                          </div>

                          <div className="flex flex-col gap-0.5 opacity-60 group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() =>
                                isEditing ? setEditingId(null) : startEdit(v)
                              }
                              className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer"
                              title="Editar tenencia"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAsset(v.asset.id)}
                              className="rounded-md p-1 text-zinc-600 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                              title="Eliminar activo"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* ================= MOBILE CARD ROW ================= */}
                      <div className="md:hidden px-4 py-3.5 space-y-2.5">
                        {/* Row 1: Ticker + Nominales | Precio por nominal + % Hoy */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex items-start gap-2.5">
                            <span
                              className={`mt-1 h-7 w-1 rounded-full shrink-0 ${typeMeta.barClass}`}
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setAnalysisAssetId(v.asset.id)}
                                  className="mono-num text-sm font-semibold text-white cursor-pointer"
                                >
                                  {tickerDisplay}
                                </button>
                                <span
                                  className={`rounded-md border px-1.5 py-0.5 text-[10px] leading-none ${typeMeta.badgeClass}`}
                                >
                                  {v.liveQuote?.provider === 'cedear_ccl'
                                    ? `${v.liveQuote.ratio}:1`
                                    : typeMeta.label}
                                </span>
                              </div>
                              <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                                {v.isUnitBased
                                  ? `${formatQty(v.asset.quantity)} nom. · ${
                                      v.asset.name
                                    }`
                                  : v.asset.name}
                              </p>
                            </div>
                          </div>

                          {/* Price per nominal + Daily % pill */}
                          <div className="text-right shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                isEditing ? setEditingId(null) : startEdit(v)
                              }
                              className="mono-num text-base font-semibold text-white cursor-pointer"
                            >
                              {v.isUnitBased
                                ? formatMoney(
                                    v.effectiveUnitPrice,
                                    v.asset.currency,
                                    true
                                  )
                                : formatMoney(v.currentNative, v.asset.currency)}
                              {v.quotedPer100 && (
                                <span className="ml-1 text-[10px] font-normal text-zinc-500">
                                  c/100
                                </span>
                              )}
                            </button>
                            <div className="mt-1 flex items-center justify-end gap-1.5">
                              {v.liveQuote && (
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    v.liveQuote.source === 'live'
                                      ? 'bg-emerald-400'
                                      : 'bg-zinc-500'
                                  }`}
                                />
                              )}
                              <span
                                className={`mono-num inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${
                                  dayPos
                                    ? 'border-emerald-500/25 bg-emerald-500/12 text-emerald-300'
                                    : dayNeg
                                    ? 'border-rose-500/25 bg-rose-500/12 text-rose-300'
                                    : 'border-[#23232C] bg-[#111116] text-zinc-400'
                                }`}
                              >
                                {formatSignedPct(v.dailyVarPct)}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Row 2: Compact Metrics Strip (Hoy $, Posición, P&L total + acciones) */}
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#191920] bg-[#08080B] px-3 py-2 text-[11px]">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                            <div>
                              <span className="text-zinc-500 mr-1">Hoy</span>
                              <span
                                className={`mono-num font-medium ${
                                  dayPos
                                    ? 'text-emerald-400'
                                    : dayNeg
                                    ? 'text-rose-400'
                                    : 'text-zinc-400'
                                }`}
                              >
                                {formatSignedMoney(v.dailyVarARS, 'ARS')}
                              </span>
                            </div>
                            <div>
                              <span className="text-zinc-500 mr-1">Total</span>
                              <span className="mono-num text-zinc-200">
                                {formatMoney(v.currentNative, v.asset.currency)}
                              </span>
                            </div>
                            <div>
                              <span className="text-zinc-500 mr-1">P&amp;L</span>
                              <span
                                className={`mono-num ${
                                  v.pnlNative === 0
                                    ? 'text-zinc-400'
                                    : pnlPos
                                    ? 'text-emerald-400'
                                    : 'text-rose-400'
                                }`}
                              >
                                {formatSignedPct(v.pnlPct)}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setAnalysisAssetId(v.asset.id)}
                              className={`rounded-lg p-1.5 cursor-pointer ${
                                hasAnalysis
                                  ? 'text-emerald-400'
                                  : 'text-zinc-500 hover:text-zinc-200'
                              }`}
                              aria-label="Análisis"
                            >
                              <FileText className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                isEditing ? setEditingId(null) : startEdit(v)
                              }
                              className="rounded-lg p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                              aria-label="Editar"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAsset(v.asset.id)}
                              className="rounded-lg p-1.5 text-zinc-600 hover:text-rose-400 cursor-pointer"
                              aria-label="Eliminar"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* ================= INLINE QUICK EDITOR ================= */}
                      {isEditing && (() => {
                        const draftType =
                          editDraft.assetType || v.asset.assetType;
                        const draftIsFciCuotapartes =
                          draftType === 'fci' &&
                          editDraft.fciMode === 'cuotapartes';
                        const draftIsUnit =
                          UNIT_BASED_TYPES.has(draftType) ||
                          draftIsFciCuotapartes;
                        return (
                          <div className="border-t border-[#22222C] bg-[#07070A] px-4 py-3.5 space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-medium text-sky-300">
                                Editando {tickerDisplay}
                              </span>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                              <div className="col-span-2 sm:col-span-2">
                                <label className="block text-[10px] text-zinc-500 mb-1">
                                  Categoría
                                </label>
                                <select
                                  value={draftType}
                                  onChange={(e) =>
                                    setEditDraft((p) => ({
                                      ...p,
                                      assetType: e.target.value,
                                    }))
                                  }
                                  className="w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2.5 py-2 text-xs text-white outline-none"
                                >
                                  {Object.values(ASSET_TYPES).map((t) => (
                                    <option key={t.id} value={t.id}>
                                      {t.fullLabel}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="block text-[10px] text-zinc-500 mb-1">
                                  Ticker
                                </label>
                                <input
                                  type="text"
                                  value={editDraft.ticker}
                                  onChange={(e) =>
                                    setEditDraft((p) => ({
                                      ...p,
                                      ticker: e.target.value.toUpperCase(),
                                    }))
                                  }
                                  className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2.5 py-2 text-base sm:text-xs text-white outline-none"
                                />
                              </div>

                              <div>
                                <label className="block text-[10px] text-zinc-500 mb-1">
                                  Moneda
                                </label>
                                <select
                                  value={editDraft.currency || v.asset.currency}
                                  onChange={(e) =>
                                    setEditDraft((p) => ({
                                      ...p,
                                      currency: e.target.value,
                                    }))
                                  }
                                  className="w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2.5 py-2 text-xs text-white outline-none"
                                >
                                  <option value="ARS">ARS</option>
                                  <option value="USD">USD</option>
                                </select>
                              </div>

                              {draftIsUnit ? (
                                <>
                                  <div>
                                    <label className="block text-[10px] text-zinc-500 mb-1">
                                      Nominales
                                    </label>
                                    <input
                                      type="number"
                                      step="any"
                                      inputMode="decimal"
                                      value={editDraft.quantity}
                                      onChange={(e) =>
                                        setEditDraft((p) => ({
                                          ...p,
                                          quantity: e.target.value,
                                        }))
                                      }
                                      className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2.5 py-2 text-base sm:text-xs text-white outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] text-zinc-500 mb-1">
                                      Precio compra
                                    </label>
                                    <input
                                      type="number"
                                      step="any"
                                      inputMode="decimal"
                                      value={editDraft.avgPrice}
                                      onChange={(e) =>
                                        setEditDraft((p) => ({
                                          ...p,
                                          avgPrice: e.target.value,
                                        }))
                                      }
                                      className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2.5 py-2 text-base sm:text-xs text-white outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] text-zinc-500 mb-1">
                                      Precio nominal
                                    </label>
                                    <input
                                      type="number"
                                      step="any"
                                      inputMode="decimal"
                                      value={editDraft.currentPrice}
                                      onChange={(e) =>
                                        setEditDraft((p) => ({
                                          ...p,
                                          currentPrice: e.target.value,
                                        }))
                                      }
                                      className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2.5 py-2 text-base sm:text-xs text-white outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] text-zinc-500 mb-1">
                                      Var. hoy %
                                    </label>
                                    <input
                                      type="number"
                                      step="0.01"
                                      inputMode="decimal"
                                      value={editDraft.dailyVariationPct}
                                      onChange={(e) =>
                                        setEditDraft((p) => ({
                                          ...p,
                                          dailyVariationPct: e.target.value,
                                        }))
                                      }
                                      className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2.5 py-2 text-base sm:text-xs text-white outline-none"
                                    />
                                  </div>

                                  {draftType === 'cedear' && (
                                    <>
                                      <div>
                                        <label className="block text-[10px] text-zinc-500 mb-1">
                                          Ticker USA
                                        </label>
                                        <input
                                          type="text"
                                          value={
                                            editDraft.underlyingTicker || ''
                                          }
                                          placeholder="AAPL"
                                          onChange={(e) => {
                                            const nextUs =
                                              e.target.value.toUpperCase();
                                            const suggested =
                                              suggestCedearRatio(nextUs);
                                            setEditDraft((p) => ({
                                              ...p,
                                              underlyingTicker: nextUs,
                                              cedearRatio: suggested
                                                ? String(suggested)
                                                : p.cedearRatio,
                                            }));
                                          }}
                                          className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2.5 py-2 text-base sm:text-xs text-white outline-none"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] text-zinc-500 mb-1">
                                          Ratio (X:1)
                                        </label>
                                        <input
                                          type="number"
                                          step="any"
                                          inputMode="decimal"
                                          value={editDraft.cedearRatio || ''}
                                          placeholder="20"
                                          onChange={(e) =>
                                            setEditDraft((p) => ({
                                              ...p,
                                              cedearRatio: e.target.value,
                                            }))
                                          }
                                          className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2.5 py-2 text-base sm:text-xs text-white outline-none"
                                        />
                                      </div>
                                    </>
                                  )}

                                  {draftIsFciCuotapartes && (
                                    <>
                                      <div>
                                        <label className="block text-[10px] text-zinc-500 mb-1">
                                          Panel CAFCI
                                        </label>
                                        <select
                                          value={
                                            editDraft.fciPanel || 'rentaFija'
                                          }
                                          onChange={(e) =>
                                            setEditDraft((p) => ({
                                              ...p,
                                              fciPanel: e.target.value,
                                            }))
                                          }
                                          className="w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2.5 py-2 text-xs text-white outline-none"
                                        >
                                          {FCI_CAFCI_CATEGORIES.map((c) => (
                                            <option key={c.id} value={c.id}>
                                              {c.label}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                      <div className="col-span-2">
                                        <label className="block text-[10px] text-zinc-500 mb-1">
                                          Nombre oficial CAFCI
                                        </label>
                                        <input
                                          type="text"
                                          value={editDraft.fciFundName || ''}
                                          placeholder="Balanz Capital Ahorro - Clase A"
                                          onChange={(e) =>
                                            setEditDraft((p) => ({
                                              ...p,
                                              fciFundName: e.target.value,
                                            }))
                                          }
                                          className="w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2.5 py-2 text-base sm:text-xs text-white outline-none"
                                        />
                                      </div>
                                    </>
                                  )}

                                  {FIXED_INCOME_TYPES.has(draftType) && (
                                    <>
                                      <div>
                                        <label className="block text-[10px] text-zinc-500 mb-1">
                                          Moneda pago
                                        </label>
                                        <select
                                          value={
                                            editDraft.paymentCurrency || 'USD'
                                          }
                                          onChange={(e) =>
                                            setEditDraft((p) => ({
                                              ...p,
                                              paymentCurrency: e.target.value,
                                            }))
                                          }
                                          className="w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2.5 py-2 text-xs text-white outline-none"
                                        >
                                          <option value="USD">USD</option>
                                          <option value="ARS">ARS</option>
                                        </select>
                                      </div>
                                      <div>
                                        <label className="block text-[10px] text-zinc-500 mb-1">
                                          Cupón / Tasa %
                                        </label>
                                        <input
                                          type="number"
                                          step="0.01"
                                          inputMode="decimal"
                                          placeholder="8,5"
                                          value={editDraft.couponRate ?? ''}
                                          onChange={(e) =>
                                            setEditDraft((p) => ({
                                              ...p,
                                              couponRate: e.target.value,
                                            }))
                                          }
                                          className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2.5 py-2 text-base sm:text-xs text-white outline-none"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] text-zinc-500 mb-1">
                                          Próx. cupón
                                        </label>
                                        <input
                                          type="date"
                                          value={editDraft.nextCouponDate || ''}
                                          onChange={(e) =>
                                            setEditDraft((p) => ({
                                              ...p,
                                              nextCouponDate: e.target.value,
                                            }))
                                          }
                                          className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2.5 py-2 text-xs text-white outline-none"
                                        />
                                      </div>
                                    </>
                                  )}
                                </>
                              ) : (
                                <>
                                  <div>
                                    <label className="block text-[10px] text-zinc-500 mb-1">
                                      Saldo ({editDraft.currency || v.asset.currency})
                                    </label>
                                    <input
                                      type="number"
                                      step="any"
                                      inputMode="decimal"
                                      value={editDraft.amount}
                                      onChange={(e) =>
                                        setEditDraft((p) => ({
                                          ...p,
                                          amount: e.target.value,
                                        }))
                                      }
                                      className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2.5 py-2 text-base sm:text-xs text-white outline-none"
                                    />
                                  </div>
                                  {(draftType === 'fci' ||
                                    draftType === 'plazo_fijo') && (
                                    <div>
                                      <label className="block text-[10px] text-zinc-500 mb-1">
                                        TNA %
                                      </label>
                                      <input
                                        type="number"
                                        step="0.1"
                                        inputMode="decimal"
                                        value={editDraft.tna}
                                        onChange={(e) =>
                                          setEditDraft((p) => ({
                                            ...p,
                                            tna: e.target.value,
                                          }))
                                        }
                                        className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2.5 py-2 text-base sm:text-xs text-white outline-none"
                                      />
                                    </div>
                                  )}
                                </>
                              )}

                              <div>
                                <label className="block text-[10px] text-zinc-500 mb-1">
                                  Fecha compra
                                </label>
                                <input
                                  type="date"
                                  value={editDraft.purchaseDate}
                                  onChange={(e) =>
                                    setEditDraft((p) => ({
                                      ...p,
                                      purchaseDate: e.target.value,
                                    }))
                                  }
                                  className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2.5 py-2 text-xs text-white outline-none"
                                />
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <div className="flex flex-wrap items-center gap-3">
                                {FIXED_INCOME_TYPES.has(draftType) && (
                                  <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer select-none">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(editDraft.quotePer100)}
                                      onChange={(e) =>
                                        setEditDraft((p) => ({
                                          ...p,
                                          quotePer100: e.target.checked,
                                        }))
                                      }
                                      className="h-3.5 w-3.5 rounded accent-teal-400 cursor-pointer"
                                    />
                                    <span>Precio cada 100 VN</span>
                                  </label>
                                )}
                                {draftIsUnit && (
                                  <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400 cursor-pointer select-none">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(
                                        editDraft.manualPriceOverride
                                      )}
                                      onChange={(e) =>
                                        setEditDraft((p) => ({
                                          ...p,
                                          manualPriceOverride: e.target.checked,
                                        }))
                                      }
                                      className="h-3.5 w-3.5 rounded accent-sky-400 cursor-pointer"
                                    />
                                    <span>Fijar precio manual</span>
                                  </label>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="rounded-lg border border-[#24242C] px-3 py-1.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => saveEdit(v)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-white px-3.5 py-1.5 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Guardar</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Bloque compacto de Licitaciones siempre a mano debajo del portfolio */}
          {onChangeTenders && (
            <TendersSection
              tenders={tenders}
              onChangeTenders={onChangeTenders}
            />
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* VISTA B: AGENDA DE LICITACIONES (vista enfocada)                 */}
      {/* ================================================================ */}
      {viewMode === 'tenders' && onChangeTenders && (
        <TendersSection
          tenders={tenders}
          onChangeTenders={onChangeTenders}
        />
      )}

      {/* ================================================================ */}
      {/* VISTA C: GRÁFICOS Y EVOLUCIÓN HISTÓRICA                          */}
      {/* ================================================================ */}
      {viewMode === 'charts' && (
        <div className="space-y-4">
          <PortfolioCharts summary={summary} />

          <section className="surface-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base text-white">Progreso histórico</h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Evolución valuada de tu portfolio en ARS
                </p>
              </div>
              <button
                type="button"
                onClick={handleSnapshotPortfolio}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#24242E] bg-[#141418] px-3 py-1.5 text-xs text-zinc-200 hover:border-zinc-500 hover:text-white cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5 text-sky-400" />
                <span>Guardar foto de hoy</span>
              </button>
            </div>

            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={historyChartData}
                  margin={{ top: 8, right: 8, left: -10, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="portHistFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#38BDF8" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#38BDF8" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{
                      fill: '#71717a',
                      fontSize: 11,
                      fontFamily: 'var(--font-mono)',
                    }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={formatCompactARS}
                    tick={{
                      fill: '#71717a',
                      fontSize: 11,
                      fontFamily: 'var(--font-mono)',
                    }}
                    width={54}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0C0C0E',
                      border: '1px solid #26262C',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                    formatter={(val) => [formatARS(val), 'Portfolio']}
                  />
                  <Area
                    type="monotone"
                    dataKey="totalARS"
                    stroke="#38BDF8"
                    strokeWidth={2}
                    fill="url(#portHistFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL DE TESIS Y ANÁLISIS POR ACTIVO                             */}
      {/* ================================================================ */}
      {analysisValuation && (() => {
        const a = analysisValuation.asset;
        const an = a.analysis || {};
        const curPrice = analysisValuation.isUnitBased
          ? analysisValuation.effectiveUnitPrice
          : analysisValuation.currentNative;
        const target = Number.parseFloat(
          String(an.targetPrice || '').replace(',', '.')
        );
        const stop = Number.parseFloat(
          String(an.stopPrice || '').replace(',', '.')
        );
        const upsidePct =
          Number.isFinite(target) && target > 0 && curPrice > 0
            ? ((target - curPrice) / curPrice) * 100
            : null;
        const downsidePct =
          Number.isFinite(stop) && stop > 0 && curPrice > 0
            ? ((stop - curPrice) / curPrice) * 100
            : null;
        const rrRatio =
          upsidePct !== null && downsidePct !== null && downsidePct < 0
            ? Math.abs(upsidePct / downsidePct)
            : null;

        return (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setAnalysisAssetId(null)}
          >
            <div
              className="w-full sm:max-w-2xl max-h-[90dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-[#24242E] bg-[#0C0C0E] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3 border-b border-[#1A1C22] px-5 py-4 bg-[#101218]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mono-num text-sm font-semibold text-white">
                      {a.ticker || a.name}
                    </span>
                    <span className="text-xs text-zinc-500">·</span>
                    <select
                      aria-label="Categoría de inversión"
                      value={a.assetType}
                      onChange={(e) =>
                        handleChangeAssetCategory(a.id, e.target.value)
                      }
                      className={`rounded-lg border px-2 py-0.5 text-[11px] font-medium outline-none cursor-pointer bg-[#0C0C0E] ${
                        ASSET_TYPES[a.assetType]?.badgeClass ||
                        'border-[#26262E] text-zinc-300'
                      }`}
                    >
                      {Object.values(ASSET_TYPES).map((t) => (
                        <option
                          key={t.id}
                          value={t.id}
                          className="bg-[#0C0C0E] text-zinc-200"
                        >
                          {t.fullLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                  <h3 className="text-xl text-white mt-1">{a.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setAnalysisAssetId(null)}
                  className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-5">
                {/* Telemetry Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 rounded-xl border border-[#1C1E26] bg-[#08090C] p-3">
                  <div>
                    <p className="text-[10px] text-zinc-500">Precio / nom.</p>
                    <p className="mono-num text-xs font-medium text-white mt-0.5">
                      {formatMoney(curPrice, a.currency, true)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-zinc-500">Hoy</p>
                    <p
                      className={`mono-num text-xs font-medium mt-0.5 ${
                        analysisValuation.dailyVarPct > 0
                          ? 'text-emerald-400'
                          : analysisValuation.dailyVarPct < 0
                          ? 'text-rose-400'
                          : 'text-zinc-400'
                      }`}
                    >
                      {formatSignedPct(analysisValuation.dailyVarPct)} (
                      {formatSignedMoney(analysisValuation.dailyVarARS, 'ARS')})
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-zinc-500">Posición</p>
                    <p className="mono-num text-xs text-zinc-100 mt-0.5">
                      {formatMoney(analysisValuation.currentNative, a.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-zinc-500">P&amp;L total</p>
                    <p
                      className={`mono-num text-xs font-medium mt-0.5 ${
                        analysisValuation.pnlNative >= 0
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {formatSignedMoney(analysisValuation.pnlARS, 'ARS')} (
                      {formatSignedPct(analysisValuation.pnlPct)})
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-zinc-500">Upside a Target</p>
                    <p
                      className={`mono-num text-xs font-medium mt-0.5 ${
                        upsidePct === null
                          ? 'text-zinc-500'
                          : upsidePct >= 0
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {upsidePct !== null ? formatSignedPct(upsidePct) : '—'}
                    </p>
                  </div>
                </div>

                {/* Horizon + Conviction + Sector */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      Horizonte
                    </label>
                    <select
                      value={an.horizon || 'Largo plazo'}
                      onChange={(e) =>
                        updateAssetAnalysis(a.id, { horizon: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#22222A] bg-[#060608] px-3 py-2 text-xs text-white outline-none"
                    >
                      <option value="Corto plazo (< 6m)">
                        Corto plazo (&lt; 6m)
                      </option>
                      <option value="Mediano plazo (6m - 2a)">
                        Mediano plazo (6m - 2a)
                      </option>
                      <option value="Largo plazo (+2 años)">
                        Largo plazo (+2 años)
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      Sector / Categoría
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. Big Tech, Semiconductores, Oro"
                      value={an.sector || ''}
                      onChange={(e) =>
                        updateAssetAnalysis(a.id, { sector: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#22222A] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      Convicción ({an.conviction || 3}/5)
                    </label>
                    <div className="flex items-center gap-1 pt-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() =>
                            updateAssetAnalysis(a.id, { conviction: star })
                          }
                          className="p-1 cursor-pointer"
                          aria-label={`Convicción ${star}`}
                        >
                          <Star
                            className={`h-4 w-4 ${
                              star <= (an.conviction || 3)
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-zinc-700'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Price Target + Stop + Valuation */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      Precio Objetivo ({a.currency})
                    </label>
                    <input
                      type="number"
                      step="any"
                      placeholder="Target"
                      value={an.targetPrice ?? ''}
                      onChange={(e) =>
                        updateAssetAnalysis(a.id, { targetPrice: e.target.value })
                      }
                      className="mono-num w-full rounded-xl border border-[#22222A] bg-[#060608] px-3 py-2 text-xs text-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      Stop / Alerta ({a.currency})
                    </label>
                    <input
                      type="number"
                      step="any"
                      placeholder="Stop mental"
                      value={an.stopPrice ?? ''}
                      onChange={(e) =>
                        updateAssetAnalysis(a.id, { stopPrice: e.target.value })
                      }
                      className="mono-num w-full rounded-xl border border-[#22222A] bg-[#060608] px-3 py-2 text-xs text-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      PER / Valuación
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. 28x · Ratio 20:1"
                      value={an.valuationNote || ''}
                      onChange={(e) =>
                        updateAssetAnalysis(a.id, {
                          valuationNote: e.target.value,
                        })
                      }
                      className="mono-num w-full rounded-xl border border-[#22222A] bg-[#060608] px-3 py-2 text-xs text-white placeholder:text-zinc-600 outline-none"
                    />
                  </div>
                  <div className="flex flex-col justify-center rounded-xl border border-[#1C1E26] bg-[#08090C] px-3 py-2">
                    <span className="text-[10px] text-zinc-500">
                      Riesgo / Benef.
                    </span>
                    <span className="mono-num text-xs font-medium text-zinc-200 mt-0.5">
                      {rrRatio !== null ? `1 : ${rrRatio.toFixed(1)}` : '—'}
                    </span>
                  </div>
                </div>

                {/* Thesis, Catalysts, Risks */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-zinc-300 mb-1.5">
                      Tesis de inversión
                    </label>
                    <textarea
                      rows={3}
                      value={an.thesis || ''}
                      onChange={(e) =>
                        updateAssetAnalysis(a.id, { thesis: e.target.value })
                      }
                      placeholder="¿Por qué tenés esta posición? Ventaja competitiva o tesis macro..."
                      className="w-full resize-none rounded-xl border border-[#22222A] bg-[#060608] p-3 text-base sm:text-xs text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-zinc-500 leading-relaxed"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-emerald-300/90 mb-1.5">
                        Catalizadores alcistas
                      </label>
                      <textarea
                        rows={3}
                        value={an.catalysts || ''}
                        onChange={(e) =>
                          updateAssetAnalysis(a.id, {
                            catalysts: e.target.value,
                          })
                        }
                        placeholder="Balances, crecimiento, cobertura CCL..."
                        className="w-full resize-none rounded-xl border border-emerald-500/20 bg-[#060807] p-3 text-base sm:text-xs text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-emerald-500/40 leading-relaxed"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-rose-300/90 mb-1.5">
                        Riesgos y señales de salida
                      </label>
                      <textarea
                        rows={3}
                        value={an.risks || ''}
                        onChange={(e) =>
                          updateAssetAnalysis(a.id, { risks: e.target.value })
                        }
                        placeholder="Qué invalidaría esta inversión..."
                        className="w-full resize-none rounded-xl border border-rose-500/20 bg-[#090607] p-3 text-base sm:text-xs text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-rose-500/40 leading-relaxed"
                      />
                    </div>
                  </div>
                </div>

                {/* Research Journal */}
                <div className="space-y-2.5 pt-2 border-t border-[#1A1C22]">
                  <p className="text-xs font-medium text-zinc-300">
                    Bitácora de seguimiento ({(an.journal || []).length})
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newLogNote}
                      onChange={(e) => setNewLogNote(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddAnalysisNote(a.id);
                        }
                      }}
                      placeholder="Anotar balance, compra parcial, noticia o decisión..."
                      className="flex-1 rounded-xl border border-[#22222A] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddAnalysisNote(a.id)}
                      className="rounded-xl bg-white px-3.5 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
                    >
                      Anotar
                    </button>
                  </div>

                  {(an.journal || []).length > 0 && (
                    <div className="space-y-1.5">
                      {an.journal.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex items-start justify-between gap-2 rounded-xl border border-[#1A1C22] bg-[#08090C] px-3 py-2 text-xs"
                        >
                          <div>
                            <span className="mono-num text-[10px] text-zinc-500 mr-2">
                              {formatDateDMY(entry.date)}
                            </span>
                            <span className="text-zinc-200">{entry.text}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleDeleteAnalysisNote(a.id, entry.id)
                            }
                            className="text-zinc-600 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
