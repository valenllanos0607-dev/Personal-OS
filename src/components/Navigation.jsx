import {
  Activity,
  Brain,
  CalendarDays,
  Cloud,
  CloudOff,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Settings,
  Target,
  Timer,
  Wallet,
} from 'lucide-react';
import { formatTimeHHMM } from '../utils/marketData.js';

export const NAV_ITEMS = [
  { id: 'home', label: 'Home', icon: LayoutGrid },
  { id: 'finanzas', label: 'Finanzas', icon: Wallet },
  { id: 'foco', label: 'Foco', icon: Target },
  { id: 'calendario', label: 'Calendario', icon: CalendarDays },
  { id: 'entreno', label: 'Entreno', icon: Activity },
  { id: 'mente', label: 'Mente', icon: Brain },
];

const MOBILE_BOTTOM_NAV_ITEMS = NAV_ITEMS.filter(
  (item) => item.id !== 'calendario'
);

function formatElapsedShort(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const PULSE_BADGE_STYLES = {
  trabajo: {
    label: 'Trabajando',
    cls: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
  },
  distraccion: {
    label: 'Distracción',
    cls: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
  },
  descanso: {
    label: 'Descanso',
    cls: 'border-indigo-500/25 bg-indigo-500/10 text-indigo-300',
  },
};

export default function Navigation({
  activeTab,
  onSelectTab,
  activePulseState = null,
  activePulseElapsed = 0,
  collapsed = false,
  onToggleCollapse,
  cloudSync = null,
  onCloudSyncClick,
}) {
  const isSettingsActive = activeTab === 'ajustes';
  const isCalendarActive = activeTab === 'calendario';
  const pulseBadge = activePulseState
    ? PULSE_BADGE_STYLES[activePulseState] || PULSE_BADGE_STYLES.trabajo
    : null;

  const isCloudEnabled = Boolean(cloudSync?.enabled);
  const isCloudOffline = cloudSync?.isOnline === false;
  const isCloudSyncing = cloudSync?.status === 'syncing';
  const isCloudAlert =
    cloudSync?.status === 'error' || cloudSync?.status === 'conflict';
  const isCloudPending = cloudSync?.status === 'pending';

  const statusLabel = !isCloudEnabled || isCloudOffline
    ? 'Modo local / Offline'
    : isCloudSyncing || isCloudPending
    ? 'Sincronizando...'
    : isCloudAlert
    ? 'Error de sync'
    : 'Sincronizado';

  const cloudTitle = !isCloudEnabled
    ? 'Modo local / Offline · Tocá para conectar Supabase'
    : isCloudOffline
    ? 'Sin conexión · Guardando en caché local'
    : isCloudSyncing || isCloudPending
    ? 'Sincronizando cambios con la nube...'
    : isCloudAlert
    ? cloudSync?.error || 'Revisar sincronización'
    : cloudSync?.lastSyncedAt
    ? `Sincronizado ${formatTimeHHMM(cloudSync.lastSyncedAt)} · Tocá para actualizar`
    : 'Sincronizado · Tocá para actualizar';

  return (
    <>
      {/* Desktop minimalist fixed sidebar (collapsible 220px <-> 68px) */}
      <aside
        className={`hidden md:flex fixed inset-y-0 left-0 z-30 flex-col justify-between border-r border-[#1C1C20] bg-[#000000] py-5 transition-[width] duration-200 ${
          collapsed ? 'w-[68px] px-2.5' : 'w-[220px] px-3.5'
        }`}
      >
        <div className="space-y-6">
          {/* Brand + Minimize/Expand Toggle */}
          {collapsed ? (
            <div className="flex flex-col items-center gap-2.5">
              <button
                type="button"
                onClick={() => onSelectTab('home')}
                title="Opus"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-black font-title text-lg leading-none pr-0.5 hover:opacity-90 transition-opacity cursor-pointer"
              >
                O
              </button>
              {onToggleCollapse && (
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  title="Expandir barra lateral"
                  aria-label="Expandir barra lateral"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-[#121216] hover:text-zinc-200 transition-colors cursor-pointer"
                >
                  <PanelLeftOpen className="h-4 w-4" strokeWidth={1.75} />
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 pl-2.5 pr-1">
              <button
                type="button"
                onClick={() => onSelectTab('home')}
                className="flex items-center gap-2.5 cursor-pointer"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-black font-title text-lg leading-none pr-0.5">
                  O
                </div>
                <p className="font-title text-xl text-zinc-100 leading-none">
                  Opus
                </p>
              </button>
              {onToggleCollapse && (
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  title="Minimizar barra lateral"
                  aria-label="Minimizar barra lateral"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 hover:bg-[#121216] hover:text-zinc-200 transition-colors cursor-pointer"
                >
                  <PanelLeftClose className="h-4 w-4" strokeWidth={1.75} />
                </button>
              )}
            </div>
          )}

          {/* Nav Links */}
          <nav className="space-y-1" aria-label="Navegación principal">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  title={collapsed ? item.label : undefined}
                  aria-label={item.label}
                  className={`w-full flex items-center rounded-xl text-sm transition-colors cursor-pointer ${
                    collapsed
                      ? 'justify-center p-2.5'
                      : 'gap-3 px-3 py-2.5'
                  } ${
                    isActive
                      ? 'bg-[#141418] text-white font-medium border border-[#24242A]'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#0C0C0E] border border-transparent'
                  }`}
                >
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 ${
                      isActive ? 'text-white' : 'text-zinc-500'
                    }`}
                    strokeWidth={isActive ? 2 : 1.75}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom sidebar: Live WorkPulse + Cloud Sync + Ajustes */}
        <div className="space-y-2 px-0.5">
          {pulseBadge && (
            <button
              type="button"
              onClick={() => onSelectTab('home')}
              title={`${pulseBadge.label} · ${formatElapsedShort(activePulseElapsed)}`}
              className={`w-full flex items-center rounded-xl border transition-colors hover:opacity-90 cursor-pointer ${
                collapsed
                  ? 'justify-center p-2.5'
                  : 'justify-between px-3 py-2 text-left'
              } ${pulseBadge.cls}`}
            >
              <span className="flex items-center gap-2 text-xs">
                <Timer className="h-3.5 w-3.5 shrink-0 animate-pulse" />
                {!collapsed && pulseBadge.label}
              </span>
              {!collapsed && (
                <span className="mono-num text-xs font-medium">
                  {formatElapsedShort(activePulseElapsed)}
                </span>
              )}
            </button>
          )}

          {onCloudSyncClick && (
            <button
              type="button"
              onClick={onCloudSyncClick}
              title={cloudTitle}
              aria-label={cloudTitle}
              className={`w-full flex items-center rounded-xl border text-xs transition-colors cursor-pointer ${
                collapsed
                  ? 'justify-center p-2.5'
                  : 'justify-between px-3 py-2'
              } ${
                isCloudAlert
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                  : isCloudEnabled
                  ? isCloudPending
                    ? 'border-amber-500/25 bg-amber-500/10 text-amber-300'
                    : 'border-[#1E1E26] bg-[#0B0B0E] text-zinc-300 hover:border-zinc-600 hover:text-white'
                  : 'border-transparent bg-transparent text-zinc-500 hover:bg-[#0C0C0E] hover:text-zinc-300'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                {isCloudSyncing ? (
                  <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-400" />
                ) : isCloudEnabled ? (
                  <Cloud
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isCloudAlert
                        ? 'text-rose-400'
                        : isCloudPending
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                    }`}
                  />
                ) : (
                  <CloudOff className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                )}
                {!collapsed && (
                  <span className="truncate">{statusLabel}</span>
                )}
              </span>
              {!collapsed &&
                isCloudEnabled &&
                !isCloudOffline &&
                cloudSync?.lastSyncedAt &&
                !isCloudSyncing &&
                !isCloudPending &&
                !isCloudAlert && (
                  <span className="mono-num text-[10px] text-zinc-500 shrink-0">
                    {formatTimeHHMM(cloudSync.lastSyncedAt)}
                  </span>
                )}
            </button>
          )}

          <button
            type="button"
            onClick={() => onSelectTab('ajustes')}
            title={collapsed ? 'Ajustes' : undefined}
            aria-label="Ajustes"
            className={`w-full flex items-center rounded-xl text-sm transition-colors cursor-pointer ${
              collapsed ? 'justify-center p-2.5' : 'gap-3 px-3 py-2.5'
            } ${
              isSettingsActive
                ? 'bg-[#141418] text-white font-medium border border-[#24242A]'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#0C0C0E] border border-transparent'
            }`}
          >
            <Settings
              className={`h-[18px] w-[18px] shrink-0 ${
                isSettingsActive ? 'text-white' : 'text-zinc-500'
              }`}
              strokeWidth={isSettingsActive ? 2 : 1.75}
            />
            {!collapsed && <span>Ajustes</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Compact Top Bar (Brand + Discreet Ajustes button) */}
      <div className="md:hidden sticky top-0 z-30 flex items-center justify-between border-b border-[#141418] bg-[#000000]/90 px-4 py-2.5 backdrop-blur-xl">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-2"
        >
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-white text-black font-title text-base leading-none pr-0.5">
            O
          </div>
          <span className="font-title text-lg text-zinc-100 leading-none">
            Opus
          </span>
        </button>

        <div className="flex items-center gap-2">
          {pulseBadge && (
            <button
              type="button"
              onClick={() => onSelectTab('home')}
              className={`mono-num flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] ${pulseBadge.cls}`}
            >
              <Timer className="h-3 w-3 animate-pulse" />
              {formatElapsedShort(activePulseElapsed)}
            </button>
          )}
          {onCloudSyncClick && (
            <button
              type="button"
              onClick={onCloudSyncClick}
              title={cloudTitle}
              aria-label={cloudTitle}
              className={`flex h-8 w-8 items-center justify-center rounded-xl border transition-colors ${
                isCloudAlert
                  ? 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                  : isCloudEnabled
                  ? isCloudPending
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                    : 'border-[#1E1E24] bg-[#0C0C0E] text-emerald-400'
                  : 'border-[#1E1E24] bg-[#0C0C0E] text-zinc-500'
              }`}
            >
              {isCloudSyncing ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : isCloudEnabled ? (
                <Cloud className="h-3.5 w-3.5" />
              ) : (
                <CloudOff className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onSelectTab(isCalendarActive ? 'home' : 'calendario')
            }
            aria-label="Abrir calendario"
            title="Calendario (Google / Notion)"
            className={`flex h-8 w-8 items-center justify-center rounded-xl border transition-colors ${
              isCalendarActive
                ? 'border-white/40 bg-white text-black'
                : 'border-[#1E1E24] bg-[#0C0C0E] text-zinc-300'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              onSelectTab(isSettingsActive ? 'home' : 'ajustes')
            }
            aria-label="Abrir ajustes"
            className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition-colors ${
              isSettingsActive
                ? 'border-white/40 bg-white text-black font-medium'
                : 'border-[#1E1E24] bg-[#0C0C0E] text-zinc-300'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Ajustes</span>
          </button>
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar (5 tabs) */}
      <nav
        aria-label="Navegación móvil"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#1C1C20] bg-[#08080A]/92 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-16 px-1">
          {MOBILE_BOTTOM_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 transition-colors ${
                  isActive ? 'text-white' : 'text-zinc-500 active:text-zinc-300'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 h-[2px] w-7 rounded-full bg-white" />
                )}
                <Icon
                  className="h-5 w-5"
                  strokeWidth={isActive ? 2.1 : 1.75}
                />
                <span className="text-[11px] leading-none font-medium">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
