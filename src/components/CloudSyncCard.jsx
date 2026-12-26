import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  Smartphone,
  Unlink,
} from 'lucide-react';
import {
  buildPairingCode,
  parsePairingCode,
} from '../utils/cloudSync.js';
import { formatTimeHHMM } from '../utils/marketData.js';

export default function CloudSyncCard({
  config,
  setConfig,
  syncState,
  onConnectAndSync,
  onSyncNow,
  onForcePush,
  onForcePull,
  onDisconnect,
  onPairWithCode,
  onNotify,
}) {
  const [showToken, setShowToken] = useState(false);
  const [pairingInput, setPairingInput] = useState('');
  const [pairingError, setPairingError] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [showPairInput, setShowPairInput] = useState(false);

  const isConnected = Boolean(config?.enabled && config?.token && config?.repo);
  const isSyncing = syncState?.status === 'syncing';
  const hasConflict = syncState?.status === 'conflict';

  const handleCopyPairingCode = async () => {
    try {
      const code = buildPairingCode(config);
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const ta = document.createElement('textarea');
        ta.value = code;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedCode(true);
      onNotify?.(
        'Código de enlace copiado. Pegalo en Opus desde tu celular para vincularlo en 1 toque.'
      );
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      onNotify?.('No se pudo copiar al portapapeles.', 'error');
    }
  };

  const handleSubmitPairingCode = async (e) => {
    e.preventDefault();
    setPairingError('');
    try {
      const parsed = parsePairingCode(pairingInput);
      await onPairWithCode(parsed);
      setPairingInput('');
      setShowPairInput(false);
      onNotify?.('Dispositivo vinculado y sincronizado con tu nube privada.');
    } catch (err) {
      setPairingError(err?.message || 'Código inválido.');
    }
  };

  return (
    <section className="surface-card p-5 space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg text-white leading-tight">
            Sincronización en la nube (PC ↔ Celular)
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Sincroniza automáticamente todos tus módulos (Finanzas, Home,
            WorkPulse, Hábitos, Entreno, Exámenes, Proyectos, Radar y Archivo)
            usando tu repositorio privado de GitHub
          </p>
        </div>

        {isConnected && (
          <span
            className={`inline-flex items-center gap-1.5 self-start shrink-0 rounded-full border px-2.5 py-1 text-[11px] ${
              hasConflict
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                : syncState?.status === 'error'
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            {isSyncing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : hasConflict ? (
              <AlertTriangle className="h-3.5 w-3.5" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            <span>
              {isSyncing
                ? 'Sincronizando...'
                : hasConflict
                ? 'Elegí versión'
                : syncState?.lastSyncedAt
                ? `Activo · ${formatTimeHHMM(syncState.lastSyncedAt)}`
                : 'Conectado'}
            </span>
          </span>
        )}
      </div>

      {/* Quick Mobile Pairing Banner (paste code from PC) */}
      {!isConnected && (
        <div className="rounded-xl border border-[#22222C] bg-[#08080B] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-zinc-300">
              <Smartphone className="h-4 w-4 text-sky-400 shrink-0" />
              <span>¿Ya lo conectaste en la PC? Vinculá el celular en 1 toque</span>
            </div>
            <button
              type="button"
              onClick={() => setShowPairInput((v) => !v)}
              className="rounded-lg border border-[#2A2A36] bg-[#14141A] px-2.5 py-1 text-xs text-zinc-200 hover:border-zinc-500 hover:text-white cursor-pointer"
            >
              {showPairInput ? 'Cerrar' : 'Pegar código de enlace'}
            </button>
          </div>

          {showPairInput && (
            <form onSubmit={handleSubmitPairingCode} className="space-y-2 pt-1">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={pairingInput}
                  onChange={(e) => setPairingInput(e.target.value)}
                  placeholder="OPUS-SYNC:eyJ2Ijox..."
                  className="mono-num flex-1 rounded-xl border border-[#262632] bg-[#0C0C10] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-400"
                />
                <button
                  type="submit"
                  disabled={isSyncing}
                  className="rounded-xl bg-white px-3.5 py-2 text-xs font-medium text-black hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  Vincular
                </button>
              </div>
              {pairingError && (
                <p className="text-[11px] text-rose-300">{pairingError}</p>
              )}
            </form>
          )}
        </div>
      )}

      {/* Conflict Resolution Banner (never silently overwrites!) */}
      {hasConflict && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-2.5">
          <p className="text-xs text-amber-200 leading-relaxed">
            Se detectaron cambios recientes tanto en este dispositivo como en la
            nube ({syncState?.conflict?.remoteSnapshot?.deviceLabel || 'otro dispositivo'}).
            Elegí qué versión querés conservar:
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isSyncing}
              onClick={onForcePull}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
            >
              <CloudDownload className="h-3.5 w-3.5" />
              <span>Usar versión de la nube</span>
            </button>
            <button
              type="button"
              disabled={isSyncing}
              onClick={onForcePush}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-black/30 px-3 py-1.5 text-xs text-amber-100 hover:bg-black/50 cursor-pointer"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              <span>Subir versión de este dispositivo</span>
            </button>
          </div>
        </div>
      )}

      {/* Config Fields */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="sm:col-span-6 space-y-1">
          <label className="block text-xs text-zinc-400">
            Repositorio privado (usuario/repo)
          </label>
          <input
            type="text"
            value={config?.repo || ''}
            onChange={(e) =>
              setConfig((p) => ({ ...p, repo: e.target.value }))
            }
            placeholder="valenllanos0607-dev/opus-sync"
            className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
          />
        </div>

        <div className="sm:col-span-3 space-y-1">
          <label className="block text-xs text-zinc-400">Rama</label>
          <input
            type="text"
            value={config?.branch || 'main'}
            onChange={(e) =>
              setConfig((p) => ({ ...p, branch: e.target.value }))
            }
            placeholder="main"
            className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white outline-none focus:border-zinc-500"
          />
        </div>

        <div className="sm:col-span-3 space-y-1">
          <label className="block text-xs text-zinc-400">Archivo</label>
          <input
            type="text"
            value={config?.filePath || 'opus-data.json'}
            onChange={(e) =>
              setConfig((p) => ({ ...p, filePath: e.target.value }))
            }
            placeholder="opus-data.json"
            className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white outline-none focus:border-zinc-500"
          />
        </div>

        <div className="sm:col-span-12 space-y-1">
          <label className="block text-xs text-zinc-400">
            Personal Access Token de GitHub (Contents: Read &amp; write en{' '}
            <span className="mono-num text-zinc-300">
              {config?.repo || 'opus-sync'}
            </span>
            )
          </label>
          <div className="relative">
            <input
              type={showToken ? 'text' : 'password'}
              value={config?.token || ''}
              onChange={(e) =>
                setConfig((p) => ({ ...p, token: e.target.value }))
              }
              placeholder="github_pat_..."
              className="mono-num w-full rounded-xl border border-[#222228] bg-[#060608] pl-3 pr-10 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
            />
            <button
              type="button"
              onClick={() => setShowToken((v) => !v)}
              aria-label="Mostrar u ocultar token"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200 cursor-pointer"
            >
              {showToken ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
          <p className="text-[11px] text-zinc-500">
            El token queda guardado solo en tu dispositivo (nunca se sube dentro
            de <span className="mono-num">opus-data.json</span>).
          </p>
        </div>
      </div>

      {/* Auto-sync toggle */}
      <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
        <input
          type="checkbox"
          checked={config?.autoSync !== false}
          onChange={(e) =>
            setConfig((p) => ({ ...p, autoSync: e.target.checked }))
          }
          className="accent-white rounded"
        />
        <span>
          Sincronizar automáticamente al abrir la app y segundos después de cada
          cambio
        </span>
      </label>

      {/* Error / Status message */}
      {syncState?.error && (
        <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
          {syncState.error}
        </div>
      )}
      {!syncState?.error && syncState?.lastMessage && (
        <p className="text-xs text-emerald-300/90">{syncState.lastMessage}</p>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {!isConnected ? (
          <button
            type="button"
            disabled={isSyncing}
            onClick={onConnectAndSync}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-medium text-black hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {isSyncing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Cloud className="h-3.5 w-3.5" />
            )}
            <span>
              {isSyncing ? 'Conectando...' : 'Conectar y sincronizar'}
            </span>
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={isSyncing}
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
              onClick={handleCopyPairingCode}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2 text-xs text-sky-200 hover:bg-sky-500/15 cursor-pointer"
            >
              {copiedCode ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Código copiado</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copiar código para celular</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isSyncing}
              onClick={onForcePush}
              title="Subir datos actuales de este dispositivo a la nube"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#24242E] bg-[#121216] px-3 py-2 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              <span>Subir</span>
            </button>

            <button
              type="button"
              disabled={isSyncing}
              onClick={onForcePull}
              title="Descargar última versión desde la nube"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#24242E] bg-[#121216] px-3 py-2 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
            >
              <CloudDownload className="h-3.5 w-3.5" />
              <span>Bajar</span>
            </button>

            <button
              type="button"
              onClick={onDisconnect}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#24242E] bg-transparent px-3 py-2 text-xs text-zinc-500 hover:border-rose-500/30 hover:text-rose-300 cursor-pointer"
            >
              <Unlink className="h-3.5 w-3.5" />
              <span>Desconectar</span>
            </button>
          </>
        )}
      </div>
    </section>
  );
}
