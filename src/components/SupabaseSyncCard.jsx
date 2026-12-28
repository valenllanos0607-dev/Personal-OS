import { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase.js';
import { formatTimeHHMM } from '../utils/marketData.js';

function translateAuthError(message = '') {
  const m = String(message).toLowerCase();
  if (m.includes('invalid login credentials')) {
    return 'Email o contraseña incorrectos.';
  }
  if (m.includes('email not confirmed')) {
    return 'Confirmá tu email desde el correo que te envió Supabase antes de iniciar sesión.';
  }
  if (m.includes('already registered')) {
    return 'Ese email ya tiene una cuenta. Probá iniciar sesión.';
  }
  if (m.includes('password should be at least')) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (m.includes('rate limit')) {
    return 'Demasiados intentos seguidos. Esperá un minuto y volvé a probar.';
  }
  return message || 'No se pudo completar la autenticación.';
}

export default function SupabaseSyncCard({
  user,
  syncState,
  onSyncNow,
  onForcePush,
  onForcePull,
  onSignOut,
  onNotify,
}) {
  const [authTab, setAuthTab] = useState('password'); // 'password' | 'magic'
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authMessage, setAuthMessage] = useState(null);

  const isSyncing = syncState?.status === 'syncing';
  const isOffline = syncState?.isOnline === false;

  const handlePasswordAuth = async (e) => {
    e.preventDefault();
    if (!supabase) return;
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) return;

    setAuthLoading(true);
    setAuthMessage(null);
    try {
      if (isSignUp) {
        const redirectTo = `${window.location.origin}${window.location.pathname}`;
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { emailRedirectTo: redirectTo },
        });
        if (error) throw error;
        if (data?.session) {
          setAuthMessage({
            type: 'success',
            text: 'Cuenta creada e iniciada. Sincronizando datos...',
          });
          onNotify?.('Sesión iniciada en Supabase.');
        } else {
          setAuthMessage({
            type: 'success',
            text: 'Te enviamos un correo de confirmación. Confirmalo y volvé a iniciar sesión.',
          });
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
        setAuthMessage({
          type: 'success',
          text: 'Sesión iniciada. Sincronizando tus datos...',
        });
        onNotify?.('Conectado a Supabase.');
      }
      setPassword('');
    } catch (err) {
      setAuthMessage({
        type: 'error',
        text: translateAuthError(err?.message),
      });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleMagicLink = async (e) => {
    e.preventDefault();
    if (!supabase) return;
    const cleanEmail = email.trim();
    if (!cleanEmail) return;

    setAuthLoading(true);
    setAuthMessage(null);
    try {
      const redirectTo = `${window.location.origin}${window.location.pathname}`;
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: { emailRedirectTo: redirectTo },
      });
      if (error) throw error;
      setAuthMessage({
        type: 'success',
        text: `Enviamos un Magic Link a ${cleanEmail}. Abrilo desde este dispositivo para entrar.`,
      });
    } catch (err) {
      setAuthMessage({
        type: 'error',
        text: translateAuthError(err?.message),
      });
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <section className="surface-card p-5 space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg text-white leading-tight">
              Nube y Sincronización
            </h2>
            <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
              Supabase
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-0.5">
            Offline-first con caché local instantáneo y sincronización automática
            PC ↔ Celular
          </p>
        </div>

        {/* Live status badge */}
        <span
          className={`inline-flex items-center gap-1.5 self-start shrink-0 rounded-full border px-2.5 py-1 text-[11px] ${
            !isSupabaseConfigured || !user
              ? 'border-[#262630] bg-[#121216] text-zinc-400'
              : isOffline
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              : syncState?.status === 'error'
              ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
              : isSyncing
              ? 'border-sky-500/30 bg-sky-500/10 text-sky-300'
              : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
          }`}
        >
          {isSyncing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : !isSupabaseConfigured || !user ? (
            <CloudOff className="h-3.5 w-3.5" />
          ) : isOffline ? (
            <WifiOff className="h-3.5 w-3.5" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" />
          )}
          <span>
            {!isSupabaseConfigured || !user
              ? 'Modo local / Offline'
              : isOffline
              ? 'Sin conexión (caché local)'
              : isSyncing
              ? 'Sincronizando...'
              : syncState?.status === 'error'
              ? 'Error de sync'
              : syncState?.lastSyncedAt
              ? `Sincronizado · ${formatTimeHHMM(syncState.lastSyncedAt)}`
              : 'Sincronizado'}
          </span>
        </span>
      </div>

      {/* Case 1: Env vars not configured yet -> 100% graceful local mode */}
      {!isSupabaseConfigured && (
        <div className="rounded-xl border border-[#22222C] bg-[#08080B] p-4 space-y-2 text-xs text-zinc-400 leading-relaxed">
          <p className="text-zinc-200 font-medium flex items-center gap-2">
            <Cloud className="h-4 w-4 text-zinc-400 shrink-0" />
            <span>Supabase todavía no está configurado en este entorno</span>
          </p>
          <p>
            Opus funciona 100% en modo local usando{' '}
            <span className="mono-num text-zinc-300">localStorage</span> sin
            errores. Cuando agregues{' '}
            <span className="mono-num text-zinc-200">VITE_SUPABASE_URL</span> y{' '}
            <span className="mono-num text-zinc-200">
              VITE_SUPABASE_ANON_KEY
            </span>{' '}
            en <span className="mono-num text-zinc-300">.env</span> o en los{' '}
            <span className="text-zinc-200">Secrets de GitHub Actions</span>, acá
            va a aparecer el inicio de sesión automáticamente.
          </p>
        </div>
      )}

      {/* Case 2: Configured, not signed in -> Email/Password or Magic Link */}
      {isSupabaseConfigured && !user && (
        <div className="space-y-3.5 rounded-2xl border border-[#1E1E26] bg-[#08080A] p-4">
          <div className="inline-flex items-center rounded-xl border border-[#1E1E26] bg-[#0C0C0E] p-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setAuthTab('password');
                setAuthMessage(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                authTab === 'password'
                  ? 'bg-[#1C1C24] text-white font-medium'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>Email y contraseña</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab('magic');
                setAuthMessage(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                authTab === 'magic'
                  ? 'bg-[#1C1C24] text-white font-medium'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Magic Link</span>
            </button>
          </div>

          {authTab === 'password' ? (
            <form onSubmit={handlePasswordAuth} className="space-y-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="tu@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="rounded-xl border border-[#22222A] bg-[#0C0C10] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  placeholder="Contraseña (mín. 6 caracteres)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="rounded-xl border border-[#22222A] bg-[#0C0C10] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsSignUp((v) => !v);
                    setAuthMessage(null);
                  }}
                  className="text-xs text-zinc-400 hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  {isSignUp
                    ? '¿Ya tenés cuenta? Iniciar sesión'
                    : '¿Primera vez? Crear cuenta gratis'}
                </button>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-medium text-black hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {authLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{isSignUp ? 'Crear cuenta' : 'Iniciar sesión'}</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleMagicLink} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="tu@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-[#22222A] bg-[#0C0C10] pl-9 pr-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-medium text-black hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {authLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Enviar Magic Link</span>
              </button>
            </form>
          )}

          {authMessage && (
            <p
              className={`text-xs ${
                authMessage.type === 'error'
                  ? 'text-rose-300'
                  : 'text-emerald-300'
              }`}
            >
              {authMessage.text}
            </p>
          )}
        </div>
      )}

      {/* Case 3: Signed in -> Live Sync Controls */}
      {isSupabaseConfigured && user && (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E1E26] bg-[#08080A] px-3.5 py-2.5 text-xs">
            <div className="min-w-0">
              <p className="text-[11px] text-zinc-500">Cuenta conectada</p>
              <p className="mono-num text-zinc-100 font-medium truncate">
                {user.email}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-zinc-500">Tabla</p>
              <p className="mono-num text-zinc-300">opus_store (RLS)</p>
            </div>
          </div>

          {syncState?.error && (
            <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {syncState.error}
            </div>
          )}
          {!syncState?.error && syncState?.lastMessage && (
            <p className="text-xs text-emerald-300/90">
              {syncState.lastMessage}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isSyncing || isOffline}
              onClick={onSyncNow}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-medium text-black hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
              />
              <span>Sincronizar ahora</span>
            </button>

            <button
              type="button"
              disabled={isSyncing || isOffline}
              onClick={onForcePush}
              title="Subir todos los datos locales de este dispositivo a Supabase"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#24242E] bg-[#121216] px-3 py-2 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white disabled:opacity-50 cursor-pointer"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              <span>Subir todo</span>
            </button>

            <button
              type="button"
              disabled={isSyncing || isOffline}
              onClick={onForcePull}
              title="Bajar todos los datos desde Supabase"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#24242E] bg-[#121216] px-3 py-2 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white disabled:opacity-50 cursor-pointer"
            >
              <CloudDownload className="h-3.5 w-3.5" />
              <span>Bajar todo</span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#24242E] bg-transparent px-3 py-2 text-xs text-zinc-500 hover:border-rose-500/30 hover:text-rose-300 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
