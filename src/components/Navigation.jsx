import {
  Activity,
  Brain,
  LayoutGrid,
  Settings,
  Target,
  Timer,
  Wallet,
} from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'home', label: 'Home', icon: LayoutGrid },
  { id: 'finanzas', label: 'Finanzas', icon: Wallet },
  { id: 'foco', label: 'Foco', icon: Target },
  { id: 'entreno', label: 'Entreno', icon: Activity },
  { id: 'mente', label: 'Mente', icon: Brain },
];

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
}) {
  const isSettingsActive = activeTab === 'ajustes';
  const pulseBadge = activePulseState
    ? PULSE_BADGE_STYLES[activePulseState] || PULSE_BADGE_STYLES.trabajo
    : null;

  return (
    <>
      {/* Desktop minimalist fixed sidebar (220px) */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 z-30 w-[220px] flex-col justify-between border-r border-[#1C1C20] bg-[#000000] px-3.5 py-5">
        <div className="space-y-6">
          {/* Brand */}
          <div className="flex items-center gap-2.5 px-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-black font-semibold text-sm tracking-tight">
              P
            </div>
            <div>
              <p className="font-title text-lg text-zinc-100 leading-none">
                Personal OS
              </p>
              <p className="text-[11px] text-zinc-500 mt-1 leading-none">
                Centro personal
              </p>
            </div>
          </div>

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
                  className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors cursor-pointer ${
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
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom sidebar: Live WorkPulse + Ajustes */}
        <div className="space-y-2 px-0.5">
          {pulseBadge && (
            <button
              type="button"
              onClick={() => onSelectTab('home')}
              className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors hover:opacity-90 cursor-pointer ${pulseBadge.cls}`}
            >
              <span className="flex items-center gap-2 text-xs">
                <Timer className="h-3.5 w-3.5 animate-pulse" />
                {pulseBadge.label}
              </span>
              <span className="mono-num text-xs font-medium">
                {formatElapsedShort(activePulseElapsed)}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onSelectTab('ajustes')}
            className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors cursor-pointer ${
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
            <span>Ajustes</span>
          </button>

          <div className="px-2.5 pt-1 text-[11px] text-zinc-600">
            Guardado local automático
          </div>
        </div>
      </aside>

      {/* Mobile Compact Top Bar (Brand + Discreet Ajustes button) */}
      <div className="md:hidden sticky top-0 z-30 flex items-center justify-between border-b border-[#141418] bg-[#000000]/90 px-4 py-2.5 backdrop-blur-xl">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-2"
        >
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-white text-black font-semibold text-xs">
            P
          </div>
          <span className="font-title text-lg text-zinc-100 leading-none">
            Personal OS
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
          {NAV_ITEMS.map((item) => {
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
