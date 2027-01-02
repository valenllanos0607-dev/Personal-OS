import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CreditCard,
  DollarSign,
  Download,
  Pencil,
  PiggyBank,
  Plus,
  RefreshCw,
  Repeat,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  Area,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FINANCE_CATEGORIES } from '../data/initialData.js';
import { FINANCE_ICONS_MAP } from './SettingsModule.jsx';
import PortfolioSection, { computeAssetValuation } from './PortfolioSection.jsx';
import PaymentMethodsEditor from './PaymentMethodsEditor.jsx';

const WalletImportModal = lazy(() => import('./WalletImportModal.jsx'));
import {
  DOLAR_REFERENCE_OPTIONS,
  fetchLiveDolarRates,
  fetchWalletDollarRates,
  formatTimeHHMM,
  readCryptoCache,
  readDolarCache,
  readWalletDolarCache,
} from '../utils/marketData.js';
import {
  SMART_POLL_INTERVAL_MS,
  getArgentinaMarketStatus,
  readMarketQuotesCache,
  refreshPortfolioQuotes,
} from '../utils/marketEngine.js';
import {
  WALLET_OPTIONS,
  formatAssignedCardLabel,
  getWalletMeta,
} from '../utils/paymentMethods.js';
import {
  capitalizeFirst,
  createId,
  formatARS,
  formatCompactARS,
  formatDateHeading,
  formatUSD,
  getTodayISO,
} from '../utils/storage.js';

function CategoryIcon({ categoryId, categories, className = 'h-4 w-4' }) {
  const cat =
    categories[categoryId] ||
    categories.otros ||
    Object.values(categories)[0] ||
    FINANCE_CATEGORIES.otros;
  const Icon = FINANCE_ICONS_MAP[cat.icon] || Tag;
  return (
    <div
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${cat.accentBg} ${cat.accentText}`}
    >
      <Icon className={className} strokeWidth={1.8} />
    </div>
  );
}

function PaceTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const diff =
    row.actual !== null && row.actual !== undefined
      ? row.actual - row.target
      : null;

  return (
    <div className="rounded-xl border border-[#26262C] bg-[#0C0C0E]/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-md">
      <p className="text-xs text-zinc-400 mb-1.5">Día {row.day}</p>
      <div className="space-y-1">
        {row.actual !== null && row.actual !== undefined && (
          <div className="flex items-center justify-between gap-4 text-xs">
            <span className="text-zinc-300">Acumulado</span>
            <span className="mono-num font-medium text-white">
              {formatARS(row.actual)}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between gap-4 text-xs">
          <span className="text-zinc-500">Ritmo objetivo</span>
          <span className="mono-num text-zinc-400">
            {formatARS(row.target)}
          </span>
        </div>
        {diff !== null && (
          <div className="pt-1 mt-1 border-t border-[#1C1C20] flex items-center justify-between gap-4 text-[11px]">
            <span className="text-zinc-500">Diferencia</span>
            <span
              className={`mono-num font-medium ${
                diff <= 0 ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {diff <= 0 ? '' : '+'}
              {formatARS(diff)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

const SUB_TABS = [
  { id: 'movimientos', label: 'Movimientos' },
  { id: 'cuotas', label: 'Tarjetas y cuotas' },
  { id: 'suscripciones', label: 'Suscripciones' },
  { id: 'ahorros', label: 'Ahorros e inversiones' },
];

export default function FinanceModule({
  finance,
  setFinance,
  categories = FINANCE_CATEGORIES,
  paymentMethods = WALLET_OPTIONS,
  setPaymentMethods,
  marketQuotes: marketQuotesProp = null,
  setMarketQuotes: setMarketQuotesProp = null,
  onOpenFinanceSettings,
  incomingSharedText = '',
  onConsumeSharedText,
  incomingSharedImage = null,
  onConsumeSharedImage,
}) {
  const [subTab, setSubTab] = useState('movimientos');
  const activePaymentMethods =
    Array.isArray(paymentMethods) && paymentMethods.length > 0
      ? paymentMethods
      : WALLET_OPTIONS;
  const defaultWalletId = activePaymentMethods[0]?.id || 'mp';

  // Live 24/7 DolarAPI + Virtual Wallets (ComparaDólar) state
  const [dolarCache, setDolarCache] = useState(() => readDolarCache());
  const [walletDolarCache, setWalletDolarCache] = useState(() =>
    readWalletDolarCache()
  );
  const [loadingDolar, setLoadingDolar] = useState(false);
  const [dolarError, setDolarError] = useState('');
  const [walletDolarError, setWalletDolarError] = useState('');
  const [showDolarPanel, setShowDolarPanel] = useState(false);
  const [showAllWalletDollars, setShowAllWalletDollars] = useState(false);
  const [walletDollarSearch, setWalletDollarSearch] = useState('');
  const [editingRate, setEditingRate] = useState(false);
  const [rateDraft, setRateDraft] = useState(String(finance.usdRate));

  // Shared live crypto & market quotes cache so Bento Net Worth matches Portfolio Tracker 100%
  const [cryptoPrices, setCryptoPrices] = useState(
    () => readCryptoCache()?.prices || {}
  );
  const [localMarketQuotes, setLocalMarketQuotes] = useState(() =>
    readMarketQuotesCache()
  );
  const marketQuotes = marketQuotesProp || localMarketQuotes;
  const setMarketQuotes = setMarketQuotesProp || setLocalMarketQuotes;

  const [marketStatus, setMarketStatus] = useState(() =>
    getArgentinaMarketStatus()
  );
  const [refreshingQuotes, setRefreshingQuotes] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [missingFinnhubKey, setMissingFinnhubKey] = useState(false);
  const quotesRef = useRef(marketQuotes);
  quotesRef.current = marketQuotes;
  const assetsRef = useRef(finance.assets);
  assetsRef.current = finance.assets;

  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(finance.monthlyBudget));

  // Modals & filters
  const [showTxModal, setShowTxModal] = useState(false);
  const [editingTxId, setEditingTxId] = useState(null);
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [showPaymentMethodsModal, setShowPaymentMethodsModal] = useState(false);
  const [txForm, setTxForm] = useState({
    type: 'expense',
    description: '',
    amount: '',
    currency: 'ARS',
    category: 'super',
    wallet: defaultWalletId,
    card: '',
    date: getTodayISO(),
  });

  const [showInstallmentForm, setShowInstallmentForm] = useState(false);
  const [instForm, setInstForm] = useState({
    name: '',
    card: 'Visa',
    monthlyAmount: '',
    paidInstallments: '1',
    totalInstallments: '6',
    currency: 'ARS',
  });

  const [showSubForm, setShowSubForm] = useState(false);
  const [subForm, setSubForm] = useState({
    name: '',
    amount: '',
    currency: 'ARS',
    billingDay: '10',
    paymentMethodId: defaultWalletId,
    account: '',
    card: '',
  });
  const [editingSubId, setEditingSubId] = useState(null);
  const [editingSubDraft, setEditingSubDraft] = useState(null);

  const [categoryFilter, setCategoryFilter] = useState('all');
  const [walletFilter, setWalletFilter] = useState('all');
  const [flowFilter, setFlowFilter] = useState('all'); // 'all' | 'expense' | 'income'
  const [subWalletFilter, setSubWalletFilter] = useState('all');

  // Unified payment methods list combining configured methods + any wallet used in Movimientos
  const unifiedPaymentMethods = useMemo(() => {
    const base = [...activePaymentMethods];
    const seen = new Set(base.map((m) => m.id));
    for (const tx of finance.transactions || []) {
      const wid = tx?.wallet;
      if (wid && !seen.has(wid)) {
        seen.add(wid);
        base.push(getWalletMeta(wid, activePaymentMethods));
      }
    }
    return base;
  }, [activePaymentMethods, finance.transactions]);

  const usdReference = finance.usdReference || 'mep';

  // Ensure default reference is always Dólar MEP unless explicitly changed
  useEffect(() => {
    if (!finance.usdReference) {
      setFinance((prev) => ({ ...prev, usdReference: 'mep' }));
    }
  }, [finance.usdReference, setFinance]);

  // Auto-open WalletImportModal when shared receipt text or image arrives from Android
  useEffect(() => {
    if (incomingSharedText || incomingSharedImage) {
      setShowWalletModal(true);
    }
  }, [incomingSharedText, incomingSharedImage]);

  // Fetch live DolarAPI + Virtual Wallets rates on mount & on manual refresh
  const handleRefreshDolar = async (force = false) => {
    setLoadingDolar(true);
    setDolarError('');
    setWalletDolarError('');
    try {
      const [dolarRes, walletRes] = await Promise.allSettled([
        fetchLiveDolarRates(),
        fetchWalletDollarRates({ force }),
      ]);

      if (dolarRes.status === 'fulfilled' && dolarRes.value) {
        const payload = dolarRes.value;
        setDolarCache(payload);
        if (
          usdReference !== 'manual' &&
          !usdReference.startsWith('wallet:') &&
          payload.rates?.[usdReference]?.venta
        ) {
          const nextVenta = Math.round(payload.rates[usdReference].venta);
          setFinance((prev) => ({ ...prev, usdRate: nextVenta }));
        }
      } else {
        setDolarError(
          'Sin conexión a DolarAPI · usando última cotización guardada'
        );
      }

      if (walletRes.status === 'fulfilled' && walletRes.value) {
        const wPayload = walletRes.value;
        setWalletDolarCache(wPayload);
        if (usdReference.startsWith('wallet:')) {
          const slug = usdReference.slice('wallet:'.length);
          const match = (wPayload.items || []).find((i) => i.slug === slug);
          if (match?.venta) {
            setFinance((prev) => ({
              ...prev,
              usdRate: Math.round(match.venta),
            }));
          }
        }
      } else {
        setWalletDolarError(
          'Sin conexión a cotizaciones de billeteras · usando último caché'
        );
      }
    } finally {
      setLoadingDolar(false);
    }
  };

  useEffect(() => {
    handleRefreshDolar(false);
  }, []);

  const handleSelectUsdReference = (refId) => {
    if (refId === 'manual') {
      setFinance((prev) => ({ ...prev, usdReference: 'manual' }));
      setRateDraft(String(finance.usdRate));
      setEditingRate(true);
      return;
    }
    if (refId.startsWith('wallet:')) {
      const slug = refId.slice('wallet:'.length);
      const match = (walletDolarCache?.items || []).find(
        (i) => i.slug === slug
      );
      setFinance((prev) => ({
        ...prev,
        usdReference: refId,
        usdRate: match?.venta ? Math.round(match.venta) : prev.usdRate,
      }));
      return;
    }
    const liveVenta = dolarCache?.rates?.[refId]?.venta;
    setFinance((prev) => ({
      ...prev,
      usdReference: refId,
      usdRate: liveVenta ? Math.round(liveVenta) : prev.usdRate,
    }));
  };

  const effectiveUsdRate = useMemo(() => {
    if (usdReference.startsWith('wallet:')) {
      const slug = usdReference.slice('wallet:'.length);
      const match = (walletDolarCache?.items || []).find(
        (i) => i.slug === slug
      );
      if (match?.venta) return Number(match.venta);
    }
    if (usdReference !== 'manual' && dolarCache?.rates?.[usdReference]?.venta) {
      return Number(dolarCache.rates[usdReference].venta);
    }
    return Number(finance.usdRate) || 1;
  }, [usdReference, dolarCache, walletDolarCache, finance.usdRate]);

  const effectiveCclRate = useMemo(() => {
    if (dolarCache?.rates?.ccl?.venta) {
      return Number(dolarCache.rates.ccl.venta);
    }
    if (dolarCache?.rates?.mep?.venta) {
      return Number(dolarCache.rates.mep.venta);
    }
    return effectiveUsdRate;
  }, [dolarCache, effectiveUsdRate]);

  // Smart Quotes Engine refresh (CoinGecko 24/7 + Finnhub US/CEDEARs + 90s TTL)
  const runSmartQuotesRefresh = useCallback(
    async ({ force = false, includeDolar = false } = {}) => {
      const currentStatus = getArgentinaMarketStatus();
      setMarketStatus(currentStatus);

      if (includeDolar) {
        handleRefreshDolar();
      }

      setRefreshingQuotes(true);
      setQuoteError('');
      try {
        const res = await refreshPortfolioQuotes({
          assets: assetsRef.current || [],
          currentCache: quotesRef.current,
          force,
        });
        setMarketStatus(res.marketStatus);
        setMissingFinnhubKey(Boolean(res.missingFinnhubKey));
        if (res.cryptoPricesMap) {
          setCryptoPrices((prev) => ({ ...prev, ...res.cryptoPricesMap }));
        }
        if (res.fetchedCount > 0 || !quotesRef.current?.updatedAt) {
          setMarketQuotes(res.cache);
        }
        if (res.errors?.length > 0) {
          setQuoteError(res.errors[0]);
        }
      } catch {
        setQuoteError('Error al consultar cotizaciones · usando último caché.');
      } finally {
        setRefreshingQuotes(false);
      }
    },
    [setMarketQuotes]
  );

  // Key fingerprint of unit-based tickers/ratios/FCI funds to trigger smart refresh when assets change
  const assetQuoteSignature = useMemo(() => {
    return (finance.assets || [])
      .map(
        (a) =>
          `${a.assetType || ''}:${a.ticker || ''}:${a.underlyingTicker || ''}:${
            a.cedearRatio || ''
          }:${a.fciPanel || ''}:${a.fciFundName || ''}`
      )
      .sort()
      .join('|');
  }, [finance.assets]);

  // Initial fetch on mount / asset list change (respects 90s TTL & market-closed cache)
  useEffect(() => {
    runSmartQuotesRefresh({ force: false, includeDolar: false });
  }, [assetQuoteSignature, runSmartQuotesRefresh]);

  // Smart Polling: every 2 minutes while user is in Finance
  // (refreshes US/CEDEARs + CCL when AR market is open; keeps Crypto updating 24/7)
  useEffect(() => {
    const id = window.setInterval(() => {
      const status = getArgentinaMarketStatus();
      setMarketStatus(status);
      runSmartQuotesRefresh({
        force: false,
        includeDolar: status.isOpen || status.bymaOpen,
      });
    }, SMART_POLL_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [runSmartQuotesRefresh]);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const currentDay = now.getDate();
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const monthLabel = capitalizeFirst(
    new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(now)
  );

  const toARS = (amount, currency) => {
    const num = Number(amount) || 0;
    return currency === 'USD' ? num * effectiveUsdRate : num;
  };

  // Calculations for Bento & Chart
  const {
    spentThisMonthARS,
    incomeThisMonthARS,
    dailyPaceARS,
    budgetPercent,
    netWorthARS,
    netWorthUSD,
    upcomingPaymentsARS,
    activeInstallmentsCount,
    activeSubsCount,
    paceSeries,
    groupedTransactions,
  } = useMemo(() => {
    const monthPrefix = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
    const monthTxs = finance.transactions.filter((tx) =>
      tx.date?.startsWith(monthPrefix)
    );
    const monthExpenses = monthTxs.filter((tx) => tx.type !== 'income');
    const monthIncomes = monthTxs.filter((tx) => tx.type === 'income');

    const spent = monthExpenses.reduce(
      (sum, tx) => sum + toARS(tx.amount, tx.currency),
      0
    );
    const income = monthIncomes.reduce(
      (sum, tx) => sum + toARS(tx.amount, tx.currency),
      0
    );
    const dailyPace = currentDay > 0 ? spent / currentDay : 0;
    const budgetPct =
      finance.monthlyBudget > 0 ? (spent / finance.monthlyBudget) * 100 : 0;

    // Net worth using real-time Portfolio valuations + live selected USD rate & market quotes
    const nwARS = (finance.assets || []).reduce(
      (sum, a) =>
        sum +
        computeAssetValuation(
          a,
          effectiveUsdRate,
          cryptoPrices,
          marketQuotes,
          effectiveCclRate,
          marketStatus
        ).currentARS,
      0
    );
    const nwUSD = effectiveUsdRate > 0 ? nwARS / effectiveUsdRate : 0;

    // Upcoming monthly payments
    const activeInst = finance.installments.filter(
      (i) => i.paidInstallments < i.totalInstallments
    );
    const activeSubs = finance.subscriptions.filter((s) => s.active !== false);

    const instMonthly = activeInst.reduce(
      (sum, i) => sum + toARS(i.monthlyAmount, i.currency),
      0
    );
    const subsMonthly = activeSubs.reduce(
      (sum, s) => sum + toARS(s.amount, s.currency),
      0
    );

    // Daily spending map for current month (expenses only)
    const byDay = {};
    for (const tx of monthExpenses) {
      const dayNum = Number(tx.date.slice(8, 10));
      if (dayNum >= 1 && dayNum <= daysInMonth) {
        byDay[dayNum] = (byDay[dayNum] || 0) + toARS(tx.amount, tx.currency);
      }
    }

    let running = 0;
    const series = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const target = Math.round((finance.monthlyBudget / daysInMonth) * d);
      if (d <= currentDay) {
        running += byDay[d] || 0;
      }
      series.push({
        day: d,
        actual: d <= currentDay ? Math.round(running) : null,
        target,
      });
    }

    const filtered = finance.transactions.filter((t) => {
      const txType = t.type === 'income' ? 'income' : 'expense';
      if (flowFilter !== 'all' && txType !== flowFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (walletFilter !== 'all' && (t.wallet || 'otro') !== walletFilter)
        return false;
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return b.id.localeCompare(a.id);
    });

    const groupsMap = new Map();
    for (const tx of sorted) {
      if (!groupsMap.has(tx.date)) {
        groupsMap.set(tx.date, []);
      }
      groupsMap.get(tx.date).push(tx);
    }

    const groups = Array.from(groupsMap.entries()).map(([date, items]) => {
      const expenseARS = items
        .filter((t) => t.type !== 'income')
        .reduce((s, t) => s + toARS(t.amount, t.currency), 0);
      const incomeARS = items
        .filter((t) => t.type === 'income')
        .reduce((s, t) => s + toARS(t.amount, t.currency), 0);
      return {
        date,
        label: formatDateHeading(date),
        expenseARS,
        incomeARS,
        items,
      };
    });

    return {
      spentThisMonthARS: spent,
      incomeThisMonthARS: income,
      dailyPaceARS: dailyPace,
      budgetPercent: budgetPct,
      netWorthARS: nwARS,
      netWorthUSD: nwUSD,
      upcomingPaymentsARS: instMonthly + subsMonthly,
      activeInstallmentsCount: activeInst.length,
      activeSubsCount: activeSubs.length,
      paceSeries: series,
      groupedTransactions: groups,
    };
  }, [
    finance,
    effectiveUsdRate,
    effectiveCclRate,
    cryptoPrices,
    marketQuotes,
    marketStatus,
    flowFilter,
    categoryFilter,
    walletFilter,
    currentYear,
    currentMonth,
    currentDay,
    daysInMonth,
  ]);

  const expectedPaceToday = (finance.monthlyBudget / daysInMonth) * currentDay;
  const isOverPace = spentThisMonthARS > expectedPaceToday * 1.05;

  const saveRate = () => {
    const parsed = Number.parseFloat(rateDraft.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed > 0) {
      setFinance((prev) => ({
        ...prev,
        usdReference: 'manual',
        usdRate: Math.round(parsed),
      }));
    } else {
      setRateDraft(String(effectiveUsdRate));
    }
    setEditingRate(false);
  };

  const saveBudget = () => {
    const parsed = Number.parseFloat(budgetDraft.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed > 0) {
      setFinance((prev) => ({ ...prev, monthlyBudget: Math.round(parsed) }));
    } else {
      setBudgetDraft(String(finance.monthlyBudget));
    }
    setEditingBudget(false);
  };

  const openNewTxModal = () => {
    setEditingTxId(null);
    setTxForm({
      type: 'expense',
      description: '',
      amount: '',
      currency: 'ARS',
      category: 'super',
      wallet: defaultWalletId,
      card: '',
      date: getTodayISO(),
    });
    setShowTxModal(true);
  };

  const openEditTxModal = (tx) => {
    setEditingTxId(tx.id);
    setTxForm({
      type: tx.type === 'income' ? 'income' : 'expense',
      description: tx.description || '',
      amount: String(tx.amount ?? ''),
      currency: tx.currency === 'USD' ? 'USD' : 'ARS',
      category: tx.category || 'otros',
      wallet: tx.wallet || defaultWalletId,
      card: tx.card || '',
      date: tx.date || getTodayISO(),
    });
    setShowTxModal(true);
  };

  const handleSaveTx = (e) => {
    e.preventDefault();
    const amount = Number.parseFloat(String(txForm.amount).replace(',', '.'));
    if (!txForm.description.trim() || !Number.isFinite(amount) || amount <= 0)
      return;

    const cleanTx = {
      type: txForm.type === 'income' ? 'income' : 'expense',
      description: txForm.description.trim(),
      amount,
      currency: txForm.currency === 'USD' ? 'USD' : 'ARS',
      category: txForm.category,
      wallet: txForm.wallet || defaultWalletId,
      card: (txForm.card || '').trim() || undefined,
      date: txForm.date || getTodayISO(),
    };

    if (editingTxId) {
      setFinance((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) =>
          t.id === editingTxId ? { ...t, ...cleanTx } : t
        ),
      }));
    } else {
      setFinance((prev) => ({
        ...prev,
        transactions: [{ id: createId('tx'), ...cleanTx }, ...prev.transactions],
      }));
    }

    setEditingTxId(null);
    setTxForm({
      type: 'expense',
      description: '',
      amount: '',
      currency: 'ARS',
      category: 'super',
      wallet: defaultWalletId,
      card: '',
      date: getTodayISO(),
    });
    setShowTxModal(false);
  };

  const handleConfirmWalletImports = (importedItems) => {
    setFinance((prev) => ({
      ...prev,
      transactions: [...importedItems, ...prev.transactions],
    }));
  };

  const handleDeleteTx = (id) => {
    setFinance((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
  };

  const handleIncrementInstallment = (id, delta = 1) => {
    setFinance((prev) => ({
      ...prev,
      installments: prev.installments.map((inst) => {
        if (inst.id !== id) return inst;
        const nextPaid = Math.max(
          0,
          Math.min(inst.totalInstallments, inst.paidInstallments + delta)
        );
        return { ...inst, paidInstallments: nextPaid };
      }),
    }));
  };

  const handleAddInstallment = (e) => {
    e.preventDefault();
    const monthly = Number.parseFloat(instForm.monthlyAmount.replace(',', '.'));
    const paid = Number.parseInt(instForm.paidInstallments, 10) || 0;
    const total = Number.parseInt(instForm.totalInstallments, 10) || 1;
    if (!instForm.name.trim() || !Number.isFinite(monthly) || monthly <= 0)
      return;

    setFinance((prev) => ({
      ...prev,
      installments: [
        {
          id: createId('inst'),
          name: instForm.name.trim(),
          card: instForm.card.trim() || 'Tarjeta',
          monthlyAmount: monthly,
          paidInstallments: Math.min(paid, total),
          totalInstallments: Math.max(1, total),
          currency: instForm.currency,
        },
        ...prev.installments,
      ],
    }));
    setInstForm({
      name: '',
      card: 'Visa',
      monthlyAmount: '',
      paidInstallments: '1',
      totalInstallments: '6',
      currency: 'ARS',
    });
    setShowInstallmentForm(false);
  };

  const handleDeleteInstallment = (id) => {
    setFinance((prev) => ({
      ...prev,
      installments: prev.installments.filter((i) => i.id !== id),
    }));
  };

  const handleAddSub = (e) => {
    e.preventDefault();
    const amount = Number.parseFloat(subForm.amount.replace(',', '.'));
    if (!subForm.name.trim() || !Number.isFinite(amount) || amount <= 0) return;

    setFinance((prev) => ({
      ...prev,
      subscriptions: [
        ...prev.subscriptions,
        {
          id: createId('sub'),
          name: subForm.name.trim(),
          amount,
          currency: subForm.currency,
          billingDay: Math.max(
            1,
            Math.min(31, Number.parseInt(subForm.billingDay, 10) || 1)
          ),
          paymentMethodId: subForm.paymentMethodId || defaultWalletId,
          account: subForm.account.trim(),
          card: subForm.card.trim(),
          active: true,
        },
      ],
    }));
    setSubForm({
      name: '',
      amount: '',
      currency: 'ARS',
      billingDay: '10',
      paymentMethodId: defaultWalletId,
      account: '',
      card: '',
    });
    setShowSubForm(false);
  };

  const handleQuickAssignSubPayment = (subId, nextPaymentMethodId) => {
    const method = getWalletMeta(nextPaymentMethodId, unifiedPaymentMethods);
    const firstCard = method?.cards?.[0]
      ? formatAssignedCardLabel(method.cards[0])
      : '';
    setFinance((prev) => ({
      ...prev,
      subscriptions: prev.subscriptions.map((s) =>
        s.id === subId
          ? {
              ...s,
              paymentMethodId: nextPaymentMethodId,
              account: method?.detail || '',
              card: firstCard,
            }
          : s
      ),
    }));
  };

  const handleQuickAssignSubCard = (subId, nextCard) => {
    setFinance((prev) => ({
      ...prev,
      subscriptions: prev.subscriptions.map((s) =>
        s.id === subId ? { ...s, card: nextCard } : s
      ),
    }));
  };

  const startEditSub = (sub) => {
    setEditingSubId(sub.id);
    setEditingSubDraft({
      name: sub.name || '',
      amount: String(sub.amount ?? ''),
      currency: sub.currency || 'ARS',
      billingDay: String(sub.billingDay ?? '10'),
      paymentMethodId: sub.paymentMethodId || defaultWalletId,
      account: sub.account || '',
      card: sub.card || '',
    });
  };

  const saveEditSub = (subId) => {
    if (!editingSubDraft) return;
    const amount = Number.parseFloat(
      String(editingSubDraft.amount).replace(',', '.')
    );
    const name = editingSubDraft.name.trim();
    if (!name || !Number.isFinite(amount) || amount <= 0) return;

    setFinance((prev) => ({
      ...prev,
      subscriptions: prev.subscriptions.map((s) =>
        s.id === subId
          ? {
              ...s,
              name,
              amount,
              currency: editingSubDraft.currency === 'USD' ? 'USD' : 'ARS',
              billingDay: Math.max(
                1,
                Math.min(
                  31,
                  Number.parseInt(editingSubDraft.billingDay, 10) || 1
                )
              ),
              paymentMethodId:
                editingSubDraft.paymentMethodId || defaultWalletId,
              account: editingSubDraft.account.trim(),
              card: editingSubDraft.card.trim(),
            }
          : s
      ),
    }));
    setEditingSubId(null);
    setEditingSubDraft(null);
  };

  const handleToggleSub = (id) => {
    setFinance((prev) => ({
      ...prev,
      subscriptions: prev.subscriptions.map((s) =>
        s.id === id ? { ...s, active: s.active === false } : s
      ),
    }));
  };

  const handleDeleteSub = (id) => {
    setFinance((prev) => ({
      ...prev,
      subscriptions: prev.subscriptions.filter((s) => s.id !== id),
    }));
  };

  const totalSubsARS = finance.subscriptions
    .filter((s) => s.active !== false)
    .reduce((sum, s) => sum + toARS(s.amount, s.currency), 0);

  const activeRefMeta = useMemo(() => {
    if (usdReference.startsWith('wallet:')) {
      const slug = usdReference.slice('wallet:'.length);
      const match = (walletDolarCache?.items || []).find(
        (i) => i.slug === slug
      );
      return {
        id: usdReference,
        label: match?.name || slug,
        short: match?.name || slug,
      };
    }
    return (
      DOLAR_REFERENCE_OPTIONS.find((o) => o.id === usdReference) ||
      DOLAR_REFERENCE_OPTIONS[0]
    );
  }, [usdReference, walletDolarCache]);

  const displayedWalletDollars = useMemo(() => {
    const all = walletDolarCache?.items || [];
    const q = walletDollarSearch.trim().toLowerCase();
    if (q) {
      return all.filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.slug.includes(q) ||
          item.usdType.toLowerCase().includes(q)
      );
    }
    if (showAllWalletDollars) return all;
    const featured = all.filter((i) => i.featured);
    return featured.length > 0 ? featured.slice(0, 8) : all.slice(0, 8);
  }, [walletDolarCache, showAllWalletDollars, walletDollarSearch]);

  const cheapestWalletVenta = useMemo(() => {
    const ventas = displayedWalletDollars
      .map((i) => i.venta)
      .filter((v) => v > 0);
    return ventas.length > 0 ? Math.min(...ventas) : null;
  }, [displayedWalletDollars]);

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Finanzas
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">{monthLabel}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Live USD Reference Pill */}
          {editingRate ? (
            <div className="flex items-center gap-1.5 rounded-xl border border-[#2D2D35] bg-[#0C0C0E] px-2.5 py-1.5">
              <span className="text-xs text-zinc-400">Manual</span>
              <input
                type="number"
                inputMode="decimal"
                value={rateDraft}
                onChange={(e) => setRateDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveRate();
                  if (e.key === 'Escape') setEditingRate(false);
                }}
                autoFocus
                className="mono-num w-20 bg-transparent text-sm text-white outline-none"
              />
              <button
                type="button"
                onClick={saveRate}
                className="rounded-lg bg-white/10 p-1 text-zinc-200 hover:bg-white/20 cursor-pointer"
                aria-label="Guardar cotización"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center rounded-xl border border-[#1C1C20] bg-[#0C0C0E] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowDolarPanel((v) => !v)}
                className="flex items-center gap-1.5 px-3 py-2 text-xs text-zinc-300 hover:text-white transition-colors cursor-pointer"
                title="Ver cotizaciones 24/7 (MEP, Blue, Cripto, Oficial)"
              >
                <DollarSign className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-zinc-400">{activeRefMeta.short}</span>
                <span className="mono-num font-medium text-zinc-100">
                  {formatARS(effectiveUsdRate)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleRefreshDolar(true)}
                disabled={loadingDolar}
                aria-label="Refrescar cotizaciones del dólar"
                className="border-l border-[#1C1C20] px-2.5 py-2 text-zinc-500 hover:text-zinc-200 disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingDolar ? 'animate-spin' : ''}`}
                />
              </button>
            </div>
          )}

          {/* Wallet Smart Importer Button */}
          <button
            type="button"
            onClick={() => setShowWalletModal(true)}
            className="flex items-center gap-1.5 rounded-xl border border-[#24242C] bg-[#0C0C0E] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-500 hover:text-white transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-sky-400" />
            <span>Importar / Billeteras</span>
          </button>

          {/* Primary action */}
          <button
            type="button"
            onClick={openNewTxModal}
            className="flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-sm font-medium text-black transition-opacity hover:opacity-90 active:scale-[0.98] cursor-pointer"
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} />
            <span>Nuevo movimiento</span>
          </button>
        </div>
      </header>

      {/* Live 24/7 DolarAPI Strip (collapsible or always quick-accessible) */}
      {showDolarPanel && (
        <section className="surface-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-zinc-200">
                Cotización Dólar 24/7 en vivo (DolarAPI)
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Tocá cuál usar como referencia para tu Patrimonio Neto
                {dolarCache?.fetchedAt
                  ? ` · Actualizado ${formatTimeHHMM(dolarCache.fetchedAt)}`
                  : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleSelectUsdReference('manual')}
                className={`rounded-lg border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                  usdReference === 'manual'
                    ? 'border-white/40 bg-white text-black font-medium'
                    : 'border-[#24242C] bg-[#121216] text-zinc-400 hover:text-white'
                }`}
              >
                Override manual
              </button>
              <button
                type="button"
                onClick={() => setShowDolarPanel(false)}
                className="rounded-lg p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {DOLAR_REFERENCE_OPTIONS.filter((o) => o.id !== 'manual').map((opt) => {
              const rateObj = dolarCache?.rates?.[opt.id];
              const isSelected = usdReference === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectUsdReference(opt.id)}
                  className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : 'border-[#1E1E24] bg-[#08080A] hover:border-[#2E2E38]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-zinc-200">
                      {opt.label}
                    </span>
                    {isSelected && (
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    )}
                  </div>
                  <p className="mono-num text-base font-semibold text-white mt-1">
                    {rateObj ? formatARS(rateObj.venta) : '—'}
                  </p>
                  <p className="mono-num text-[10px] text-zinc-500 mt-0.5">
                    Compra: {rateObj ? formatARS(rateObj.compra) : '—'}
                  </p>
                </button>
              );
            })}
          </div>

          {dolarError && (
            <p className="text-[11px] text-amber-400">{dolarError}</p>
          )}

          {/* Virtual Wallets Dollar Strip (Global 66, Cocos, Ualá, Brubank, Astropay, Fiwind...) */}
          <div className="pt-3 border-t border-[#1A1A22] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-zinc-200">
                  Dólar en billeteras virtuales
                </p>
                <p className="text-[11px] text-zinc-500">
                  Global 66, Cocos y más · tocá cualquiera para usarla como
                  referencia
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={walletDollarSearch}
                  onChange={(e) => setWalletDollarSearch(e.target.value)}
                  placeholder="Buscar billetera..."
                  className="w-36 sm:w-44 rounded-lg border border-[#22222A] bg-[#08080A] px-2.5 py-1 text-base sm:text-[11px] text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                />
                <button
                  type="button"
                  onClick={() => setShowAllWalletDollars((v) => !v)}
                  className="rounded-lg border border-[#24242C] bg-[#121216] px-2.5 py-1 text-[11px] text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
                >
                  {showAllWalletDollars
                    ? 'Destacadas'
                    : `Ver todas (${walletDolarCache?.items?.length || 0})`}
                </button>
              </div>
            </div>

            {displayedWalletDollars.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {displayedWalletDollars.map((item) => {
                  const refKey = `wallet:${item.slug}`;
                  const isSelected = usdReference === refKey;
                  const isCheapest =
                    cheapestWalletVenta !== null &&
                    Math.abs(item.venta - cheapestWalletVenta) < 0.01 &&
                    displayedWalletDollars.length > 1;
                  const varPos = item.pctVariation > 0.005;
                  const varNeg = item.pctVariation < -0.005;

                  return (
                    <button
                      key={item.slug}
                      type="button"
                      onClick={() => handleSelectUsdReference(refKey)}
                      className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-emerald-500/40 bg-emerald-500/10'
                          : 'border-[#1E1E24] bg-[#08080A] hover:border-[#2E2E38]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-medium text-zinc-100 truncate">
                          {item.name}
                        </span>
                        <span className="rounded border border-[#252530] bg-[#121218] px-1.5 py-0.5 text-[9px] text-zinc-400 shrink-0">
                          {item.usdType}
                        </span>
                      </div>

                      <div className="mt-1.5 flex items-baseline justify-between gap-1">
                        <span className="mono-num text-sm font-semibold text-white">
                          {formatARS(item.venta, { showDecimals: false })}
                        </span>
                        {item.pctVariation !== 0 && (
                          <span
                            className={`mono-num text-[10px] ${
                              varPos
                                ? 'text-rose-400/90'
                                : varNeg
                                ? 'text-emerald-400/90'
                                : 'text-zinc-500'
                            }`}
                          >
                            {varPos ? '+' : ''}
                            {item.pctVariation.toFixed(2).replace('.', ',')}%
                          </span>
                        )}
                      </div>

                      <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-zinc-500">
                        <span className="mono-num">
                          Compra: {formatARS(item.compra, { showDecimals: false })}
                        </span>
                        {isCheapest && (
                          <span className="rounded bg-emerald-500/15 px-1 text-[9px] text-emerald-300">
                            Menor
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-zinc-500 py-2">
                {loadingDolar
                  ? 'Cargando cotizaciones de billeteras virtuales...'
                  : 'No se encontraron billeteras con ese filtro.'}
              </p>
            )}

            {walletDolarError && (
              <p className="text-[11px] text-amber-400">{walletDolarError}</p>
            )}
          </div>
        </section>
      )}

      {/* Top Bento: 3 clean cards */}
      <section className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
        {/* Card 1: Spent this month */}
        <div className="surface-card p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">
              Gastado este mes
            </span>
            <span
              className={`mono-num rounded-full border px-2 py-0.5 text-[11px] ${
                isOverPace
                  ? 'border-amber-500/25 bg-amber-500/10 text-amber-300'
                  : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
              }`}
            >
              {Math.round(budgetPercent)}%
            </span>
          </div>
          <div>
            <p className="mono-num text-2xl font-semibold tracking-tight text-white">
              {formatARS(spentThisMonthARS)}
            </p>
            <p className="mt-1.5 text-xs text-zinc-500">
              Ritmo diario:{' '}
              <span className="mono-num text-zinc-300">
                {formatARS(dailyPaceARS)}/día
              </span>
              {incomeThisMonthARS > 0 && (
                <>
                  {' '}
                  · Ingresos:{' '}
                  <span className="mono-num text-emerald-400">
                    +{formatARS(incomeThisMonthARS)}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Card 2: Estimated Net Worth */}
        <div className="surface-card p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">
              Patrimonio estimado
            </span>
            <span className="text-[10px] text-zinc-500">
              Ref. {activeRefMeta.short}
            </span>
          </div>
          <div>
            <p className="mono-num text-2xl font-semibold tracking-tight text-white">
              {formatARS(netWorthARS)}
            </p>
            <p className="mt-1.5 text-xs text-zinc-500">
              Equivalente:{' '}
              <span className="mono-num text-zinc-300">
                {formatUSD(netWorthUSD, { showDecimals: false })}
              </span>
            </p>
          </div>
        </div>

        {/* Card 3: Upcoming Payments */}
        <div className="surface-card p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">
              Próximos pagos
            </span>
            <CreditCard className="h-4 w-4 text-zinc-600" />
          </div>
          <div>
            <p className="mono-num text-2xl font-semibold tracking-tight text-white">
              {formatARS(upcomingPaymentsARS)}
            </p>
            <p className="mt-1.5 text-xs text-zinc-500">
              <span className="mono-num text-zinc-300">
                {activeInstallmentsCount}
              </span>{' '}
              cuotas ·{' '}
              <span className="mono-num text-zinc-300">{activeSubsCount}</span>{' '}
              suscripciones
            </p>
          </div>
        </div>
      </section>

      {/* Spending Pace Chart (Recharts) */}
      <section className="surface-card p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
          <div>
            <h2 className="text-sm font-medium text-zinc-100">
              Ritmo de gasto
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Acumulado del mes frente al presupuesto objetivo
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3 text-[11px] text-zinc-400">
              <span className="flex items-center gap-1.5">
                <span className="h-0.5 w-3.5 rounded-full bg-white" />
                Actual
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-0.5 w-3.5 border-t border-dashed border-zinc-500" />
                Objetivo
              </span>
            </div>

            {editingBudget ? (
              <div className="flex items-center gap-1.5 rounded-lg border border-[#2D2D35] bg-[#141418] px-2 py-1">
                <span className="text-[11px] text-zinc-400">ARS</span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={budgetDraft}
                  onChange={(e) => setBudgetDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveBudget();
                    if (e.key === 'Escape') setEditingBudget(false);
                  }}
                  autoFocus
                  className="mono-num w-24 bg-transparent text-xs text-white outline-none"
                />
                <button
                  type="button"
                  onClick={saveBudget}
                  className="text-zinc-200 hover:text-white cursor-pointer"
                  aria-label="Guardar presupuesto"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setBudgetDraft(String(finance.monthlyBudget));
                  setEditingBudget(true);
                }}
                className="flex items-center gap-1.5 rounded-lg border border-[#1C1C20] bg-[#121216] px-2.5 py-1 text-xs text-zinc-300 hover:border-[#2C2C34] hover:text-white cursor-pointer"
              >
                <span className="text-zinc-500">Objetivo:</span>
                <span className="mono-num font-medium">
                  {formatARS(finance.monthlyBudget)}
                </span>
                <Pencil className="h-3 w-3 text-zinc-600" />
              </button>
            )}
          </div>
        </div>

        <div className="h-[205px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={paceSeries}
              margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
            >
              <defs>
                <linearGradient id="paceFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity={0.14} />
                  <stop offset="100%" stopColor="#ffffff" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="day"
                axisLine={false}
                tickLine={false}
                tick={{
                  fill: '#52525b',
                  fontSize: 11,
                  fontFamily: 'var(--font-mono)',
                }}
                interval="preserveStartEnd"
                minTickGap={24}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tickFormatter={formatCompactARS}
                tick={{
                  fill: '#52525b',
                  fontSize: 11,
                  fontFamily: 'var(--font-mono)',
                }}
                width={56}
              />
              <Tooltip
                content={<PaceTooltip />}
                cursor={{ stroke: '#27272a', strokeWidth: 1 }}
              />
              <Line
                type="linear"
                dataKey="target"
                stroke="#52525b"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="actual"
                stroke="#ffffff"
                strokeWidth={2}
                fill="url(#paceFill)"
                connectNulls={false}
                dot={false}
                activeDot={{
                  r: 4,
                  fill: '#ffffff',
                  stroke: '#000000',
                  strokeWidth: 2,
                }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Minimalist Underlined Sub-Tabs */}
      <div className="border-b border-[#1C1C20] overflow-x-auto">
        <div className="flex items-center gap-6 min-w-max">
          {SUB_TABS.map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`relative pb-3 text-sm transition-colors cursor-pointer ${
                  active
                    ? 'text-white font-medium'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {t.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-white" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sub-tab 1: Movimientos (with Category + Wallet filters) */}
      {subTab === 'movimientos' && (
        <div className="space-y-3.5">
          {/* Flow (Todos/Egresos/Ingresos) + Category + Wallet Filters */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: 'Todos' },
                { id: 'expense', label: 'Egresos' },
                { id: 'income', label: 'Ingresos' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFlowFilter(opt.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                    flowFilter === opt.id
                      ? opt.id === 'income'
                        ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300 font-medium'
                        : opt.id === 'expense'
                        ? 'border-rose-500/30 bg-rose-500/10 text-rose-300 font-medium'
                        : 'border-white/30 bg-[#1B1B22] text-white font-medium'
                      : 'border-[#19191E] bg-[#08080A] text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                  categoryFilter === 'all'
                    ? 'bg-white text-black font-medium'
                    : 'border border-[#1C1C20] bg-[#0C0C0E] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Todas las categorías
              </button>
              {Object.values(categories).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`shrink-0 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                    categoryFilter === cat.id
                      ? 'bg-[#1A1A20] text-white border border-[#2E2E38] font-medium'
                      : 'border border-[#1C1C20] bg-[#0C0C0E] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${cat.accentDot}`} />
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Wallet Filter Row */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setWalletFilter('all')}
                className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                  walletFilter === 'all'
                    ? 'border border-[#2E2E38] bg-[#18181F] text-white font-medium'
                    : 'border border-[#19191E] bg-[#08080A] text-zinc-500 hover:text-zinc-300'
                }`}
              >
                Todos los métodos
              </button>
              {activePaymentMethods.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setWalletFilter(w.id)}
                  className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                    walletFilter === w.id
                      ? `${w.badgeClass} font-medium`
                      : 'border-[#19191E] bg-[#08080A] text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  {w.label}
                </button>
              ))}
              {setPaymentMethods && (
                <button
                  type="button"
                  onClick={() => setShowPaymentMethodsModal(true)}
                  className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-dashed border-[#2A2A34] bg-[#08080A] px-2.5 py-1 text-[11px] text-zinc-400 hover:border-zinc-500 hover:text-white cursor-pointer"
                >
                  <Pencil className="h-2.5 w-2.5" />
                  <span>Gestionar métodos</span>
                </button>
              )}
            </div>
          </div>

          {groupedTransactions.length === 0 ? (
            <div className="surface-card p-8 text-center text-sm text-zinc-500">
              No hay movimientos registrados para este filtro.
            </div>
          ) : (
            <div className="space-y-4">
              {groupedTransactions.map((group) => (
                <div key={group.date} className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-medium text-zinc-400">
                      {group.label}
                    </span>
                    <div className="mono-num flex items-center gap-2.5 text-xs">
                      {group.incomeARS > 0 && (
                        <span className="text-emerald-400">
                          +{formatARS(group.incomeARS)}
                        </span>
                      )}
                      {group.expenseARS > 0 && (
                        <span className="text-zinc-500">
                          -{formatARS(group.expenseARS)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="surface-card divide-y divide-[#16161A] overflow-hidden">
                    {group.items.map((tx) => {
                      const isIncome = tx.type === 'income';
                      const cat =
                        categories[tx.category] ||
                        categories.otros ||
                        Object.values(categories)[0] ||
                        FINANCE_CATEGORIES.otros;
                      const wMeta = tx.wallet
                        ? getWalletMeta(tx.wallet, activePaymentMethods)
                        : null;

                      return (
                        <div
                          key={tx.id}
                          className="group flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[#111115]"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {isIncome ? (
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-400">
                                <ArrowDownLeft className="h-4 w-4" strokeWidth={2} />
                              </div>
                            ) : (
                              <CategoryIcon
                                categoryId={tx.category}
                                categories={categories}
                              />
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-zinc-100">
                                {tx.description}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                {isIncome && (
                                  <span className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.2 text-[10px] text-emerald-300">
                                    Ingreso
                                  </span>
                                )}
                                <span className="text-xs text-zinc-500">
                                  {cat.label}
                                </span>
                                {wMeta && (
                                  <span
                                    className={`rounded-md border px-1.5 py-0.2 text-[10px] ${wMeta.badgeClass}`}
                                  >
                                    {wMeta.short}
                                  </span>
                                )}
                                {tx.card && (
                                  <span className="rounded-md border border-[#24242C] bg-[#121216] px-1.5 py-0.2 text-[10px] text-zinc-300">
                                    {tx.card}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                            <div className="text-right mr-1">
                              <p
                                className={`mono-num text-sm font-medium ${
                                  isIncome ? 'text-emerald-400' : 'text-white'
                                }`}
                              >
                                {isIncome ? '+' : ''}
                                {tx.currency === 'USD'
                                  ? formatUSD(tx.amount)
                                  : formatARS(tx.amount)}
                              </p>
                              {tx.currency === 'USD' && (
                                <p className="mono-num text-[11px] text-zinc-500">
                                  {isIncome ? '+' : ''}
                                  {formatARS(toARS(tx.amount, 'USD'))}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => openEditTxModal(tx)}
                              className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800/70 hover:text-zinc-200 transition-colors cursor-pointer"
                              aria-label="Editar movimiento"
                              title="Editar movimiento"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteTx(tx.id)}
                              className="rounded-lg p-1.5 text-zinc-600 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-zinc-800/70 hover:text-rose-400 transition-all cursor-pointer"
                              aria-label="Eliminar movimiento"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 2: Tarjetas y Cuotas */}
      {subTab === 'cuotas' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-zinc-400">
              Total mensual en cuotas activas:{' '}
              <span className="mono-num text-zinc-100 font-medium">
                {formatARS(
                  finance.installments
                    .filter((i) => i.paidInstallments < i.totalInstallments)
                    .reduce(
                      (s, i) => s + toARS(i.monthlyAmount, i.currency),
                      0
                    )
                )}
              </span>
            </p>
            <button
              type="button"
              onClick={() => setShowInstallmentForm((v) => !v)}
              className="flex items-center gap-1.5 rounded-xl border border-[#24242A] bg-[#0C0C0E] px-3 py-1.5 text-xs text-zinc-200 hover:bg-[#141418] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Nueva compra
            </button>
          </div>

          {showInstallmentForm && (
            <form
              onSubmit={handleAddInstallment}
              className="surface-card p-4 grid grid-cols-1 gap-3 sm:grid-cols-6"
            >
              <input
                type="text"
                placeholder="Producto (ej. Zapatillas)"
                value={instForm.name}
                onChange={(e) =>
                  setInstForm((p) => ({ ...p, name: e.target.value }))
                }
                required
                className="sm:col-span-2 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
              />
              <input
                type="text"
                placeholder="Tarjeta (ej. Visa)"
                value={instForm.card}
                onChange={(e) =>
                  setInstForm((p) => ({ ...p, card: e.target.value }))
                }
                className="rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
              />
              <input
                type="number"
                inputMode="decimal"
                placeholder="Valor cuota"
                value={instForm.monthlyAmount}
                onChange={(e) =>
                  setInstForm((p) => ({ ...p, monthlyAmount: e.target.value }))
                }
                required
                className="mono-num rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
              />
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="0"
                  placeholder="Pagas"
                  value={instForm.paidInstallments}
                  onChange={(e) =>
                    setInstForm((p) => ({
                      ...p,
                      paidInstallments: e.target.value,
                    }))
                  }
                  className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] px-2.5 py-2 text-sm text-white outline-none focus:border-zinc-500"
                />
                <span className="text-zinc-500">/</span>
                <input
                  type="number"
                  min="1"
                  placeholder="Total"
                  value={instForm.totalInstallments}
                  onChange={(e) =>
                    setInstForm((p) => ({
                      ...p,
                      totalInstallments: e.target.value,
                    }))
                  }
                  className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] px-2.5 py-2 text-sm text-white outline-none focus:border-zinc-500"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-white px-3 py-2 text-sm font-medium text-black hover:opacity-90 cursor-pointer"
              >
                Agregar
              </button>
            </form>
          )}

          <div className="space-y-2.5">
            {finance.installments.map((inst) => {
              const pct = Math.min(
                100,
                Math.round((inst.paidInstallments / inst.totalInstallments) * 100)
              );
              const isDone = inst.paidInstallments >= inst.totalInstallments;
              const remaining =
                (inst.totalInstallments - inst.paidInstallments) *
                inst.monthlyAmount;

              return (
                <div
                  key={inst.id}
                  className={`surface-card p-4 space-y-3 ${
                    isDone ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-zinc-100">
                          {inst.name}
                        </p>
                        {isDone && (
                          <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-300">
                            Completado
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        {inst.card} · Resta{' '}
                        <span className="mono-num text-zinc-400">
                          {formatARS(remaining)}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="text-right mr-1">
                        <p className="mono-num text-sm font-medium text-white">
                          {formatARS(inst.monthlyAmount)}
                        </p>
                        <p className="text-[11px] text-zinc-500">por mes</p>
                      </div>
                      <button
                        type="button"
                        disabled={isDone}
                        onClick={() => handleIncrementInstallment(inst.id, 1)}
                        className="rounded-lg border border-[#282830] bg-[#141418] px-2.5 py-1.5 text-xs font-medium text-zinc-100 hover:bg-white hover:text-black disabled:opacity-35 disabled:hover:bg-[#141418] disabled:hover:text-zinc-100 transition-colors cursor-pointer"
                      >
                        +1 cuota
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteInstallment(inst.id)}
                        className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-800/70 hover:text-rose-400 cursor-pointer"
                        aria-label="Eliminar cuota"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#1C1C22]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isDone ? 'bg-emerald-400' : 'bg-white'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="mono-num text-xs text-zinc-400 shrink-0">
                      {inst.paidInstallments}/{inst.totalInstallments}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-tab 3: Suscripciones */}
      {subTab === 'suscripciones' && (() => {
        const filteredSubs =
          subWalletFilter === 'all'
            ? finance.subscriptions
            : finance.subscriptions.filter(
                (s) => (s.paymentMethodId || '') === subWalletFilter
              );
        const filteredSubsARS = filteredSubs
          .filter((s) => s.active !== false)
          .reduce((sum, s) => sum + toARS(s.amount, s.currency), 0);

        return (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-zinc-400">
              {subWalletFilter === 'all'
                ? 'Total mensual recurrente:'
                : `Total en ${
                    getWalletMeta(subWalletFilter, unifiedPaymentMethods).label
                  }:`}{' '}
              <span className="mono-num text-zinc-100 font-medium">
                {formatARS(filteredSubsARS)}
              </span>
              {subWalletFilter !== 'all' && (
                <span className="mono-num text-zinc-500 ml-1.5">
                  (de {formatARS(totalSubsARS)})
                </span>
              )}
            </p>
            <div className="flex items-center gap-2">
              {setPaymentMethods && (
                <button
                  type="button"
                  onClick={() => setShowPaymentMethodsModal(true)}
                  className="flex items-center gap-1.5 rounded-xl border border-[#24242A] bg-[#0C0C0E] px-3 py-1.5 text-xs text-zinc-400 hover:bg-[#141418] hover:text-zinc-200 cursor-pointer"
                >
                  <Pencil className="h-3 w-3" />
                  <span>Medios de pago</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowSubForm((v) => !v)}
                className="flex items-center gap-1.5 rounded-xl border border-[#24242A] bg-[#0C0C0E] px-3 py-1.5 text-xs text-zinc-200 hover:bg-[#141418] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Nueva suscripción
              </button>
            </div>
          </div>

          {/* Filter pills by Movimientos payment methods */}
          {unifiedPaymentMethods.length > 0 && finance.subscriptions.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setSubWalletFilter('all')}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer ${
                  subWalletFilter === 'all'
                    ? 'border-white/25 bg-white text-black font-medium'
                    : 'border-[#1E1E26] bg-[#0A0A0D] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Todos ({finance.subscriptions.length})
              </button>
              {unifiedPaymentMethods.map((m) => {
                const count = finance.subscriptions.filter(
                  (s) => s.paymentMethodId === m.id
                ).length;
                if (count === 0) return null;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSubWalletFilter(m.id)}
                    className={`shrink-0 rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer ${
                      subWalletFilter === m.id
                        ? `${m.badgeClass} font-medium`
                        : 'border-[#1E1E26] bg-[#0A0A0D] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {m.label}{' '}
                    <span className="mono-num opacity-75">({count})</span>
                  </button>
                );
              })}
            </div>
          )}

          {showSubForm && (
            <form
              onSubmit={handleAddSub}
              className="surface-card p-4 space-y-3"
            >
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                <input
                  type="text"
                  placeholder="Servicio (ej. YouTube Premium, Spotify, iCloud)"
                  value={subForm.name}
                  onChange={(e) =>
                    setSubForm((p) => ({ ...p, name: e.target.value }))
                  }
                  required
                  className="sm:col-span-5 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                />
                <div className="sm:col-span-4 flex gap-1.5">
                  <input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    placeholder="Monto"
                    value={subForm.amount}
                    onChange={(e) =>
                      setSubForm((p) => ({ ...p, amount: e.target.value }))
                    }
                    required
                    className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                  />
                  <select
                    value={subForm.currency}
                    onChange={(e) =>
                      setSubForm((p) => ({ ...p, currency: e.target.value }))
                    }
                    className="rounded-xl border border-[#222228] bg-[#060608] px-2.5 py-2 text-xs text-zinc-200 outline-none"
                  >
                    <option value="ARS">ARS</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
                <input
                  type="number"
                  min="1"
                  max="31"
                  placeholder="Día cobro"
                  value={subForm.billingDay}
                  onChange={(e) =>
                    setSubForm((p) => ({ ...p, billingDay: e.target.value }))
                  }
                  className="mono-num sm:col-span-3 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 items-end">
                <div className="sm:col-span-5">
                  <label className="block text-[10px] text-zinc-500 mb-1">
                    Billetera / Medio de pago (de Movimientos)
                  </label>
                  <select
                    value={subForm.paymentMethodId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      const m = getWalletMeta(nextId, unifiedPaymentMethods);
                      const firstCard = m?.cards?.[0]
                        ? formatAssignedCardLabel(m.cards[0])
                        : '';
                      setSubForm((p) => ({
                        ...p,
                        paymentMethodId: nextId,
                        account: m?.detail || '',
                        card: firstCard,
                      }));
                    }}
                    aria-label="Medio de pago de la suscripción"
                    className="w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-zinc-200 outline-none focus:border-zinc-500"
                  >
                    {unifiedPaymentMethods.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                        {m.detail ? ` · ${m.detail}` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {(() => {
                  const selMethod = getWalletMeta(
                    subForm.paymentMethodId,
                    unifiedPaymentMethods
                  );
                  const assignedCards = selMethod?.cards || [];
                  if (assignedCards.length > 0) {
                    const cardOptions = assignedCards.map((c) =>
                      formatAssignedCardLabel(c)
                    );
                    const isKnown =
                      subForm.card === '' || cardOptions.includes(subForm.card);
                    return (
                      <div className="sm:col-span-5">
                        <label className="block text-[10px] text-zinc-500 mb-1">
                          Tarjeta asignada a {selMethod.label}
                        </label>
                        <select
                          value={isKnown ? subForm.card : ''}
                          onChange={(e) =>
                            setSubForm((p) => ({ ...p, card: e.target.value }))
                          }
                          className="w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-zinc-200 outline-none focus:border-zinc-500"
                        >
                          <option value="">
                            Saldo en cuenta / Transferencia
                          </option>
                          {cardOptions.map((lbl) => (
                            <option key={lbl} value={lbl}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  }
                  return (
                    <div className="sm:col-span-5">
                      <label className="block text-[10px] text-zinc-500 mb-1">
                        Detalle / Tarjeta (opcional)
                      </label>
                      <input
                        type="text"
                        placeholder="Ej. Visa •4521, Débito en cuenta"
                        value={subForm.card}
                        onChange={(e) =>
                          setSubForm((p) => ({ ...p, card: e.target.value }))
                        }
                        className="w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                      />
                    </div>
                  );
                })()}

                <button
                  type="submit"
                  className="sm:col-span-2 rounded-xl bg-white px-3 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
                >
                  Agregar
                </button>
              </div>
            </form>
          )}

          <div className="surface-card divide-y divide-[#16161A] overflow-hidden">
            {filteredSubs.map((sub) => {
              const active = sub.active !== false;
              const pmMeta = sub.paymentMethodId
                ? getWalletMeta(sub.paymentMethodId, unifiedPaymentMethods)
                : null;
              const assignedCards = pmMeta?.cards || [];
              const assignedCardLabels = assignedCards.map((c) =>
                formatAssignedCardLabel(c)
              );
              const isEditing = editingSubId === sub.id && editingSubDraft;

              return (
                <div key={sub.id} className={!active ? 'opacity-50' : ''}>
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-800/70 text-zinc-300">
                        <Repeat className="h-4 w-4" strokeWidth={1.75} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-100">
                          {sub.name}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="text-xs text-zinc-500">
                            Día{' '}
                            <span className="mono-num text-zinc-400">
                              {sub.billingDay}
                            </span>
                          </span>

                          {/* Quick inline payment method picker (same methods as Movimientos) */}
                          <select
                            aria-label={`Medio de pago para ${sub.name}`}
                            value={sub.paymentMethodId || ''}
                            onChange={(e) => {
                              if (!e.target.value) return;
                              handleQuickAssignSubPayment(sub.id, e.target.value);
                            }}
                            className={`rounded-md border px-1.5 py-0.5 text-[10px] outline-none cursor-pointer transition-colors ${
                              pmMeta
                                ? `${pmMeta.badgeClass} bg-[#0C0C0E]`
                                : 'border-dashed border-[#2C2C36] bg-[#0C0C0E] text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
                            }`}
                          >
                            {!sub.paymentMethodId && (
                              <option value="" className="bg-[#0C0C0E] text-zinc-400">
                                + Medio de pago
                              </option>
                            )}
                            {unifiedPaymentMethods.map((m) => (
                              <option
                                key={m.id}
                                value={m.id}
                                className="bg-[#0C0C0E] text-zinc-200"
                              >
                                {m.label}
                              </option>
                            ))}
                          </select>

                          {/* Quick inline card picker when chosen method has assigned cards */}
                          {assignedCardLabels.length > 0 ? (
                            <select
                              aria-label={`Tarjeta para ${sub.name}`}
                              value={
                                assignedCardLabels.includes(sub.card)
                                  ? sub.card
                                  : ''
                              }
                              onChange={(e) =>
                                handleQuickAssignSubCard(sub.id, e.target.value)
                              }
                              className="rounded-md border border-[#24242C] bg-[#101014] px-1.5 py-0.5 text-[10px] text-zinc-300 outline-none cursor-pointer hover:border-zinc-500"
                            >
                              <option
                                value=""
                                className="bg-[#0C0C0E] text-zinc-400"
                              >
                                En cuenta
                              </option>
                              {assignedCardLabels.map((lbl) => (
                                <option
                                  key={lbl}
                                  value={lbl}
                                  className="bg-[#0C0C0E] text-zinc-200"
                                >
                                  {lbl}
                                </option>
                              ))}
                            </select>
                          ) : (
                            sub.card && (
                              <span className="rounded-md border border-[#24242C] bg-[#121216] px-1.5 py-0.5 text-[10px] text-zinc-300">
                                {sub.card}
                              </span>
                            )
                          )}

                          {sub.account &&
                            sub.account !== pmMeta?.detail && (
                              <span className="rounded-md border border-[#24242C] bg-[#121216] px-1.5 py-0.5 text-[10px] text-zinc-400">
                                {sub.account}
                              </span>
                            )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right mr-1">
                        <p className="mono-num text-sm font-medium text-white">
                          {sub.currency === 'USD'
                            ? formatUSD(sub.amount)
                            : formatARS(sub.amount)}
                        </p>
                        {sub.currency === 'USD' && (
                          <p className="mono-num text-[11px] text-zinc-500">
                            {formatARS(toARS(sub.amount, 'USD'))}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleSub(sub.id)}
                        className={`rounded-lg border px-2 py-1 text-[11px] transition-colors cursor-pointer ${
                          active
                            ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                            : 'border-[#24242A] bg-[#141418] text-zinc-400'
                        }`}
                      >
                        {active ? 'Activa' : 'Pausada'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          isEditing
                            ? (setEditingSubId(null), setEditingSubDraft(null))
                            : startEditSub(sub)
                        }
                        className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800/70 hover:text-zinc-200 cursor-pointer"
                        aria-label="Editar suscripción"
                        title="Editar método, tarjeta o monto"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSub(sub.id)}
                        className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-800/70 hover:text-rose-400 cursor-pointer"
                        aria-label="Eliminar suscripción"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Inline Subscription Editor */}
                  {isEditing && (
                    <div className="border-t border-[#1E1E26] bg-[#08080B] px-4 py-3 space-y-2.5">
                      <div className="grid grid-cols-2 sm:grid-cols-12 gap-2">
                        <input
                          type="text"
                          value={editingSubDraft.name}
                          onChange={(e) =>
                            setEditingSubDraft((p) => ({
                              ...p,
                              name: e.target.value,
                            }))
                          }
                          placeholder="Servicio"
                          className="col-span-2 sm:col-span-4 rounded-lg border border-[#24242E] bg-[#0E0E12] px-2.5 py-1.5 text-base sm:text-xs text-white outline-none"
                        />
                        <input
                          type="number"
                          step="any"
                          value={editingSubDraft.amount}
                          onChange={(e) =>
                            setEditingSubDraft((p) => ({
                              ...p,
                              amount: e.target.value,
                            }))
                          }
                          placeholder="Monto"
                          className="mono-num sm:col-span-3 rounded-lg border border-[#24242E] bg-[#0E0E12] px-2.5 py-1.5 text-base sm:text-xs text-white outline-none"
                        />
                        <select
                          value={editingSubDraft.currency}
                          onChange={(e) =>
                            setEditingSubDraft((p) => ({
                              ...p,
                              currency: e.target.value,
                            }))
                          }
                          className="sm:col-span-2 rounded-lg border border-[#24242E] bg-[#0E0E12] px-2 py-1.5 text-xs text-zinc-200 outline-none"
                        >
                          <option value="ARS">ARS</option>
                          <option value="USD">USD</option>
                        </select>
                        <input
                          type="number"
                          min="1"
                          max="31"
                          value={editingSubDraft.billingDay}
                          onChange={(e) =>
                            setEditingSubDraft((p) => ({
                              ...p,
                              billingDay: e.target.value,
                            }))
                          }
                          placeholder="Día"
                          className="mono-num col-span-2 sm:col-span-3 rounded-lg border border-[#24242E] bg-[#0E0E12] px-2.5 py-1.5 text-base sm:text-xs text-white outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <select
                          value={editingSubDraft.paymentMethodId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            const m = getWalletMeta(nextId, unifiedPaymentMethods);
                            const firstCard = m?.cards?.[0]
                              ? formatAssignedCardLabel(m.cards[0])
                              : '';
                            setEditingSubDraft((p) => ({
                              ...p,
                              paymentMethodId: nextId,
                              account: m?.detail || '',
                              card: firstCard,
                            }));
                          }}
                          className="sm:col-span-5 rounded-lg border border-[#24242E] bg-[#0E0E12] px-2.5 py-1.5 text-xs text-zinc-200 outline-none"
                        >
                          {unifiedPaymentMethods.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                              {m.detail ? ` · ${m.detail}` : ''}
                            </option>
                          ))}
                        </select>
                        {(() => {
                          const editMethod = getWalletMeta(
                            editingSubDraft.paymentMethodId,
                            unifiedPaymentMethods
                          );
                          const editCards = editMethod?.cards || [];
                          if (editCards.length > 0) {
                            const cardOptions = editCards.map((c) =>
                              formatAssignedCardLabel(c)
                            );
                            return (
                              <select
                                value={
                                  cardOptions.includes(editingSubDraft.card)
                                    ? editingSubDraft.card
                                    : ''
                                }
                                onChange={(e) =>
                                  setEditingSubDraft((p) => ({
                                    ...p,
                                    card: e.target.value,
                                  }))
                                }
                                className="sm:col-span-5 rounded-lg border border-[#24242E] bg-[#0E0E12] px-2 py-1.5 text-xs text-zinc-200 outline-none"
                              >
                                <option value="">
                                  Saldo en cuenta / Transferencia
                                </option>
                                {cardOptions.map((lbl) => (
                                  <option key={lbl} value={lbl}>
                                    {lbl}
                                  </option>
                                ))}
                              </select>
                            );
                          }
                          return (
                            <input
                              type="text"
                              value={editingSubDraft.card}
                              onChange={(e) =>
                                setEditingSubDraft((p) => ({
                                  ...p,
                                  card: e.target.value,
                                }))
                              }
                              placeholder="Detalle / Tarjeta (ej. Visa •4521)"
                              className="sm:col-span-5 rounded-lg border border-[#24242E] bg-[#0E0E12] px-2.5 py-1.5 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
                            />
                          );
                        })()}
                        <div className="sm:col-span-2 flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => saveEditSub(sub.id)}
                            className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium text-black cursor-pointer"
                          >
                            Guardar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSubId(null);
                              setEditingSubDraft(null);
                            }}
                            className="rounded-lg p-1.5 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        );
      })()}

      {/* Sub-tab 4: Real-time Balanz Portfolio Tracker */}
      {subTab === 'ahorros' && (
        <PortfolioSection
          assets={finance.assets}
          onChangeAssets={(updater) =>
            setFinance((prev) => ({
              ...prev,
              assets:
                typeof updater === 'function' ? updater(prev.assets) : updater,
            }))
          }
          tenders={finance.tenders || []}
          onChangeTenders={(updater) =>
            setFinance((prev) => ({
              ...prev,
              tenders:
                typeof updater === 'function'
                  ? updater(prev.tenders || [])
                  : updater,
            }))
          }
          portfolioHistory={finance.portfolioHistory || []}
          onChangePortfolioHistory={(updater) =>
            setFinance((prev) => ({
              ...prev,
              portfolioHistory:
                typeof updater === 'function'
                  ? updater(prev.portfolioHistory || [])
                  : updater,
            }))
          }
          usdRate={effectiveUsdRate}
          cclRate={effectiveCclRate}
          cryptoPrices={cryptoPrices}
          marketQuotes={marketQuotes}
          marketStatus={marketStatus}
          refreshingQuotes={refreshingQuotes}
          quoteError={quoteError}
          missingFinnhubKey={missingFinnhubKey}
          onRefreshQuotes={(force) =>
            runSmartQuotesRefresh({ force, includeDolar: Boolean(force) })
          }
          onOpenFinanceSettings={onOpenFinanceSettings}
        />
      )}

      {/* Modal: Nuevo / Editar movimiento */}
      {showTxModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => {
            setShowTxModal(false);
            setEditingTxId(null);
          }}
        >
          <div
            className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-[#24242A] bg-[#0C0C0E] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg text-white">
                {editingTxId ? 'Editar movimiento' : 'Nuevo movimiento'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowTxModal(false);
                  setEditingTxId(null);
                }}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTx} className="space-y-3.5">
              {/* Egreso / Ingreso Toggle */}
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#1E1E26] bg-[#060608] p-1">
                <button
                  type="button"
                  onClick={() => setTxForm((p) => ({ ...p, type: 'expense' }))}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-colors cursor-pointer ${
                    txForm.type !== 'income'
                      ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                      : 'text-zinc-500 hover:text-zinc-200 border border-transparent'
                  }`}
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  <span>Egreso (Gasto)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTxForm((p) => ({ ...p, type: 'income' }))}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-colors cursor-pointer ${
                    txForm.type === 'income'
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'text-zinc-500 hover:text-zinc-200 border border-transparent'
                  }`}
                >
                  <ArrowDownLeft className="h-3.5 w-3.5" />
                  <span>Ingreso</span>
                </button>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">
                  {txForm.type === 'income'
                    ? 'Origen o concepto'
                    : 'Comercio o descripción'}
                </label>
                <input
                  type="text"
                  required
                  placeholder={
                    txForm.type === 'income'
                      ? 'Ej. Sueldo, Cobro freelance, Transferencia'
                      : 'Ej. Supermercado Coto'
                  }
                  value={txForm.description}
                  onChange={(e) =>
                    setTxForm((p) => ({ ...p, description: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[#222228] bg-[#050507] px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-400"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2">
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    Monto
                  </label>
                  <input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    required
                    placeholder="15000"
                    value={txForm.amount}
                    onChange={(e) =>
                      setTxForm((p) => ({ ...p, amount: e.target.value }))
                    }
                    className="mono-num w-full rounded-xl border border-[#222228] bg-[#050507] px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-400"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    Moneda
                  </label>
                  <select
                    value={txForm.currency}
                    onChange={(e) =>
                      setTxForm((p) => ({ ...p, currency: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#222228] bg-[#050507] px-3 py-2.5 text-base sm:text-sm text-white outline-none focus:border-zinc-400"
                  >
                    <option value="ARS">ARS</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    Categoría
                  </label>
                  <select
                    value={txForm.category}
                    onChange={(e) =>
                      setTxForm((p) => ({ ...p, category: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#222228] bg-[#050507] px-3 py-2.5 text-base sm:text-sm text-white outline-none focus:border-zinc-400"
                  >
                    {Object.values(categories).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    Billetera / Medio
                  </label>
                  <select
                    value={txForm.wallet}
                    onChange={(e) =>
                      setTxForm((p) => ({
                        ...p,
                        wallet: e.target.value,
                        card: '',
                      }))
                    }
                    className="w-full rounded-xl border border-[#222228] bg-[#050507] px-3 py-2.5 text-base sm:text-sm text-white outline-none focus:border-zinc-400"
                  >
                    {activePaymentMethods.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(() => {
                const txMethod = getWalletMeta(
                  txForm.wallet,
                  activePaymentMethods
                );
                const assignedCards = txMethod?.cards || [];
                if (assignedCards.length === 0) return null;
                return (
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1.5">
                      Tarjeta asignada a {txMethod.label} (opcional)
                    </label>
                    <select
                      value={txForm.card}
                      onChange={(e) =>
                        setTxForm((p) => ({ ...p, card: e.target.value }))
                      }
                      className="w-full rounded-xl border border-[#222228] bg-[#050507] px-3 py-2.5 text-base sm:text-sm text-white outline-none focus:border-zinc-400"
                    >
                      <option value="">Saldo en cuenta / Transferencia</option>
                      {assignedCards.map((c) => {
                        const lbl = formatAssignedCardLabel(c);
                        return (
                          <option key={c.id} value={lbl}>
                            {lbl}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                );
              })()}

              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">
                  Fecha
                </label>
                <input
                  type="date"
                  value={txForm.date}
                  onChange={(e) =>
                    setTxForm((p) => ({ ...p, date: e.target.value }))
                  }
                  className="mono-num w-full rounded-xl border border-[#222228] bg-[#050507] px-3.5 py-2.5 text-base sm:text-sm text-white outline-none focus:border-zinc-400"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-white py-3 text-sm font-medium text-black transition-opacity hover:opacity-90 cursor-pointer"
              >
                {editingTxId ? 'Guardar cambios' : 'Guardar movimiento'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Importar / Billeteras (lazy loaded with xlsx + OCR only when opened) */}
      {showWalletModal && (
        <Suspense fallback={null}>
          <WalletImportModal
            open={showWalletModal}
            onClose={() => setShowWalletModal(false)}
            categories={categories}
            paymentMethods={activePaymentMethods}
            existingTransactions={finance.transactions}
            onConfirmTransactions={handleConfirmWalletImports}
            initialSharedText={incomingSharedText}
            onConsumeSharedText={onConsumeSharedText}
            initialSharedImage={incomingSharedImage}
            onConsumeSharedImage={onConsumeSharedImage}
          />
        </Suspense>
      )}

      {/* Modal: Gestionar métodos de pago */}
      {showPaymentMethodsModal && setPaymentMethods && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setShowPaymentMethodsModal(false)}
        >
          <div
            className="w-full sm:max-w-2xl max-h-[88dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-[#24242E] bg-[#0C0C0E] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#1A1C22] px-5 py-4 bg-[#101218]">
              <div>
                <h3 className="text-lg text-white leading-tight">
                  Métodos de pago, cuentas y tarjetas
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Editá, cambiá o quitá tus medios de pago para movimientos y
                  suscripciones
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPaymentMethodsModal(false)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-5">
              <PaymentMethodsEditor
                paymentMethods={activePaymentMethods}
                setPaymentMethods={setPaymentMethods}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
