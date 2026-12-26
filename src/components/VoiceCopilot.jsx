import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Check,
  CheckSquare,
  Mic,
  MicOff,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  ACTIVITY_OPTIONS,
  EISENHOWER_QUADRANTS,
  FINANCE_CATEGORIES,
} from '../data/initialData.js';
import { parseVoiceCommand } from '../utils/voiceParser.js';

const MODULE_META = {
  finanzas: {
    label: 'Finanzas',
    icon: Wallet,
    badge: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
  },
  planning: {
    label: 'Planning',
    icon: CheckSquare,
    badge: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
  },
  entreno: {
    label: 'Entreno',
    icon: Activity,
    badge: 'border-violet-500/25 bg-violet-500/10 text-violet-300',
  },
};

const EXAMPLE_PHRASE =
  'gasté 15 mil en súper y mañana tengo parcial y hoy pesé 77,4 kg y entrené gym';

export default function VoiceCopilot({
  onConfirmItems,
  financeCategories = FINANCE_CATEGORIES,
  activityOptions = ACTIVITY_OPTIONS,
}) {
  const [open, setOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState('');
  const [cards, setCards] = useState([]);
  const recognitionRef = useRef(null);

  const SpeechRecognitionAPI =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setListening(false);
  };

  const handleToggleMic = () => {
    setSpeechError('');
    if (!SpeechRecognitionAPI) {
      setSpeechError(
        'Tu navegador no soporta dictado por voz. Podés escribir la frase abajo.'
      );
      return;
    }

    if (listening) {
      stopListening();
      return;
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.lang = 'es-AR';
      recognition.continuous = false;
      recognition.interimResults = true;

      recognition.onstart = () => {
        setListening(true);
      };

      recognition.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setInputText(transcript);
        const lastResult = event.results[event.results.length - 1];
        if (lastResult?.isFinal) {
          const parsed = parseVoiceCommand(transcript);
          setCards(parsed);
        }
      };

      recognition.onerror = (ev) => {
        setListening(false);
        if (ev.error === 'not-allowed') {
          setSpeechError(
            'Permiso de micrófono denegado. Habilitalo o usá el campo de texto.'
          );
        } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
          setSpeechError(
            'No se pudo escuchar el audio. Podés escribir la frase abajo.'
          );
        }
      };

      recognition.onend = () => {
        setListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setListening(false);
      setSpeechError('No se pudo iniciar el micrófono. Usá el campo de texto.');
    }
  };

  const handleAnalyze = (textToParse = inputText) => {
    const trimmed = textToParse.trim();
    if (!trimmed) return;
    setCards(parseVoiceCommand(trimmed));
  };

  const updateCard = (id, patch) => {
    setCards((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
    );
  };

  const toggleCardActivity = (cardId, activityId) => {
    setCards((prev) =>
      prev.map((c) => {
        if (c.id !== cardId) return c;
        const list = c.activities || [];
        return {
          ...c,
          activities: list.includes(activityId)
            ? list.filter((a) => a !== activityId)
            : [...list, activityId],
        };
      })
    );
  };

  const removeCard = (id) => {
    setCards((prev) => prev.filter((c) => c.id !== id));
  };

  const handleConfirmAll = () => {
    if (cards.length === 0) return;
    onConfirmItems(cards);
    setCards([]);
    setInputText('');
    setSpeechError('');
    stopListening();
    setOpen(false);
  };

  const handleClose = () => {
    stopListening();
    setOpen(false);
  };

  return (
    <>
      {/* Discreet Floating Action Button */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Abrir copiloto de voz"
        title="Copiloto de voz (es-AR)"
        className="fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-6 md:right-6 z-40 flex h-12 w-12 items-center justify-center rounded-full border border-[#2C2C36] bg-[#111115]/95 text-zinc-100 shadow-2xl shadow-black/70 backdrop-blur-md transition-all hover:scale-105 hover:border-white/50 hover:bg-white hover:text-black active:scale-95 cursor-pointer"
      >
        <Mic className="h-5 w-5" strokeWidth={1.9} />
      </button>

      {/* Voice Copilot Modal / Bottom Sheet */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
          onClick={handleClose}
        >
          <div
            className="w-full sm:max-w-xl max-h-[88dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-[#24242C] bg-[#0C0C0E] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#1A1A20] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#16161C] border border-[#262630] text-zinc-100">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-medium text-white">
                    Copiloto de voz
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Dictá o escribí acciones separadas por “y” (es-AR)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
                aria-label="Cerrar copiloto"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Mic + Text Input */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleToggleMic}
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-all cursor-pointer ${
                      listening
                        ? 'border-rose-500/50 bg-rose-500/15 text-rose-300 animate-pulse'
                        : 'border-[#282832] bg-[#141418] text-zinc-200 hover:border-zinc-500'
                    }`}
                    aria-label={listening ? 'Detener dictado' : 'Iniciar dictado'}
                  >
                    {listening ? (
                      <MicOff className="h-4.5 w-4.5" />
                    ) : (
                      <Mic className="h-4.5 w-4.5" />
                    )}
                  </button>

                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAnalyze();
                      }
                    }}
                    placeholder='Ej. "gasté 15 mil en súper y mañana tengo parcial"'
                    className="flex-1 rounded-xl border border-[#222228] bg-[#060608] px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-400"
                  />

                  <button
                    type="button"
                    onClick={() => handleAnalyze()}
                    className="shrink-0 rounded-xl bg-white px-3.5 py-2.5 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
                  >
                    Procesar
                  </button>
                </div>

                {listening && (
                  <p className="text-xs text-rose-300">
                    Escuchando en español (Argentina)... hablá con naturalidad.
                  </p>
                )}

                {speechError && (
                  <p className="text-xs text-amber-300">{speechError}</p>
                )}

                {/* Quick example chip */}
                {cards.length === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setInputText(EXAMPLE_PHRASE);
                      handleAnalyze(EXAMPLE_PHRASE);
                    }}
                    className="w-full text-left rounded-xl border border-dashed border-[#22222A] bg-[#08080A] px-3.5 py-2.5 text-xs text-zinc-400 hover:border-[#343440] hover:text-zinc-200 transition-colors cursor-pointer"
                  >
                    <span className="text-zinc-500">Probar ejemplo: </span>“
                    {EXAMPLE_PHRASE}”
                  </button>
                )}
              </div>

              {/* Parsed Editable Cards */}
              {cards.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-zinc-400">
                      Acciones detectadas ({cards.length})
                    </p>
                    <span className="text-[11px] text-zinc-500">
                      Podés editar antes de guardar
                    </span>
                  </div>

                  {cards.map((card) => {
                    const meta = MODULE_META[card.module] || MODULE_META.planning;
                    const Icon = meta.icon;

                    return (
                      <div
                        key={card.id}
                        className="rounded-2xl border border-[#22222A] bg-[#08080A] p-4 space-y-3"
                      >
                        {/* Card Header: Module Selector + Delete */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.badge}`}
                            >
                              <Icon className="h-3 w-3" />
                              {meta.label}
                            </span>

                            <select
                              value={card.module}
                              onChange={(e) =>
                                updateCard(card.id, { module: e.target.value })
                              }
                              aria-label="Cambiar módulo destino"
                              className="rounded-lg border border-[#22222A] bg-[#121216] px-2 py-1 text-[11px] text-zinc-300 outline-none cursor-pointer"
                            >
                              <option value="finanzas">Finanzas</option>
                              <option value="planning">Planning</option>
                              <option value="entreno">Entreno</option>
                            </select>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeCard(card.id)}
                            className="rounded-lg p-1 text-zinc-600 hover:text-rose-400 cursor-pointer"
                            aria-label="Quitar tarjeta"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {/* Module-specific editable fields */}
                        {card.module === 'finanzas' && (
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-6">
                            <input
                              type="text"
                              value={card.description}
                              onChange={(e) =>
                                updateCard(card.id, {
                                  description: e.target.value,
                                })
                              }
                              placeholder="Descripción"
                              className="sm:col-span-3 rounded-xl border border-[#1E1E24] bg-[#0E0E12] px-3 py-2 text-base sm:text-xs text-white outline-none focus:border-zinc-500"
                            />
                            <div className="sm:col-span-2 flex gap-1.5">
                              <input
                                type="number"
                                step="any"
                                inputMode="decimal"
                                value={card.amount}
                                onChange={(e) =>
                                  updateCard(card.id, {
                                    amount:
                                      Number.parseFloat(e.target.value) || 0,
                                  })
                                }
                                placeholder="Monto"
                                className="mono-num w-full rounded-xl border border-[#1E1E24] bg-[#0E0E12] px-2.5 py-2 text-base sm:text-xs text-white outline-none focus:border-zinc-500"
                              />
                              <select
                                value={card.currency}
                                onChange={(e) =>
                                  updateCard(card.id, {
                                    currency: e.target.value,
                                  })
                                }
                                className="rounded-xl border border-[#1E1E24] bg-[#0E0E12] px-2 py-2 text-xs text-zinc-200 outline-none"
                              >
                                <option value="ARS">ARS</option>
                                <option value="USD">USD</option>
                              </select>
                            </div>
                            <select
                              value={card.category}
                              onChange={(e) =>
                                updateCard(card.id, {
                                  category: e.target.value,
                                })
                              }
                              className="sm:col-span-1 rounded-xl border border-[#1E1E24] bg-[#0E0E12] px-2 py-2 text-xs text-zinc-200 outline-none"
                            >
                              {Object.values(financeCategories).map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                  {cat.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        {card.module === 'planning' && (
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <input
                              type="text"
                              value={card.taskText}
                              onChange={(e) =>
                                updateCard(card.id, {
                                  taskText: e.target.value,
                                })
                              }
                              placeholder="Tarea"
                              className="sm:col-span-2 rounded-xl border border-[#1E1E24] bg-[#0E0E12] px-3 py-2 text-base sm:text-xs text-white outline-none focus:border-zinc-500"
                            />
                            <select
                              value={card.quadrant}
                              onChange={(e) =>
                                updateCard(card.id, {
                                  quadrant: e.target.value,
                                })
                              }
                              className="rounded-xl border border-[#1E1E24] bg-[#0E0E12] px-2.5 py-2 text-xs text-zinc-200 outline-none"
                            >
                              {EISENHOWER_QUADRANTS.map((q) => (
                                <option key={q.id} value={q.id}>
                                  {q.title}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        {card.module === 'entreno' && (
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="relative w-32">
                                <input
                                  type="number"
                                  step="0.1"
                                  inputMode="decimal"
                                  placeholder="Peso"
                                  value={card.weight}
                                  onChange={(e) =>
                                    updateCard(card.id, {
                                      weight: e.target.value,
                                    })
                                  }
                                  className="mono-num w-full rounded-xl border border-[#1E1E24] bg-[#0E0E12] pl-3 pr-8 py-1.5 text-base sm:text-xs text-white outline-none focus:border-zinc-500"
                                />
                                <span className="mono-num absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-zinc-500">
                                  kg
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  updateCard(card.id, {
                                    macrosHit: !card.macrosHit,
                                  })
                                }
                                className={`rounded-xl border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                                  card.macrosHit
                                    ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                                    : 'border-[#222228] bg-[#121216] text-zinc-400'
                                }`}
                              >
                                Macros: {card.macrosHit ? 'Cumplidos' : 'No'}
                              </button>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {activityOptions.map((opt) => {
                                const selected = (
                                  card.activities || []
                                ).includes(opt.id);
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() =>
                                      toggleCardActivity(card.id, opt.id)
                                    }
                                    className={`rounded-lg border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                                      selected
                                        ? opt.accent
                                        : 'border-[#222228] bg-[#121216] text-zinc-500'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            {cards.length > 0 && (
              <div className="border-t border-[#1A1A20] px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5 flex items-center justify-end gap-2.5 bg-[#0A0A0C]">
                <button
                  type="button"
                  onClick={() => setCards([])}
                  className="rounded-xl border border-[#24242A] px-3.5 py-2 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  Limpiar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmAll}
                  className="flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                  <span>Confirmar y guardar ({cards.length})</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
