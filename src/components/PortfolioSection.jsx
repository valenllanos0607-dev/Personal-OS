import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Coins,
  Landmark,
  Pencil,
  Percent,
  Plus,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  CRYPTO_SYMBOL_TO_COINGECKO,
  fetchLiveCryptoPrices,
  formatTimeHHMM,
  readCryptoCache,
  resolveCoinGeckoId,
} from '../utils/marketData.js';
import { createId, formatARS, formatUSD } from '../utils/storage.js';

export const ASSET_TYPES = {
  cripto: {
    id: 'cripto',
    label: 'Cripto',
    barClass: 'bg-amber-400',
    dotClass: 'bg-amber-400',
    badgeClass: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
    icon: Coins,
  },
  cedear: {
    id: 'cedear',
    label: 'CEDEARs / Acciones',
    barClass: 'bg-sky-400',
    dotClass: 'bg-sky-400',
    badgeClass: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
    icon: TrendingUp,
  },
  fci: {
    id: 'fci',
    label: 'FCI / MP / NX',
    barClass: 'bg-violet-400',
    dotClass: 'bg-violet-400',
    badgeClass: 'border-violet-500/25 bg-violet-500/10 text-violet-300',
    icon: Percent,
  },
  plazo_fijo: {
    id: 'plazo_fijo',
    label: 'Plazo Fijo',
    barClass: 'bg-cyan-400',
    dotClass: 'bg-cyan-400',
    badgeClass: 'border-cyan-500/25 bg-cyan-500/10 text-cyan-300',
    icon: Landmark,
  },
  efectivo: {
    id: 'efectivo',
    label: 'Efectivo / Liquidez',
    barClass: 'bg-emerald-400',
    dotClass: 'bg-emerald-400',
    badgeClass: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
    icon: Wallet,
  },
};

export function normalizeAsset(asset) {
  if (!asset) return null;
  if (asset.assetType && ASSET_TYPES[asset.assetType]) return asset;
  const t = String(asset.type || asset.name || '').toLowerCase();
  let assetType = 'efectivo';
  if (/(cripto|btc|eth|usdt|sol|crypto)/.test(t)) assetType = 'cripto';
  else if (/(cedear|accion|spy|qqq|inversion)/.test(t)) assetType = 'cedear';
  else if (/(fci|fondo|mercado pago|naranja|remunerada)/.test(t)) assetType = 'fci';
  else if (/(plazo fijo)/.test(t)) assetType = 'plazo_fijo';

  return {
    ...asset,
    assetType,
    amount: Number(asset.amount) || 0,
  };
}

export function computeAssetValuation(rawAsset, usdRate, cryptoPrices = {}) {
  const asset = normalizeAsset(rawAsset);
  const rate = Number(usdRate) || 1;
  const toARS = (val, curr) => (curr === 'USD' ? val * rate : val);

  const isUnitBased =
    (asset.assetType === 'cripto' || asset.assetType === 'cedear') &&
    Number(asset.quantity) > 0;

  let currentNative = 0;
  let costNative = 0;
  let liveUnitPrice = null;
  let change24h = null;
  let effectiveUnitPrice = Number(asset.currentPrice) || Number(asset.avgPrice) || 0;

  if (isUnitBased) {
    const qty = Number(asset.quantity) || 0;
    if (asset.assetType === 'cripto') {
      const cgId = resolveCoinGeckoId(asset.ticker, asset.coinGeckoId);
      if (cgId && cryptoPrices[cgId]?.usd > 0) {
        liveUnitPrice = cryptoPrices[cgId].usd;
        change24h = cryptoPrices[cgId].change24h ?? null;
        effectiveUnitPrice = liveUnitPrice;
      }
    }
    currentNative = qty * effectiveUnitPrice;
    const avg = Number(asset.avgPrice) || effectiveUnitPrice;
    costNative = qty * avg;
  } else {
    currentNative = Number(asset.amount) || 0;
    costNative = currentNative;
  }

  const currentARS = toARS(currentNative, asset.currency);
  const costARS = toARS(costNative, asset.currency);
  const pnlARS = currentARS - costARS;
  const pnlPct = costARS > 0 ? (pnlARS / costARS) * 100 : 0;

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
    change24h,
    currentNative,
    currentARS,
    currentUSD: rate > 0 ? currentARS / rate : 0,
    costARS,
    pnlARS,
    pnlPct,
    monthlyYieldARS,
  };
}

export default function PortfolioSection({
  assets,
  onChangeAssets,
  usdRate,
  cryptoPrices,
  setCryptoPrices,
}) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [loadingCrypto, setLoadingCrypto] = useState(false);
  const [cryptoUpdatedAt, setCryptoUpdatedAt] = useState(
    () => readCryptoCache()?.fetchedAt || null
  );
  const [cryptoError, setCryptoError] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({});

  const [form, setForm] = useState({
    assetType: 'cripto',
    name: '',
    ticker: 'BTC',
    quantity: '',
    avgPrice: '',
    currentPrice: '',
    amount: '',
    tna: '34',
    currency: 'USD',
  });

  const normalizedAssets = useMemo(
    () => (assets || []).map(normalizeAsset).filter(Boolean),
    [assets]
  );

  const cryptoIds = useMemo(() => {
    return normalizedAssets
      .filter((a) => a.assetType === 'cripto')
      .map((a) => resolveCoinGeckoId(a.ticker, a.coinGeckoId))
      .filter(Boolean);
  }, [normalizedAssets]);

  const handleRefreshCrypto = async (force = false) => {
    if (cryptoIds.length === 0) return;
    setLoadingCrypto(true);
    setCryptoError('');
    try {
      const res = await fetchLiveCryptoPrices(cryptoIds, { force });
      setCryptoPrices(res.prices || {});
      setCryptoUpdatedAt(res.fetchedAt);
    } catch {
      setCryptoError('No se pudo actualizar CoinGecko; usando último valor guardado.');
    } finally {
      setLoadingCrypto(false);
    }
  };

  useEffect(() => {
    handleRefreshCrypto(false);
  }, [cryptoIds.join(',')]);

  const summary = useMemo(() => {
    const valuations = normalizedAssets.map((a) =>
      computeAssetValuation(a, usdRate, cryptoPrices)
    );
    const totalARS = valuations.reduce((s, v) => s + v.currentARS, 0);
    const totalCostARS = valuations.reduce((s, v) => s + v.costARS, 0);
    const totalPnlARS = totalARS - totalCostARS;
    const totalPnlPct = totalCostARS > 0 ? (totalPnlARS / totalCostARS) * 100 : 0;
    const totalUSD = usdRate > 0 ? totalARS / usdRate : 0;
    const monthlyYieldARS = valuations.reduce((s, v) => s + v.monthlyYieldARS, 0);

    const byType = Object.values(ASSET_TYPES)
      .map((t) => {
        const valueARS = valuations
          .filter((v) => v.asset.assetType === t.id)
          .reduce((s, v) => s + v.currentARS, 0);
        const pct = totalARS > 0 ? (valueARS / totalARS) * 100 : 0;
        return { ...t, valueARS, pct };
      })
      .filter((t) => t.valueARS > 0);

    return {
      valuations,
      totalARS,
      totalUSD,
      totalPnlARS,
      totalPnlPct,
      monthlyYieldARS,
      byType,
    };
  }, [normalizedAssets, usdRate, cryptoPrices]);

  const handleTypeSelect = (nextType) => {
    setForm((p) => ({
      ...p,
      assetType: nextType,
      currency: nextType === 'cripto' ? 'USD' : nextType === 'efectivo' ? p.currency : 'ARS',
      ticker: nextType === 'cripto' ? 'BTC' : nextType === 'cedear' ? 'SPY' : '',
    }));
  };

  const handleAddAsset = (e) => {
    e.preventDefault();
    const isUnit = form.assetType === 'cripto' || form.assetType === 'cedear';
    const isYield = form.assetType === 'fci' || form.assetType === 'plazo_fijo';

    const name =
      form.name.trim() ||
      (form.ticker ? form.ticker.toUpperCase() : ASSET_TYPES[form.assetType]?.label);
    if (!name) return;

    let newAsset;
    if (isUnit) {
      const qty = Number.parseFloat(String(form.quantity).replace(',', '.'));
      const avg = Number.parseFloat(String(form.avgPrice).replace(',', '.'));
      const cur = Number.parseFloat(String(form.currentPrice).replace(',', '.'));
      if (!Number.isFinite(qty) || qty <= 0) return;

      const ticker = form.ticker.toUpperCase().trim();
      const cgId =
        form.assetType === 'cripto' ? resolveCoinGeckoId(ticker) : undefined;
      const liveFallback = cgId && cryptoPrices[cgId]?.usd ? cryptoPrices[cgId].usd : 0;

      newAsset = {
        id: createId('asset'),
        name,
        assetType: form.assetType,
        ticker,
        coinGeckoId: cgId || undefined,
        quantity: qty,
        avgPrice: Number.isFinite(avg) && avg > 0 ? avg : liveFallback || cur || 0,
        currentPrice:
          Number.isFinite(cur) && cur > 0
            ? cur
            : liveFallback || (Number.isFinite(avg) ? avg : 0),
        currency: form.currency,
      };
    } else {
      const amt = Number.parseFloat(String(form.amount).replace(',', '.'));
      const tna = Number.parseFloat(String(form.tna).replace(',', '.'));
      if (!Number.isFinite(amt) || amt < 0) return;
      newAsset = {
        id: createId('asset'),
        name,
        assetType: form.assetType,
        amount: amt,
        tna: isYield && Number.isFinite(tna) && tna > 0 ? tna : undefined,
        currency: form.currency,
      };
    }

    onChangeAssets((prev) => [...prev, newAsset]);
    setForm({
      assetType: 'cripto',
      name: '',
      ticker: 'BTC',
      quantity: '',
      avgPrice: '',
      currentPrice: '',
      amount: '',
      tna: '34',
      currency: 'USD',
    });
    setShowAddForm(false);
  };

  const startEdit = (v) => {
    setEditingId(v.asset.id);
    setEditDraft({
      quantity: v.asset.quantity ?? '',
      avgPrice: v.asset.avgPrice ?? '',
      currentPrice: v.asset.currentPrice ?? v.effectiveUnitPrice ?? '',
      amount: v.asset.amount ?? '',
      tna: v.asset.tna ?? '',
    });
  };

  const saveEdit = (v) => {
    onChangeAssets((prev) =>
      prev.map((a) => {
        if (a.id !== v.asset.id) return a;
        if (v.isUnitBased) {
          const qty = Number.parseFloat(String(editDraft.quantity).replace(',', '.'));
          const avg = Number.parseFloat(String(editDraft.avgPrice).replace(',', '.'));
          const cur = Number.parseFloat(String(editDraft.currentPrice).replace(',', '.'));
          return {
            ...a,
            quantity: Number.isFinite(qty) && qty >= 0 ? qty : a.quantity,
            avgPrice: Number.isFinite(avg) && avg >= 0 ? avg : a.avgPrice,
            currentPrice: Number.isFinite(cur) && cur >= 0 ? cur : a.currentPrice,
          };
        }
        const amt = Number.parseFloat(String(editDraft.amount).replace(',', '.'));
        const tna = Number.parseFloat(String(editDraft.tna).replace(',', '.'));
        return {
          ...a,
          amount: Number.isFinite(amt) && amt >= 0 ? amt : a.amount,
          tna: Number.isFinite(tna) && tna >= 0 ? tna : a.tna,
        };
      })
    );
    setEditingId(null);
  };

  const handleDeleteAsset = (id) => {
    onChangeAssets((prev) => prev.filter((a) => a.id !== id));
  };

  const pnlPositive = summary.totalPnlARS >= 0;

  return (
    <div className="space-y-4">
      {/* Portfolio Summary Card */}
      <section className="surface-card p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-medium text-zinc-400">
              Valor total del portfolio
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
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs ${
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
                {summary.totalPnlPct.toFixed(1).replace('.', ',')}%)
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
                  title={`${seg.label}: ${seg.pct.toFixed(1)}%`}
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

      {/* Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          {cryptoIds.length > 0 && (
            <button
              type="button"
              onClick={() => handleRefreshCrypto(true)}
              disabled={loadingCrypto}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E1E26] bg-[#0C0C0E] px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-3 w-3 ${loadingCrypto ? 'animate-spin' : ''}`}
              />
              <span>
                Cripto en vivo
                {cryptoUpdatedAt ? ` · ${formatTimeHHMM(cryptoUpdatedAt)}` : ''}
              </span>
            </button>
          )}
          {cryptoError && (
            <span className="text-[11px] text-amber-400">{cryptoError}</span>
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
        <form
          onSubmit={handleAddAsset}
          className="surface-card p-4 space-y-3.5"
        >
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
                {t.label}
              </button>
            ))}
          </div>

          {form.assetType === 'cripto' || form.assetType === 'cedear' ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-6">
              <input
                type="text"
                placeholder={
                  form.assetType === 'cripto' ? 'Ticker (BTC, ETH, USDT)' : 'Ticker (SPY, AAPL)'
                }
                value={form.ticker}
                onChange={(e) =>
                  setForm((p) => ({ ...p, ticker: e.target.value.toUpperCase() }))
                }
                required
                className="mono-num rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
              />
              <input
                type="text"
                placeholder="Nombre (opcional)"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
              />
              <input
                type="number"
                step="any"
                inputMode="decimal"
                placeholder="Cantidad"
                value={form.quantity}
                onChange={(e) => setForm((p) => ({ ...p, quantity: e.target.value }))}
                required
                className="mono-num rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
              />
              <input
                type="number"
                step="any"
                inputMode="decimal"
                placeholder="Precio compra prom."
                value={form.avgPrice}
                onChange={(e) => setForm((p) => ({ ...p, avgPrice: e.target.value }))}
                className="mono-num rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
              />
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  placeholder={
                    form.assetType === 'cripto' &&
                    CRYPTO_SYMBOL_TO_COINGECKO[form.ticker]
                      ? 'Auto (vivo)'
                      : 'Precio actual'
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
                  <option value="USD">USD</option>
                  <option value="ARS">ARS</option>
                </select>
              </div>
              <button
                type="submit"
                className="rounded-xl bg-white px-3 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
              >
                Agregar
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-5">
              <input
                type="text"
                placeholder={
                  form.assetType === 'fci'
                    ? 'Ej. Mercado Pago / Naranja X'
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
                  onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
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
                    onChange={(e) => setForm((p) => ({ ...p, tna: e.target.value }))}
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

      {/* Assets List */}
      <div className="surface-card divide-y divide-[#16161A] overflow-hidden">
        {summary.valuations.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">
            Agregá tus cuentas, criptos, CEDEARs o FCI para seguir tu patrimonio en
            tiempo real.
          </div>
        ) : (
          summary.valuations.map((v) => {
            const typeMeta = ASSET_TYPES[v.asset.assetType] || ASSET_TYPES.efectivo;
            const isEditing = editingId === v.asset.id;
            const isGain = v.pnlARS >= 0;

            return (
              <div key={v.asset.id} className="px-4 py-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-zinc-100 truncate">
                        {v.asset.name}
                      </span>
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] ${typeMeta.badgeClass}`}
                      >
                        {typeMeta.label}
                      </span>
                      {v.liveUnitPrice !== null && (
                        <span className="mono-num rounded-md border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-300">
                          Vivo
                          {v.change24h !== null
                            ? ` ${v.change24h >= 0 ? '+' : ''}${v.change24h.toFixed(1)}%`
                            : ''}
                        </span>
                      )}
                    </div>

                    <p className="mono-num text-xs text-zinc-500">
                      {v.isUnitBased ? (
                        <>
                          {v.asset.quantity} {v.asset.ticker || ''} ×{' '}
                          {v.asset.currency === 'USD'
                            ? formatUSD(v.effectiveUnitPrice)
                            : formatARS(v.effectiveUnitPrice)}
                          {v.asset.avgPrice ? (
                            <span className="text-zinc-600">
                              {' '}
                              · Prom:{' '}
                              {v.asset.currency === 'USD'
                                ? formatUSD(v.asset.avgPrice)
                                : formatARS(v.asset.avgPrice)}
                            </span>
                          ) : null}
                        </>
                      ) : v.asset.tna ? (
                        <>
                          TNA {v.asset.tna}% · Est. +
                          {formatARS(v.monthlyYieldARS)}/mes
                        </>
                      ) : (
                        <span>Liquidez ({v.asset.currency})</span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <p className="mono-num text-sm font-medium text-white">
                        {v.asset.currency === 'USD'
                          ? formatUSD(v.currentNative)
                          : formatARS(v.currentNative)}
                      </p>
                      <div className="flex items-center justify-end gap-2 mt-0.5">
                        {v.asset.currency === 'USD' && (
                          <span className="mono-num text-[11px] text-zinc-500">
                            {formatARS(v.currentARS)}
                          </span>
                        )}
                        {v.isUnitBased && Math.abs(v.pnlPct) >= 0.05 && (
                          <span
                            className={`mono-num text-[11px] ${
                              isGain ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {isGain ? '+' : ''}
                            {v.pnlPct.toFixed(1).replace('.', ',')}%
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingId(null) : startEdit(v))}
                      className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
                      aria-label="Editar activo"
                    >
                      {isEditing ? (
                        <X className="h-3.5 w-3.5" />
                      ) : (
                        <Pencil className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAsset(v.asset.id)}
                      className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                      aria-label="Eliminar activo"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Inline quick editor */}
                {isEditing && (
                  <div className="flex flex-wrap items-end gap-2 rounded-xl border border-[#24242C] bg-[#070709] p-3">
                    {v.isUnitBased ? (
                      <>
                        <div className="w-24">
                          <label className="block text-[10px] text-zinc-500 mb-1">
                            Cantidad
                          </label>
                          <input
                            type="number"
                            step="any"
                            value={editDraft.quantity}
                            onChange={(e) =>
                              setEditDraft((p) => ({
                                ...p,
                                quantity: e.target.value,
                              }))
                            }
                            className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-white outline-none"
                          />
                        </div>
                        <div className="w-28">
                          <label className="block text-[10px] text-zinc-500 mb-1">
                            Compra prom.
                          </label>
                          <input
                            type="number"
                            step="any"
                            value={editDraft.avgPrice}
                            onChange={(e) =>
                              setEditDraft((p) => ({
                                ...p,
                                avgPrice: e.target.value,
                              }))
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
                      </>
                    ) : (
                      <>
                        <div className="w-32">
                          <label className="block text-[10px] text-zinc-500 mb-1">
                            Saldo ({v.asset.currency})
                          </label>
                          <input
                            type="number"
                            step="any"
                            value={editDraft.amount}
                            onChange={(e) =>
                              setEditDraft((p) => ({
                                ...p,
                                amount: e.target.value,
                              }))
                            }
                            className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-white outline-none"
                          />
                        </div>
                        {(v.asset.assetType === 'fci' ||
                          v.asset.assetType === 'plazo_fijo') && (
                          <div className="w-24">
                            <label className="block text-[10px] text-zinc-500 mb-1">
                              TNA %
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              value={editDraft.tna}
                              onChange={(e) =>
                                setEditDraft((p) => ({
                                  ...p,
                                  tna: e.target.value,
                                }))
                              }
                              className="mono-num w-full rounded-lg border border-[#22222A] bg-[#0E0E12] px-2 py-1.5 text-xs text-white outline-none"
                            />
                          </div>
                        )}
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => saveEdit(v)}
                      className="flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Guardar</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
