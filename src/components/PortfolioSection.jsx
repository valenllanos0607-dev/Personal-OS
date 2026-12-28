import { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  FileText,
  Globe,
  KeyRound,
  Landmark,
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
  getArgentinaMarketStatus,
  normalizeUsTicker,
  resolveAssetLiveQuote,
  suggestCedearRatio,
} from '../utils/marketEngine.js';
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

export const ASSET_TYPES = {
  cedear: {
    id: 'cedear',
    label: 'Cedears',
    fullLabel: 'CEDEARs',
    barClass: 'bg-lime-400',
    accentBorderLeft: 'border-l-lime-400',
    dotClass: 'bg-lime-400',
    badgeClass: 'border-lime-500/25 bg-lime-500/10 text-lime-300',
    icon: TrendingUp,
  },
  accion_usa: {
    id: 'accion_usa',
    label: 'Acciones USA / ETFs',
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
  bonos: {
    id: 'bonos',
    label: 'Bonos',
    fullLabel: 'Bonos',
    barClass: 'bg-teal-400',
    accentBorderLeft: 'border-l-teal-400',
    dotClass: 'bg-teal-400',
    badgeClass: 'border-teal-500/25 bg-teal-500/10 text-teal-300',
    icon: Landmark,
  },
  corporativos: {
    id: 'corporativos',
    label: 'Corporativos',
    fullLabel: 'Corporativos (ONs)',
    barClass: 'bg-indigo-400',
    accentBorderLeft: 'border-l-indigo-400',
    dotClass: 'bg-indigo-400',
    badgeClass: 'border-indigo-500/25 bg-indigo-500/10 text-indigo-300',
    icon: Landmark,
  },
  letras: {
    id: 'letras',
    label: 'Letras',
    fullLabel: 'Letras (LECAPs)',
    barClass: 'bg-orange-400',
    accentBorderLeft: 'border-l-orange-400',
    dotClass: 'bg-orange-400',
    badgeClass: 'border-orange-500/25 bg-orange-500/10 text-orange-300',
    icon: Percent,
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
  fci: {
    id: 'fci',
    label: 'FCI / Remuneradas',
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
    label: 'Efectivo / Liquidez',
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

function formatBalanzDate(iso) {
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
  const diff = Math.max(
    1,
    Math.round((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
  );
  return diff;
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
    UNIT_BASED_TYPES.has(asset.assetType) && Number(asset.quantity) > 0;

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

    currentNative = qty * effectiveUnitPrice;
    const avg = Number(asset.avgPrice) || effectiveUnitPrice;
    costNative =
      Number(asset.initialValue) > 0 ? Number(asset.initialValue) : qty * avg;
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

  const dailyVarPct =
    change24h !== null ? change24h : Number(asset.dailyVariationPct) || 0;
  const dailyVarAbs = (currentNative * dailyVarPct) / 100;

  const monthlyYieldARS =
    (asset.assetType === 'fci' || asset.assetType === 'plazo_fijo') &&
    Number(asset.tna) > 0
      ? (currentARS * (Number(asset.tna) / 100)) / 12
      : 0;

  return {
    asset,
    isUnitBased,
    effectiveUnitPrice,
    liveUnitPrice,
    liveQuote,
    change24h,
    dailyVarPct,
    dailyVarAbs,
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

export default function PortfolioSection({
  assets,
  onChangeAssets,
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
  const [showAddForm, setShowAddForm] = useState(false);

  // Collapsed state per Balanz accordion group + Progreso histórico
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [showHistoryAccordion, setShowHistoryAccordion] = useState(false);

  // Quick inline edit modal/row
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({});

  // Detailed Analysis Drawer / Modal (Balanz research per ticker)
  const [analysisAssetId, setAnalysisAssetId] = useState(null);
  const [newLogNote, setNewLogNote] = useState('');

  const [form, setForm] = useState({
    assetType: 'cedear',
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
  });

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
    const monthlyYieldARS = valuations.reduce((s, v) => s + v.monthlyYieldARS, 0);

    const byType = Object.values(ASSET_TYPES)
      .map((t) => {
        const items = valuations.filter((v) => v.asset.assetType === t.id);
        const valueARS = items.reduce((s, v) => s + v.currentARS, 0);
        const pct = totalARS > 0 ? (valueARS / totalARS) * 100 : 0;

        // Sub-group by currency (Pesos / Dólares) just like Balanz
        const pesos = items.filter((v) => v.asset.currency !== 'USD');
        const dolares = items.filter((v) => v.asset.currency === 'USD');

        return { ...t, items, pesos, dolares, valueARS, pct };
      })
      .filter((t) => t.items.length > 0);

    return {
      valuations,
      totalARS,
      totalUSD,
      totalPnlARS,
      totalPnlUSD,
      totalPnlPct,
      monthlyYieldARS,
      byType,
    };
  }, [normalizedAssets, usdRate, cryptoPrices, marketQuotes, cclRate, marketStatus]);

  const analysisValuation = useMemo(
    () =>
      summary.valuations.find((v) => v.asset.id === analysisAssetId) || null,
    [summary.valuations, analysisAssetId]
  );

  const handleTypeSelect = (nextType) => {
    setForm((p) => ({
      ...p,
      assetType: nextType,
      currency:
        nextType === 'cripto' ||
        nextType === 'accion_usa' ||
        nextType === 'corporativos'
          ? 'USD'
          : 'ARS',
      ticker: nextType === 'cripto' ? 'BTC' : '',
      underlyingTicker: '',
      cedearRatio: '',
    }));
  };

  const handleFormTickerChange = (rawVal) => {
    const upper = rawVal.toUpperCase();
    setForm((p) => {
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

  const handleAddAsset = (e) => {
    e.preventDefault();
    const isUnit = UNIT_BASED_TYPES.has(form.assetType);
    const isYield = form.assetType === 'fci' || form.assetType === 'plazo_fijo';

    const ticker = form.ticker.toUpperCase().trim();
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

      newAsset = {
        id: createId('asset'),
        name,
        assetType: form.assetType,
        ticker: ticker || name.slice(0, 5).toUpperCase(),
        underlyingTicker: cleanUnderlying || undefined,
        cedearRatio: finalRatio,
        coinGeckoId: cgId || undefined,
        quantity: qty,
        avgPrice:
          Number.isFinite(avg) && avg > 0 ? avg : liveFallback || cur || 0,
        currentPrice:
          Number.isFinite(cur) && cur > 0
            ? cur
            : liveFallback || (Number.isFinite(avg) ? avg : 0),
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
    setForm({
      assetType: 'cedear',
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
    setEditDraft({
      assetType: v.asset.assetType,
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
    const nextIsUnit = UNIT_BASED_TYPES.has(nextType);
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
    setShowHistoryAccordion(true);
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

  const pnlPositive = summary.totalPnlARS >= 0;

  const renderCurrencySubtable = (currencyLabel, rows, currencyCode) => {
    if (!rows || rows.length === 0) return null;
    const sumActual = rows.reduce((s, v) => s + v.currentNative, 0);
    const sumInitial = rows.reduce((s, v) => s + v.costNative, 0);
    const sumPnl = sumActual - sumInitial;

    return (
      <div key={currencyLabel}>
        {/* Currency Sub-header (Pesos / Dólares — exact Balanz layout) */}
        <div className="bg-[#121318] border-y border-[#1E2028] px-4 py-2 text-xs font-medium text-zinc-300">
          {currencyLabel}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#1A1C22] bg-[#0B0C0F] text-[11px] font-medium text-zinc-400">
                <th className="py-2.5 pl-4 pr-3">Ticker</th>
                <th className="py-2.5 px-3">Descripción</th>
                <th className="py-2.5 px-3 text-right">Nominales</th>
                <th className="py-2.5 px-3 text-right">Precio</th>
                <th className="py-2.5 px-3 text-center">Fecha</th>
                <th className="py-2.5 px-3 text-right bg-[#111218]">V. Actual</th>
                <th className="py-2.5 px-3 text-right bg-[#111218]">V. Inicial</th>
                <th className="py-2.5 px-3 text-right bg-[#111218]">Rendimiento</th>
                <th className="py-2.5 px-3 text-right">Variación (%)</th>
                <th className="py-2.5 px-3 text-right">% de R.</th>
                <th className="py-2.5 px-3 text-right">DPT</th>
                <th className="py-2.5 px-3 text-right">TNA</th>
                <th className="py-2.5 pl-2 pr-3 text-right">Análisis</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#16171D] text-xs">
              {rows.map((v) => {
                const isGain = v.pnlNative >= 0;
                const hasAnalysis = Boolean(
                  v.asset.analysis?.thesis ||
                    v.asset.analysis?.targetPrice ||
                    (v.asset.analysis?.journal?.length || 0) > 0
                );
                const isEditing = editingId === v.asset.id;

                return (
                  <tr
                    key={v.asset.id}
                    className="group transition-colors hover:bg-[#101116]"
                  >
                    <td className="py-3 pl-4 pr-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setAnalysisAssetId(v.asset.id)}
                        className="mono-num inline-flex items-center gap-1.5 font-medium text-sky-400 hover:text-sky-300 hover:underline cursor-pointer"
                        title="Abrir análisis detallado del activo"
                      >
                        <span>
                          {v.asset.ticker ||
                            v.asset.name.slice(0, 5).toUpperCase()}
                        </span>
                        {hasAnalysis && (
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        )}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-zinc-200 max-w-[210px] truncate">
                      {v.asset.name}
                    </td>
                    <td className="mono-num py-3 px-3 text-right text-zinc-200">
                      {v.isUnitBased ? v.asset.quantity : '—'}
                    </td>
                    <td className="mono-num py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          isEditing ? setEditingId(null) : startEdit(v)
                        }
                        className="inline-flex flex-col items-end text-sky-400/90 hover:text-sky-300 hover:underline cursor-pointer"
                        title={
                          v.liveQuote?.provider === 'cedear_ccl'
                            ? `Estimado en vivo: (${v.liveQuote.symbol} ${formatUSD(
                                v.liveQuote.usPrice,
                                { showDecimals: true }
                              )} × CCL ${formatARS(v.liveQuote.cclRate)}) ÷ ${
                                v.liveQuote.ratio
                              } · Tocá para editar`
                            : v.liveQuote
                            ? `Cotización ${
                                v.liveQuote.source === 'live'
                                  ? 'en vivo'
                                  : 'último cierre'
                              } (${v.liveQuote.provider}) · Tocá para editar`
                            : 'Tocá para actualizar precio o nominales'
                        }
                      >
                        <span>
                          {v.isUnitBased
                            ? formatMoney(
                                v.effectiveUnitPrice,
                                v.asset.currency,
                                true
                              )
                            : formatMoney(v.currentNative, v.asset.currency)}
                        </span>
                        {v.liveQuote && (
                          <span className="mt-0.5 inline-flex items-center gap-1 text-[9px] font-sans text-zinc-500 no-underline">
                            <span
                              className={`h-1 w-1 rounded-full ${
                                v.liveQuote.source === 'live'
                                  ? 'bg-emerald-400/90'
                                  : 'bg-zinc-500'
                              }`}
                            />
                            <span>
                              {v.liveQuote.provider === 'cedear_ccl'
                                ? `${v.liveQuote.symbol} ${v.liveQuote.ratio}:1`
                                : v.liveQuote.source === 'live'
                                ? 'En vivo'
                                : 'Cierre'}
                            </span>
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="mono-num py-3 px-3 text-center text-zinc-400">
                      {formatBalanzDate(v.asset.purchaseDate || getTodayISO())}
                    </td>
                    <td className="mono-num py-3 px-3 text-right font-medium text-zinc-100 bg-[#101117]">
                      <div>{formatMoney(v.currentNative, v.asset.currency)}</div>
                      <div className="text-[10px] font-normal text-zinc-500">
                        {v.asset.currency === 'USD'
                          ? formatARS(v.currentARS)
                          : formatUSD(v.currentUSD, { showDecimals: false })}
                      </div>
                    </td>
                    <td className="mono-num py-3 px-3 text-right text-zinc-400 bg-[#101117]">
                      {formatMoney(v.costNative, v.asset.currency)}
                    </td>
                    <td
                      className={`mono-num py-3 px-3 text-right font-medium bg-[#101117] ${
                        v.pnlNative === 0
                          ? 'text-zinc-400'
                          : isGain
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }`}
                    >
                      <div>
                        {v.pnlNative > 0 ? '+' : ''}
                        {formatMoney(v.pnlNative, v.asset.currency)}
                      </div>
                      <div className="text-[10px] font-normal opacity-75">
                        {v.asset.currency === 'USD'
                          ? `${v.pnlARS > 0 ? '+' : ''}${formatARS(v.pnlARS)}`
                          : `${v.pnlUSD > 0 ? '+' : ''}${formatUSD(v.pnlUSD, {
                              showDecimals: Math.abs(v.pnlUSD) < 100,
                            })}`}
                      </div>
                    </td>
                    <td
                      className={`mono-num py-3 px-3 text-right ${
                        v.dailyVarPct > 0
                          ? 'text-emerald-400/90'
                          : v.dailyVarPct < 0
                          ? 'text-rose-400/90'
                          : 'text-zinc-500'
                      }`}
                    >
                      <div>
                        {v.dailyVarPct > 0 ? '+' : ''}
                        {v.dailyVarPct.toFixed(2).replace('.', ',')}%
                      </div>
                      {v.dailyVarPct !== 0 && (
                        <div className="text-[10px] opacity-70">
                          {v.dailyVarAbs > 0 ? '+' : ''}
                          {formatMoney(v.dailyVarAbs, v.asset.currency)}
                        </div>
                      )}
                    </td>
                    <td
                      className={`mono-num py-3 px-3 text-right ${
                        v.pnlPct === 0
                          ? 'text-zinc-400'
                          : isGain
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {v.pnlPct.toFixed(2).replace('.', ',')}%
                    </td>
                    <td className="mono-num py-3 px-3 text-right text-zinc-300">
                      {v.dpt}
                    </td>
                    <td
                      className={`mono-num py-3 px-3 text-right ${
                        v.tna > 0
                          ? 'text-zinc-200'
                          : v.tna < 0
                          ? 'text-rose-400'
                          : 'text-zinc-400'
                      }`}
                    >
                      {v.tna.toFixed(2).replace('.', ',')}%
                    </td>
                    <td className="py-3 pl-2 pr-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setAnalysisAssetId(v.asset.id)}
                          className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                            hasAnalysis
                              ? 'text-emerald-400 hover:bg-emerald-500/15'
                              : 'text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200'
                          }`}
                          title="Análisis detallado"
                        >
                          <FileText className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            isEditing ? setEditingId(null) : startEdit(v)
                          }
                          className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
                          title="Editar tenencia"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAsset(v.asset.id)}
                          className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                          title="Eliminar activo"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {/* Totales Row (exact Balanz layout) */}
              <tr className="bg-[#0B0C10] border-t border-[#22242D] text-xs font-medium">
                <td colSpan={5} className="py-3 pr-4 text-right text-zinc-400">
                  Totales
                </td>
                <td className="mono-num py-3 px-3 text-right text-sky-300 bg-[#12141B]">
                  {formatMoney(sumActual, currencyCode)}
                </td>
                <td className="mono-num py-3 px-3 text-right text-sky-300/80 bg-[#12141B]">
                  {formatMoney(sumInitial, currencyCode)}
                </td>
                <td
                  className={`mono-num py-3 px-3 text-right bg-[#12141B] ${
                    sumPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatMoney(sumPnl, currencyCode)}
                </td>
                <td colSpan={5} />
              </tr>
            </tbody>
          </table>
        </div>

        {/* Inline Edit Drawer if one of the rows in this table is being edited */}
        {rows.map((v) => {
          if (editingId !== v.asset.id) return null;
          const draftType = editDraft.assetType || v.asset.assetType;
          const draftIsUnit = UNIT_BASED_TYPES.has(draftType);
          return (
            <div
              key={`edit_${v.asset.id}`}
              className="border-t border-[#24242E] bg-[#08080C] px-4 py-3 flex flex-wrap items-end gap-2.5"
            >
              <span className="text-xs font-medium text-sky-300 mr-1 self-center">
                Editando {v.asset.ticker || v.asset.name}:
              </span>

              <div className="w-40">
                <label className="block text-[10px] text-zinc-500 mb-1">
                  Categoría
                </label>
                <select
                  value={draftType}
                  onChange={(e) =>
                    setEditDraft((p) => ({ ...p, assetType: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-white outline-none focus:border-zinc-500"
                >
                  {Object.values(ASSET_TYPES).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="w-20">
                <label className="block text-[10px] text-zinc-500 mb-1">
                  Moneda
                </label>
                <select
                  value={editDraft.currency || v.asset.currency}
                  onChange={(e) =>
                    setEditDraft((p) => ({ ...p, currency: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-white outline-none focus:border-zinc-500"
                >
                  <option value="ARS">ARS</option>
                  <option value="USD">USD</option>
                </select>
              </div>

              {draftIsUnit ? (
                <>
                  {draftType === 'cedear' && (
                    <>
                      <div className="w-24">
                        <label className="block text-[10px] text-zinc-500 mb-1">
                          Ticker USA
                        </label>
                        <input
                          type="text"
                          value={editDraft.underlyingTicker || ''}
                          placeholder="AAPL"
                          onChange={(e) => {
                            const nextUs = e.target.value.toUpperCase();
                            const suggested = suggestCedearRatio(nextUs);
                            setEditDraft((p) => ({
                              ...p,
                              underlyingTicker: nextUs,
                              cedearRatio: suggested
                                ? String(suggested)
                                : p.cedearRatio,
                            }));
                          }}
                          className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-white outline-none"
                        />
                      </div>
                      <div className="w-24">
                        <label className="block text-[10px] text-zinc-500 mb-1">
                          Ratio (X:1)
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={editDraft.cedearRatio || ''}
                          placeholder="20"
                          onChange={(e) =>
                            setEditDraft((p) => ({
                              ...p,
                              cedearRatio: e.target.value,
                            }))
                          }
                          className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-white outline-none"
                        />
                      </div>
                    </>
                  )}
                  <div className="w-24">
                    <label className="block text-[10px] text-zinc-500 mb-1">
                      Nominales
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={editDraft.quantity}
                      onChange={(e) =>
                        setEditDraft((p) => ({ ...p, quantity: e.target.value }))
                      }
                      className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-white outline-none"
                    />
                  </div>
                  <div className="w-28">
                    <label className="block text-[10px] text-zinc-500 mb-1">
                      Precio compra
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={editDraft.avgPrice}
                      onChange={(e) =>
                        setEditDraft((p) => ({ ...p, avgPrice: e.target.value }))
                      }
                      className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-white outline-none"
                    />
                  </div>
                  <div className="w-28">
                    <label className="block text-[10px] text-zinc-500 mb-1">
                      Precio actual
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={editDraft.currentPrice}
                      onChange={(e) =>
                        setEditDraft((p) => ({
                          ...p,
                          currentPrice: e.target.value,
                        }))
                      }
                      className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-white outline-none"
                    />
                  </div>
                  <div className="w-20">
                    <label className="block text-[10px] text-zinc-500 mb-1">
                      DPT (días)
                    </label>
                    <input
                      type="number"
                      value={editDraft.dpt}
                      placeholder="Auto"
                      onChange={(e) =>
                        setEditDraft((p) => ({ ...p, dpt: e.target.value }))
                      }
                      className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-white outline-none"
                    />
                  </div>
                  <div className="w-24">
                    <label className="block text-[10px] text-zinc-500 mb-1">
                      Var. día %
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={editDraft.dailyVariationPct}
                      onChange={(e) =>
                        setEditDraft((p) => ({
                          ...p,
                          dailyVariationPct: e.target.value,
                        }))
                      }
                      className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-white outline-none"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="w-32">
                    <label className="block text-[10px] text-zinc-500 mb-1">
                      Saldo ({editDraft.currency || v.asset.currency})
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={editDraft.amount}
                      onChange={(e) =>
                        setEditDraft((p) => ({ ...p, amount: e.target.value }))
                      }
                      className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-white outline-none"
                    />
                  </div>
                  {(draftType === 'fci' || draftType === 'plazo_fijo') && (
                    <div className="w-24">
                      <label className="block text-[10px] text-zinc-500 mb-1">
                        TNA %
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={editDraft.tna}
                        onChange={(e) =>
                          setEditDraft((p) => ({ ...p, tna: e.target.value }))
                        }
                        className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-white outline-none"
                      />
                    </div>
                  )}
                </>
              )}

              <div className="w-32">
                <label className="block text-[10px] text-zinc-500 mb-1">
                  Fecha
                </label>
                <input
                  type="date"
                  value={editDraft.purchaseDate}
                  onChange={(e) =>
                    setEditDraft((p) => ({ ...p, purchaseDate: e.target.value }))
                  }
                  className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-white outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => saveEdit(v)}
                  className="flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Guardar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="rounded-lg border border-[#24242C] px-2.5 py-1.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Portfolio Summary Card */}
      <section className="surface-card p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-medium text-zinc-400">
              Valor total del portfolio (Balanz + cuentas)
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="mono-num text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                {formatARS(summary.totalARS)}
              </p>
              <span className="mono-num text-sm text-zinc-400">
                {formatUSD(summary.totalUSD, { showDecimals: false })}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`inline-flex flex-wrap items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs ${
                pnlPositive
                  ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/25 bg-rose-500/10 text-rose-300'
              }`}
            >
              {pnlPositive ? (
                <TrendingUp className="h-3.5 w-3.5" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5" />
              )}
              <span className="mono-num font-medium">
                {pnlPositive ? '+' : ''}
                {formatARS(summary.totalPnlARS)}
              </span>
              <span className="mono-num opacity-80">
                ({pnlPositive ? '+' : ''}
                {formatUSD(summary.totalPnlUSD, { showDecimals: false })} ·{' '}
                {pnlPositive ? '+' : ''}
                {summary.totalPnlPct.toFixed(2).replace('.', ',')}%)
              </span>
            </div>

            {summary.monthlyYieldARS > 0 && (
              <span className="mono-num rounded-xl border border-violet-500/25 bg-violet-500/10 px-2.5 py-1.5 text-[11px] text-violet-300">
                +{formatARS(summary.monthlyYieldARS)}/mes est.
              </span>
            )}
          </div>
        </div>

        {/* Distribution Bar */}
        {summary.byType.length > 0 && (
          <div className="space-y-2.5 pt-1">
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#18181E] gap-[2px]">
              {summary.byType.map((seg) => (
                <div
                  key={seg.id}
                  style={{ width: `${Math.max(2, seg.pct)}%` }}
                  className={`${seg.barClass} transition-all duration-300`}
                  title={`${seg.fullLabel}: ${seg.pct.toFixed(1)}%`}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              {summary.byType.map((seg) => (
                <span
                  key={seg.id}
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-400"
                >
                  <span className={`h-2 w-2 rounded-full ${seg.dotClass}`} />
                  <span>{seg.label}</span>
                  <span className="mono-num text-zinc-200">
                    {Math.round(seg.pct)}%
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Action Bar: Smart Market Status + Manual Refresh + Add Asset */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
          {/* Market Open / Closed Indicator */}
          <span
            title={marketStatus.detail}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] ${
              marketStatus.isOpen
                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                : 'border-[#22222A] bg-[#0C0C0E] text-zinc-400'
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
            {!marketStatus.isOpen && (
              <span className="text-[10px] text-zinc-500 hidden sm:inline">
                · Cripto 24/7
              </span>
            )}
          </span>

          {hasCedears && Number(cclRate) > 0 && (
            <span
              title="Dólar Contado con Liquidación usado para estimar CEDEARs en ARS"
              className="mono-num rounded-xl border border-[#1E1E26] bg-[#0C0C0E] px-2.5 py-1.5 text-[11px] text-zinc-400"
            >
              CCL {formatARS(cclRate)}
            </span>
          )}

          {onRefreshQuotes && (
            <button
              type="button"
              onClick={() => onRefreshQuotes(true)}
              disabled={refreshingQuotes}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E1E26] bg-[#0C0C0E] px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-3 w-3 ${refreshingQuotes ? 'animate-spin' : ''}`}
              />
              <span>
                Actualizar ahora
                {marketQuotes?.updatedAt
                  ? ` · ${formatTimeHHMM(marketQuotes.updatedAt)}`
                  : ''}
              </span>
            </button>
          )}

          {missingFinnhubKey && (
            <button
              type="button"
              onClick={() => onOpenFinanceSettings?.()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-300 hover:bg-amber-500/15 cursor-pointer"
              title="Cargá tu API Key gratuita de Finnhub en Ajustes → Finanzas para precios en vivo de USA y CEDEARs"
            >
              <KeyRound className="h-3 w-3" />
              <span>Configurar Finnhub API Key</span>
            </button>
          )}

          {quoteError && (
            <span className="text-[11px] text-amber-400">{quoteError}</span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Nuevo activo</span>
        </button>
      </div>

      {/* Add Asset Form */}
      {showAddForm && (
        <form onSubmit={handleAddAsset} className="surface-card p-4 space-y-3.5">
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

          {UNIT_BASED_TYPES.has(form.assetType) ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-6">
                <input
                  type="text"
                  placeholder={
                    form.assetType === 'cripto'
                      ? 'Ticker (BTC, ETH, USDT)'
                      : form.assetType === 'accion_usa'
                      ? 'Ticker USA (AAPL, NVDA, SPY)'
                      : form.assetType === 'accion_ar'
                      ? 'Ticker BYMA (GGAL, YPFD, PAMP)'
                      : form.assetType === 'bonos'
                      ? 'Ticker (AL30, GD30, AE38)'
                      : form.assetType === 'corporativos'
                      ? 'Ticker (YMCQO, MRCAO)'
                      : form.assetType === 'letras'
                      ? 'Ticker (S31E6, S28F6)'
                      : 'Ticker CEDEAR (AAPL, AMZN, SPY)'
                  }
                  value={form.ticker}
                  onChange={(e) => handleFormTickerChange(e.target.value)}
                  required
                  className="mono-num rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
                />
                <input
                  type="text"
                  placeholder={
                    form.assetType === 'accion_usa'
                      ? 'Descripción (ej. Apple Inc. / S&P 500 ETF)'
                      : form.assetType === 'accion_ar'
                      ? 'Descripción (ej. Grupo Financiero Galicia)'
                      : form.assetType === 'bonos'
                      ? 'Descripción (ej. BONO REP. ARG. 2030)'
                      : form.assetType === 'corporativos'
                      ? 'Descripción (ej. ON YPF CLASE XVI)'
                      : form.assetType === 'letras'
                      ? 'Descripción (ej. LECAP VTO ENE 2026)'
                      : 'Descripción (ej. CEDEAR AMAZON)'
                  }
                  value={form.name}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, name: e.target.value }))
                  }
                  className="sm:col-span-2 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
                />
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  placeholder="Nominales"
                  value={form.quantity}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, quantity: e.target.value }))
                  }
                  required
                  className="mono-num rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
                />
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  placeholder="Precio compra"
                  value={form.avgPrice}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, avgPrice: e.target.value }))
                  }
                  className="mono-num rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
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
                      form.assetType === 'cedear'
                        ? 'Auto en vivo'
                        : 'Precio hoy'
                    }
                    value={form.currentPrice}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, currentPrice: e.target.value }))
                    }
                    className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] px-2.5 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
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
                  <p className="sm:col-span-3 text-[11px] text-zinc-400 leading-snug">
                    Valuación automática:{' '}
                    <span className="mono-num text-zinc-200">
                      (Precio USA × CCL) ÷ Ratio
                    </span>
                    {Number(cclRate) > 0 && (
                      <span className="mono-num text-zinc-500">
                        {' '}
                        · CCL {formatARS(cclRate)}
                      </span>
                    )}
                  </p>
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
                  placeholder="DPT días (opcional, si no se calcula)"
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
                  Agregar tenencia
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-5">
              <input
                type="text"
                placeholder={
                  form.assetType === 'fci'
                    ? 'Ej. Balanz Ahorro / Mercado Pago'
                    : form.assetType === 'plazo_fijo'
                    ? 'Ej. Plazo Fijo Galicia'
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

      {/* 2 Balanz-style Portfolio Charts (Patrimonio Pie + Proportional DPT Tenure) */}
      <PortfolioCharts summary={summary} />

      {/* Balanz-style Collapsible Holding Tables */}
      <div className="space-y-3.5">
        {summary.byType.length === 0 ? (
          <div className="surface-card p-8 text-center text-sm text-zinc-500">
            Agregá tus CEDEARs de Balanz, criptos, FCI o cuentas para ver la
            tabla detallada.
          </div>
        ) : (
          summary.byType.map((group) => {
            const isCollapsed = Boolean(collapsedGroups[group.id]);
            return (
              <section
                key={group.id}
                className="surface-card overflow-hidden"
              >
                {/* Balanz Accordion Header with vertical accent bar */}
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedGroups((p) => ({
                      ...p,
                      [group.id]: !p[group.id],
                    }))
                  }
                  className={`w-full flex items-center justify-between px-4 py-3.5 bg-[#101218] border-l-[3px] ${group.accentBorderLeft} hover:bg-[#14161E] transition-colors cursor-pointer`}
                >
                  <div className="flex items-center gap-2.5">
                    {isCollapsed ? (
                      <ChevronDown className="h-4 w-4 text-zinc-400" />
                    ) : (
                      <ChevronUp className="h-4 w-4 text-zinc-400" />
                    )}
                    <h3 className="text-base text-white leading-none">
                      {group.label}{' '}
                      <span className="mono-num text-xs text-zinc-400 not-italic font-sans">
                        ({group.items.length})
                      </span>
                    </h3>
                  </div>

                  <span className="mono-num text-xs text-zinc-300">
                    {formatARS(group.valueARS)}
                  </span>
                </button>

                {!isCollapsed && (
                  <div>
                    {renderCurrencySubtable('Pesos', group.pesos, 'ARS')}
                    {renderCurrencySubtable('Dólares', group.dolares, 'USD')}
                  </div>
                )}
              </section>
            );
          })
        )}
      </div>

      {/* Collapsible "Progreso histórico" (just like Balanz bottom accordion) */}
      <section className="surface-card overflow-hidden">
        <button
          type="button"
          onClick={() => setShowHistoryAccordion((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-3.5 bg-[#101218] hover:bg-[#14161E] transition-colors cursor-pointer"
        >
          <h3 className="text-base text-zinc-200 leading-none">
            Progreso histórico
          </h3>
          {showHistoryAccordion ? (
            <ChevronUp className="h-4 w-4 text-zinc-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-zinc-400" />
          )}
        </button>

        {showHistoryAccordion && (
          <div className="p-5 space-y-4 border-t border-[#1A1C22]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-zinc-500">
                Evolución valuada de tu portfolio en ARS
              </p>
              <button
                type="button"
                onClick={handleSnapshotPortfolio}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#24242E] bg-[#141418] px-3 py-1.5 text-xs text-zinc-200 hover:border-zinc-500 hover:text-white cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5 text-sky-400" />
                <span>Guardar foto de hoy</span>
              </button>
            </div>

            <div className="h-[190px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={historyChartData}
                  margin={{ top: 8, right: 8, left: -10, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="portHistFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#38BDF8" stopOpacity={0.2} />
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
          </div>
        )}
      </section>

      {/* Detailed Investment Analysis Modal (per Ticker) */}
      {analysisValuation && (() => {
        const a = analysisValuation.asset;
        const an = a.analysis || {};
        const curPrice = analysisValuation.isUnitBased
          ? analysisValuation.effectiveUnitPrice
          : analysisValuation.currentNative;
        const target = Number.parseFloat(String(an.targetPrice || '').replace(',', '.'));
        const stop = Number.parseFloat(String(an.stopPrice || '').replace(',', '.'));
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
                    <span className="mono-num text-sm font-semibold text-sky-400">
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
                {/* Balanz Quick Telemetry Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 rounded-xl border border-[#1C1E26] bg-[#08090C] p-3">
                  <div>
                    <p className="text-[10px] text-zinc-500">V. Actual</p>
                    <p className="mono-num text-xs font-medium text-white mt-0.5">
                      {formatMoney(analysisValuation.currentNative, a.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-zinc-500">Rendimiento</p>
                    <p
                      className={`mono-num text-xs font-medium mt-0.5 ${
                        analysisValuation.pnlNative >= 0
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {formatMoney(analysisValuation.pnlNative, a.currency)} (
                      {analysisValuation.pnlPct.toFixed(1)}%)
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-zinc-500">DPT</p>
                    <p className="mono-num text-xs text-zinc-200 mt-0.5">
                      {analysisValuation.dpt} días
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-zinc-500">TNA</p>
                    <p className="mono-num text-xs text-zinc-200 mt-0.5">
                      {analysisValuation.tna.toFixed(1).replace('.', ',')}%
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
                      {upsidePct !== null
                        ? `${upsidePct >= 0 ? '+' : ''}${upsidePct.toFixed(1)}%`
                        : '—'}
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
                      <option value="Corto plazo (< 6m)">Corto plazo (&lt; 6m)</option>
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

                {/* Price Target + Stop + Key Fundamentals */}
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
                      placeholder="Ej. 28x · Ratio 144:1"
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
                      Ratio Riesgo/Benef.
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
                      placeholder="¿Por qué compraste esta posición? Ventaja competitiva, ventaja estructural o tesis macro..."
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
                        placeholder="Balances, crecimiento de márgenes, expansión de múltiplos, cobertura CCL..."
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
                        placeholder="Qué evento o caída fundamental invalidaría esta inversión..."
                        className="w-full resize-none rounded-xl border border-rose-500/20 bg-[#090607] p-3 text-base sm:text-xs text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-rose-500/40 leading-relaxed"
                      />
                    </div>
                  </div>
                </div>

                {/* Research Journal / Bitácora */}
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
                              {formatBalanzDate(entry.date)}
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
