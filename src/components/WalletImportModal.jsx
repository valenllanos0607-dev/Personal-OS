import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ClipboardPaste,
  FileSpreadsheet,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  WALLET_OPTIONS,
  buildSampleWalletStatementXLSX,
  deduplicateTransactions,
  parseReceiptOCRText,
  parseWalletReceiptText,
  parseWalletStatementFile,
  parseWalletStatementWorkbook,
} from '../utils/walletParser.js';
import { extractTextFromReceiptImage } from '../utils/receiptOcr.js';
import { formatARS } from '../utils/storage.js';

export default function WalletImportModal({
  open,
  onClose,
  categories,
  paymentMethods = WALLET_OPTIONS,
  existingTransactions,
  onConfirmTransactions,
  initialSharedText = '',
  onConsumeSharedText,
  initialSharedImage = null,
  onConsumeSharedImage,
}) {
  const [mode, setMode] = useState('paste'); // 'paste' | 'file'
  const [pasteText, setPasteText] = useState('');
  const [candidates, setCandidates] = useState([]);
  const [statusMessage, setStatusMessage] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  // Screenshot OCR state
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatusLabel, setOcrStatusLabel] = useState('');
  const [previewUrl, setPreviewUrl] = useState(null);

  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleAnalyzePaste = (text = pasteText) => {
    const parsed = parseWalletReceiptText(text, categories);
    if (parsed.length === 0) {
      setCandidates([]);
      setStatusMessage({
        type: 'error',
        text: 'No se encontró ningún monto válido. Ej: "Pagaste $14.500 en Carrefour con Mercado Pago".',
      });
      return;
    }
    const { fresh, skippedDuplicates } = deduplicateTransactions(
      existingTransactions,
      parsed
    );
    setCandidates(fresh.length > 0 ? fresh : parsed);
    setStatusMessage({
      type: 'success',
      text:
        skippedDuplicates > 0
          ? `${fresh.length} movimiento(s) detectados · ${skippedDuplicates} posible(s) duplicado(s) omitido(s).`
          : `${parsed.length} movimiento(s) detectados. Editá si hace falta y confirmá en 1 toque.`,
    });
  };

  const handleProcessScreenshot = async (imageFile, fromShare = false) => {
    if (!imageFile) return;
    setMode('paste');
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const nextPreview = URL.createObjectURL(imageFile);
    setPreviewUrl(nextPreview);

    setOcrLoading(true);
    setOcrProgress(5);
    setOcrStatusLabel('Preparando captura...');
    setStatusMessage(null);

    try {
      const extractedText = await extractTextFromReceiptImage(
        imageFile,
        (pct, label) => {
          setOcrProgress(pct);
          setOcrStatusLabel(label);
        }
      );

      setPasteText(extractedText);

      if (!extractedText) {
        setCandidates([]);
        setStatusMessage({
          type: 'error',
          text: 'No se pudo leer texto claro en la captura. Probá recortar cerca del monto o pegar el texto manualmente.',
        });
        return;
      }

      const parsed = parseReceiptOCRText(extractedText, categories);
      if (parsed.length === 0) {
        setCandidates([]);
        setStatusMessage({
          type: 'error',
          text: 'Leí la captura pero no detecté un monto claro. Podés corregir el texto arriba y tocar "Detectar gasto".',
        });
        return;
      }

      const { fresh, skippedDuplicates } = deduplicateTransactions(
        existingTransactions,
        parsed
      );
      setCandidates(fresh.length > 0 ? fresh : parsed);
      setStatusMessage({
        type: 'success',
        text: `${fromShare ? 'Captura recibida al compartir: ' : 'Captura procesada: '}${
          parsed.length
        } movimiento(s) detectados${
          skippedDuplicates > 0 ? ` (${skippedDuplicates} posible duplicado)` : ''
        }. Revisá los campos y confirmá en 1 toque.`,
      });
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'Hubo un problema leyendo la captura. Verificá tu conexión la primera vez que se descarga el diccionario OCR.',
      });
    } finally {
      setOcrLoading(false);
    }
  };

  useEffect(() => {
    if (open && initialSharedText) {
      setMode('paste');
      setPasteText(initialSharedText);
      const parsed = parseWalletReceiptText(initialSharedText, categories);
      setCandidates(parsed);
      setStatusMessage(
        parsed.length > 0
          ? {
              type: 'success',
              text: `Comprobante recibido al compartir (${parsed.length} movimiento detectado). Revisá y confirmá.`,
            }
          : {
              type: 'error',
              text: 'No se pudo extraer un monto del texto compartido. Podés editarlo abajo.',
            }
      );
      onConsumeSharedText?.();
    }
  }, [open, initialSharedText]);

  useEffect(() => {
    if (open && initialSharedImage) {
      handleProcessScreenshot(initialSharedImage, true);
      onConsumeSharedImage?.();
    }
  }, [open, initialSharedImage]);

  if (!open) return null;

  // Allow pasting a screenshot directly with Ctrl+V inside the modal
  const handleModalPaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type && item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          e.preventDefault();
          handleProcessScreenshot(blob, false);
          return;
        }
      }
    }
  };

  const handleProcessStatement = (result, sourceName) => {
    if (result.error) {
      setCandidates([]);
      setStatusMessage({ type: 'error', text: result.error });
      return;
    }
    const { fresh, skippedDuplicates } = deduplicateTransactions(
      existingTransactions,
      result.items
    );
    setCandidates(fresh);
    setStatusMessage({
      type: fresh.length > 0 ? 'success' : 'info',
      text:
        fresh.length > 0
          ? `${sourceName}: ${fresh.length} gastos nuevos listos para importar${
              skippedDuplicates > 0
                ? ` · ${skippedDuplicates} duplicados omitidos`
                : ''
            }.`
          : `Todos los movimientos de ${sourceName} ya estaban cargados (${skippedDuplicates} duplicados omitidos).`,
    });
  };

  const handleFileSelected = async (file) => {
    if (!file) return;
    if (
      file.type?.startsWith('image/') ||
      /\.(png|jpe?g|webp)$/i.test(file.name || '')
    ) {
      handleProcessScreenshot(file, false);
      return;
    }
    const res = await parseWalletStatementFile(file, categories);
    handleProcessStatement(res, file.name);
  };

  const handleTestSampleStatement = () => {
    const buf = buildSampleWalletStatementXLSX();
    const res = parseWalletStatementWorkbook(
      new Uint8Array(buf),
      'Extracto-MercadoPago-Ejemplo.xlsx',
      categories
    );
    handleProcessStatement(res, 'Extracto-MercadoPago-Ejemplo.xlsx');
  };

  const updateCandidate = (id, patch) => {
    setCandidates((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
    );
  };

  const removeCandidate = (id) => {
    setCandidates((prev) => prev.filter((c) => c.id !== id));
  };

  const handleConfirm = () => {
    if (candidates.length === 0) return;
    onConfirmTransactions(candidates);
    setCandidates([]);
    setPasteText('');
    setStatusMessage(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
      onPaste={handleModalPaste}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[90dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-[#24242C] bg-[#0C0C0E] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1A1A20] px-5 py-4">
          <div>
            <h3 className="text-lg text-white">Importar / Billeteras</h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Capturas de pantalla, Smart Paste o extractos de Mercado Pago /
              Naranja X
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="border-b border-[#1A1A20] px-5 pt-3 flex items-center gap-6 overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              setMode('paste');
              setStatusMessage(null);
            }}
            className={`relative shrink-0 flex items-center gap-2 pb-3 text-sm transition-colors cursor-pointer ${
              mode === 'paste'
                ? 'text-white font-medium'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <ClipboardPaste className="h-4 w-4" />
            <span>Smart Paste / Captura</span>
            {mode === 'paste' && (
              <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-white" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('file');
              setStatusMessage(null);
            }}
            className={`relative shrink-0 flex items-center gap-2 pb-3 text-sm transition-colors cursor-pointer ${
              mode === 'file'
                ? 'text-white font-medium'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Importar extracto (.csv / .xlsx)</span>
            {mode === 'file' && (
              <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-white" />
            )}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {mode === 'paste' ? (
            <div className="space-y-3.5">
              {/* Screenshot Upload / Dropzone / Clipboard Paste */}
              <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/*"
                onChange={(e) => {
                  const img = e.target.files?.[0];
                  if (img) handleProcessScreenshot(img, false);
                  e.target.value = '';
                }}
                className="hidden"
              />

              <div
                role="button"
                tabIndex={0}
                onClick={() => !ocrLoading && imageInputRef.current?.click()}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !ocrLoading) {
                    e.preventDefault();
                    imageInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) handleFileSelected(f);
                }}
                className={`flex items-center gap-3.5 rounded-2xl border border-dashed px-4 py-3.5 transition-all cursor-pointer ${
                  isDragging
                    ? 'border-white bg-white/5'
                    : 'border-[#2A2A36] bg-[#08080B] hover:border-zinc-500'
                }`}
              >
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Captura de comprobante"
                    className="h-12 w-12 shrink-0 rounded-xl object-cover border border-[#262630]"
                  />
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#24242E] bg-[#121216] text-sky-400">
                    <Camera className="h-5 w-5" />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-sm font-medium text-zinc-100">
                    {ocrLoading
                      ? ocrStatusLabel || 'Leyendo captura...'
                      : 'Subí o pegá (Ctrl+V) una captura de comprobante'}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    OCR en español en tu navegador · soporta modo oscuro de MP,
                    Naranja X y bancos
                  </p>
                  {ocrLoading && (
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#1B1B22]">
                      <div
                        className="h-full rounded-full bg-sky-400 transition-all duration-300"
                        style={{ width: `${ocrProgress}%` }}
                      />
                    </div>
                  )}
                </div>

                {ocrLoading ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-400" />
                ) : (
                  <span className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-[#262630] bg-[#141418] px-2.5 py-1.5 text-xs text-zinc-200">
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>Elegir</span>
                  </span>
                )}
              </div>

              {/* Text Paste Area */}
              <div className="space-y-2.5">
                <textarea
                  rows={3}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder='O pegá el texto de un comprobante (ej. "Pagaste $14.500 en Carrefour con Mercado Pago")...'
                  className="w-full resize-none rounded-xl border border-[#222228] bg-[#060608] p-3.5 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-400"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-zinc-500">Probar texto:</span>
                    <button
                      type="button"
                      onClick={() => {
                        const ex = 'Pagaste $14.500 en Carrefour con Mercado Pago';
                        setPasteText(ex);
                        handleAnalyzePaste(ex);
                      }}
                      className="rounded-lg border border-[#22222A] bg-[#121216] px-2.5 py-1 text-[11px] text-zinc-300 hover:border-zinc-500 cursor-pointer"
                    >
                      Ej. Mercado Pago
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const ex =
                          'Transferiste $8.000 a Verdulería desde Naranja X';
                        setPasteText(ex);
                        handleAnalyzePaste(ex);
                      }}
                      className="rounded-lg border border-[#22222A] bg-[#121216] px-2.5 py-1 text-[11px] text-zinc-300 hover:border-zinc-500 cursor-pointer"
                    >
                      Ej. Naranja X
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={ocrLoading}
                    onClick={() => handleAnalyzePaste()}
                    className="rounded-xl bg-white px-4 py-2 text-xs font-medium text-black hover:opacity-90 disabled:opacity-40 cursor-pointer"
                  >
                    Detectar gasto
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileSelected(f);
                  e.target.value = '';
                }}
                className="hidden"
              />

              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) handleFileSelected(f);
                }}
                className={`flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-4 py-7 text-center transition-all cursor-pointer ${
                  isDragging
                    ? 'border-white bg-white/5'
                    : 'border-[#282832] bg-[#070709] hover:border-zinc-500'
                }`}
              >
                <Upload className="h-5 w-5 text-zinc-300" />
                <p className="text-sm font-medium text-zinc-100">
                  Subí un extracto de Mercado Pago, Naranja X o Banco (.csv /
                  .xlsx)
                </p>
                <p className="text-xs text-zinc-500">
                  Auto-detecta fecha, concepto y monto, sugiere categoría y omite
                  duplicados
                </p>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleTestSampleStatement}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#22222A] bg-[#121216] px-3 py-1.5 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                  <span>Probar extracto de ejemplo (.xlsx)</span>
                </button>
              </div>
            </div>
          )}

          {/* Status Message */}
          {statusMessage && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                statusMessage.type === 'error'
                  ? 'border-rose-500/25 bg-rose-500/10 text-rose-200'
                  : statusMessage.type === 'info'
                  ? 'border-zinc-700 bg-zinc-800/50 text-zinc-300'
                  : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200'
              }`}
            >
              {statusMessage.text}
            </div>
          )}

          {/* Editable Preview Cards */}
          {candidates.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-zinc-400">
                Vista previa editable ({candidates.length})
              </p>

              {candidates.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#22222A] bg-[#08080A] p-3.5 space-y-2.5"
                >
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-center">
                    <input
                      type="text"
                      value={item.description}
                      onChange={(e) =>
                        updateCandidate(item.id, { description: e.target.value })
                      }
                      className="sm:col-span-5 rounded-lg border border-[#1E1E24] bg-[#0E0E12] px-2.5 py-1.5 text-base sm:text-xs text-white outline-none"
                    />
                    <input
                      type="number"
                      step="any"
                      value={item.amount}
                      onChange={(e) =>
                        updateCandidate(item.id, {
                          amount: Number.parseFloat(e.target.value) || 0,
                        })
                      }
                      className="mono-num sm:col-span-3 rounded-lg border border-[#1E1E24] bg-[#0E0E12] px-2.5 py-1.5 text-base sm:text-xs text-white outline-none"
                    />
                    <input
                      type="date"
                      value={item.date}
                      onChange={(e) =>
                        updateCandidate(item.id, { date: e.target.value })
                      }
                      className="mono-num sm:col-span-3 rounded-lg border border-[#1E1E24] bg-[#0E0E12] px-2 py-1.5 text-xs text-zinc-200 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => removeCandidate(item.id)}
                      className="sm:col-span-1 justify-self-end rounded-lg p-1.5 text-zinc-600 hover:text-rose-400 cursor-pointer"
                      aria-label="Quitar"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={item.wallet}
                      onChange={(e) =>
                        updateCandidate(item.id, { wallet: e.target.value })
                      }
                      className="rounded-lg border border-[#1E1E24] bg-[#0E0E12] px-2.5 py-1 text-xs text-zinc-200 outline-none"
                    >
                      {(paymentMethods.length > 0
                        ? paymentMethods
                        : WALLET_OPTIONS
                      ).map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={item.category}
                      onChange={(e) =>
                        updateCandidate(item.id, { category: e.target.value })
                      }
                      className="rounded-lg border border-[#1E1E24] bg-[#0E0E12] px-2.5 py-1 text-xs text-zinc-200 outline-none"
                    >
                      {Object.values(categories).map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.label}
                        </option>
                      ))}
                    </select>

                    <span className="mono-num ml-auto text-xs text-zinc-400">
                      {formatARS(item.amount)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        {candidates.length > 0 && (
          <div className="border-t border-[#1A1A20] px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5 flex items-center justify-end gap-2.5 bg-[#0A0A0C]">
            <button
              type="button"
              onClick={() => setCandidates([])}
              className="rounded-xl border border-[#24242A] px-3.5 py-2 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              Descartar
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
              <span>Confirmar e importar ({candidates.length})</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
