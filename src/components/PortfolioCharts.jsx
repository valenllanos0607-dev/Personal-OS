import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatARS,
  formatCompactARS,
  formatShortDate,
  formatUSD,
} from '../utils/storage.js';

export const ASSET_TYPE_HEX = {
  cedear: '#A3E635', // lime-400
  accion_usa: '#38BDF8', // sky-400
  accion_ar: '#60A5FA', // blue-400
  bonos: '#2DD4BF', // teal-400
  corporativos: '#818CF8', // indigo-400
  letras: '#FB923C', // orange-400
  cripto: '#FBBF24', // amber-400
  fci: '#A78BFA', // violet-400
  plazo_fijo: '#22D3EE', // cyan-400
  efectivo: '#34D399', // emerald-400
};

const ASSET_FALLBACK_COLORS = [
  '#A3E635',
  '#38BDF8',
  '#A78BFA',
  '#FBBF24',
  '#2DD4BF',
  '#FB923C',
  '#818CF8',
  '#34D399',
  '#FB7185',
];

function PieTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div className="rounded-xl border border-[#26262E] bg-[#0C0C0E]/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-md text-xs space-y-1">
      <div className="flex items-center gap-2">
        <span
          className="h-2 w-2 rounded-full shrink-0"
          style={{ backgroundColor: item.color }}
        />
        <span className="font-medium text-white">{item.name}</span>
      </div>
      <p className="mono-num text-zinc-200 font-medium">
        {formatARS(item.valueARS)}
      </p>
      <div className="flex items-center justify-between gap-4 text-[11px] text-zinc-400">
        <span className="mono-num">
          {formatUSD(item.valueUSD, { showDecimals: false })}
        </span>
        <span className="mono-num font-medium text-zinc-200">
          {item.pct.toFixed(1).replace('.', ',')}%
        </span>
      </div>
    </div>
  );
}

function DptTooltip({ active, payload, avgDpt }) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  const ratio = avgDpt > 0 ? item.dpt / avgDpt : 1;
  return (
    <div className="rounded-xl border border-[#26262E] bg-[#0C0C0E]/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-md text-xs space-y-1">
      <div className="flex items-center gap-2">
        <span
          className="h-2 w-2 rounded-full shrink-0"
          style={{ backgroundColor: item.color }}
        />
        <span className="mono-num font-semibold text-white">{item.ticker}</span>
        <span className="text-[11px] text-zinc-400 truncate max-w-[160px]">
          {item.name}
        </span>
      </div>
      <p className="mono-num text-zinc-100 font-medium">
        {item.dpt} {item.dpt === 1 ? 'día' : 'días'} de tenencia
      </p>
      <div className="flex items-center justify-between gap-4 text-[11px] text-zinc-400">
        <span>vs. promedio ({avgDpt}d)</span>
        <span
          className={`mono-num font-medium ${
            ratio >= 1 ? 'text-emerald-300' : 'text-sky-300'
          }`}
        >
          {ratio.toFixed(2).replace('.', ',')}x
        </span>
      </div>
      {item.purchaseDate && (
        <p className="mono-num text-[10px] text-zinc-500 pt-0.5 border-t border-[#1C1C22]">
          Desde {formatShortDate(item.purchaseDate)} · Peso{' '}
          {item.weightPct.toFixed(1).replace('.', ',')}%
        </p>
      )}
    </div>
  );
}

export default function PortfolioCharts({ summary }) {
  const [pieMode, setPieMode] = useState('category'); // 'category' | 'asset'

  // 1. Pie chart data (by category or top individual assets)
  const pieData = useMemo(() => {
    const totalARS = summary?.totalARS || 0;
    if (totalARS <= 0) return [];

    if (pieMode === 'asset') {
      const sorted = [...(summary.valuations || [])]
        .filter((v) => v.currentARS > 0)
        .sort((a, b) => b.currentARS - a.currentARS);

      const top = sorted.slice(0, 7);
      const rest = sorted.slice(7);

      const rows = top.map((v, idx) => ({
        id: v.asset.id,
        name: v.asset.ticker || v.asset.name,
        valueARS: Math.round(v.currentARS),
        valueUSD: v.currentUSD,
        pct: (v.currentARS / totalARS) * 100,
        color:
          ASSET_TYPE_HEX[v.asset.assetType] ||
          ASSET_FALLBACK_COLORS[idx % ASSET_FALLBACK_COLORS.length],
      }));

      if (rest.length > 0) {
        const restARS = rest.reduce((s, v) => s + v.currentARS, 0);
        const restUSD = rest.reduce((s, v) => s + v.currentUSD, 0);
        rows.push({
          id: '__others__',
          name: `Otros (${rest.length})`,
          valueARS: Math.round(restARS),
          valueUSD: restUSD,
          pct: (restARS / totalARS) * 100,
          color: '#71717a',
        });
      }
      return rows;
    }

    return (summary.byType || [])
      .filter((g) => g.valueARS > 0)
      .sort((a, b) => b.valueARS - a.valueARS)
      .map((g, idx) => ({
        id: g.id,
        name: g.label,
        valueARS: Math.round(g.valueARS),
        valueUSD:
          summary.totalARS > 0
            ? (g.valueARS / summary.totalARS) * summary.totalUSD
            : 0,
        pct: g.pct,
        color:
          ASSET_TYPE_HEX[g.id] ||
          ASSET_FALLBACK_COLORS[idx % ASSET_FALLBACK_COLORS.length],
      }));
  }, [summary, pieMode]);

  // 2. Proportional DPT (Days Held) chart data + weighted/simple averages
  const { dptData, weightedAvgDpt, simpleAvgDpt } = useMemo(() => {
    const vals = (summary?.valuations || []).filter((v) => v.dpt > 0);
    if (vals.length === 0) {
      return { dptData: [], weightedAvgDpt: 0, simpleAvgDpt: 0 };
    }

    const totalARS = vals.reduce((s, v) => s + Math.max(0, v.currentARS), 0);
    const weighted =
      totalARS > 0
        ? Math.round(
            vals.reduce((s, v) => s + v.dpt * Math.max(0, v.currentARS), 0) /
              totalARS
          )
        : Math.round(vals.reduce((s, v) => s + v.dpt, 0) / vals.length);
    const simple = Math.round(
      vals.reduce((s, v) => s + v.dpt, 0) / vals.length
    );

    const rows = [...vals]
      .sort((a, b) => b.dpt - a.dpt)
      .slice(0, 12)
      .map((v) => {
        const rawTicker =
          v.asset.ticker?.trim() || v.asset.name.slice(0, 8).toUpperCase();
        return {
          id: v.asset.id,
          ticker:
            rawTicker.length > 9 ? `${rawTicker.slice(0, 8)}…` : rawTicker,
          name: v.asset.name,
          dpt: v.dpt,
          purchaseDate: v.asset.purchaseDate || '',
          weightPct: totalARS > 0 ? (v.currentARS / totalARS) * 100 : 0,
          color: ASSET_TYPE_HEX[v.asset.assetType] || '#38BDF8',
        };
      });

    return {
      dptData: rows,
      weightedAvgDpt: weighted,
      simpleAvgDpt: simple,
    };
  }, [summary]);

  if (!summary || (pieData.length === 0 && dptData.length === 0)) {
    return null;
  }

  const dptChartHeight = Math.max(195, Math.min(320, dptData.length * 30 + 28));

  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* CHART 1: Patrimonio general hoy (Torta / Donut estilo Balanz) */}
      <div className="surface-card p-5 flex flex-col justify-between gap-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-base text-white leading-tight">
              Composición del patrimonio
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Distribución actual valuada en ARS
            </p>
          </div>

          <div className="inline-flex items-center rounded-xl border border-[#1E1E26] bg-[#08080A] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setPieMode('category')}
              className={`rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                pieMode === 'category'
                  ? 'bg-[#1A1A22] text-white font-medium'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              Categorías
            </button>
            <button
              type="button"
              onClick={() => setPieMode('asset')}
              className={`rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                pieMode === 'asset'
                  ? 'bg-[#1A1A22] text-white font-medium'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              Activos
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
          {/* Donut Chart with Center Total */}
          <div className="relative h-[200px] sm:col-span-6">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="valueARS"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius="58%"
                  outerRadius="86%"
                  paddingAngle={2}
                  stroke="#0C0C0E"
                  strokeWidth={2}
                  isAnimationActive={true}
                >
                  {pieData.map((entry) => (
                    <Cell key={entry.id} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip content={<PieTooltip />} />
              </PieChart>
            </ResponsiveContainer>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
              <span className="text-[10px] text-zinc-500">Hoy</span>
              <span className="mono-num text-base font-semibold text-white leading-tight mt-0.5">
                {formatCompactARS(summary.totalARS)}
              </span>
              <span className="mono-num text-[10px] text-zinc-400 mt-0.5">
                {formatUSD(summary.totalUSD, { showDecimals: false })}
              </span>
            </div>
          </div>

          {/* Clean Breakdown Legend */}
          <div className="sm:col-span-6 space-y-2 max-h-[200px] overflow-y-auto pr-1">
            {pieData.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: entry.color }}
                  />
                  <span className="text-zinc-300 truncate">{entry.name}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="mono-num text-[11px] text-zinc-500">
                    {formatCompactARS(entry.valueARS)}
                  </span>
                  <span className="mono-num font-medium text-zinc-100 w-10 text-right">
                    {entry.pct.toFixed(0)}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* CHART 2: Días de tenencia (DPT) proporcional al promedio */}
      <div className="surface-card p-5 flex flex-col justify-between gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-base text-white leading-tight">
              Días de tenencia por activo (DPT)
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Proporcional frente al tiempo promedio de cartera (línea punteada)
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="mono-num rounded-full border border-[#262632] bg-[#131319] px-2.5 py-1 text-[11px] text-zinc-200">
              Prom. {weightedAvgDpt}d
            </span>
            {simpleAvgDpt !== weightedAvgDpt && (
              <span
                title="Promedio simple sin ponderar por capital"
                className="mono-num rounded-full border border-[#1E1E26] bg-[#09090C] px-2 py-1 text-[10px] text-zinc-500"
              >
                Simple {simpleAvgDpt}d
              </span>
            )}
          </div>
        </div>

        <div style={{ height: `${dptChartHeight}px` }} className="w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={dptData}
              layout="vertical"
              margin={{ top: 6, right: 16, left: 4, bottom: 4 }}
            >
              <XAxis
                type="number"
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${v}d`}
                tick={{
                  fill: '#71717a',
                  fontSize: 10,
                  fontFamily: 'var(--font-mono)',
                }}
              />
              <YAxis
                type="category"
                dataKey="ticker"
                axisLine={false}
                tickLine={false}
                width={66}
                tick={{
                  fill: '#d4d4d8',
                  fontSize: 11,
                  fontFamily: 'var(--font-mono)',
                }}
              />
              <Tooltip
                content={<DptTooltip avgDpt={weightedAvgDpt} />}
                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
              />
              {weightedAvgDpt > 0 && (
                <ReferenceLine
                  x={weightedAvgDpt}
                  stroke="#a1a1aa"
                  strokeDasharray="3 3"
                  strokeWidth={1.25}
                />
              )}
              <Bar
                dataKey="dpt"
                radius={[0, 6, 6, 0]}
                barSize={16}
                isAnimationActive={true}
              >
                {dptData.map((entry) => (
                  <Cell
                    key={entry.id}
                    fill={entry.color}
                    fillOpacity={entry.dpt >= weightedAvgDpt ? 0.92 : 0.62}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
