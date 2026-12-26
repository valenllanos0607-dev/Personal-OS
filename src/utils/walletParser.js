import * as XLSX from 'xlsx';
import { createId, getTodayISO, offsetDaysISO, toLocalISO } from './storage.js';

export const PAYMENT_METHOD_KINDS = [
  { id: 'billetera', label: 'Billetera virtual' },
  { id: 'tarjeta', label: 'Tarjeta' },
  { id: 'cuenta', label: 'Cuenta bancaria' },
  { id: 'efectivo', label: 'Efectivo' },
  { id: 'otro', label: 'Otro' },
];

export const ASSIGNED_CARD_TYPES = [
  { id: 'debito', label: 'Débito' },
  { id: 'credito', label: 'Crédito' },
  { id: 'prepaga', label: 'Prepaga' },
];

export function formatAssignedCardLabel(card) {
  if (!card) return '';
  const typeLabel =
    ASSIGNED_CARD_TYPES.find((t) => t.id === card.cardType)?.label || '';
  const name = (card.label || '').trim() || typeLabel || 'Tarjeta';
  const showType =
    typeLabel && !name.toLowerCase().includes(typeLabel.toLowerCase());
  const parts = [name];
  if (showType) parts.push(typeLabel);
  if (card.last4?.trim()) parts.push(`•${card.last4.trim()}`);
  return parts.join(' · ');
}

export const WALLET_OPTIONS = [
  {
    id: 'mp',
    label: 'Mercado Pago',
    short: 'MP',
    kind: 'billetera',
    detail: '',
    hasCard: false,
    cards: [],
    badgeClass: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
  },
  {
    id: 'nx',
    label: 'Naranja X',
    short: 'Naranja X',
    kind: 'billetera',
    detail: '',
    hasCard: false,
    cards: [],
    badgeClass: 'border-orange-500/25 bg-orange-500/10 text-orange-300',
  },
  {
    id: 'tarjeta',
    label: 'Tarjeta',
    short: 'Tarjeta',
    kind: 'tarjeta',
    detail: '',
    hasCard: true,
    cards: [],
    badgeClass: 'border-violet-500/25 bg-violet-500/10 text-violet-300',
  },
  {
    id: 'banco',
    label: 'Banco',
    short: 'Banco',
    kind: 'cuenta',
    detail: '',
    hasCard: false,
    cards: [],
    badgeClass: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
  },
  {
    id: 'efectivo',
    label: 'Efectivo',
    short: 'Efectivo',
    kind: 'efectivo',
    detail: '',
    hasCard: false,
    cards: [],
    badgeClass: 'border-zinc-600/40 bg-zinc-700/25 text-zinc-300',
  },
  {
    id: 'otro',
    label: 'Otro',
    short: 'Otro',
    kind: 'otro',
    detail: '',
    hasCard: false,
    cards: [],
    badgeClass: 'border-zinc-700 bg-zinc-800/50 text-zinc-400',
  },
];

export function getWalletMeta(walletId, customList = null) {
  const list =
    Array.isArray(customList) && customList.length > 0
      ? customList
      : WALLET_OPTIONS;
  const found =
    list.find((w) => w.id === walletId) ||
    WALLET_OPTIONS.find((w) => w.id === walletId);
  if (found) return found;
  if (walletId) {
    return {
      id: walletId,
      label: String(walletId),
      short: String(walletId),
      kind: 'otro',
      detail: '',
      badgeClass: 'border-zinc-700 bg-zinc-800/50 text-zinc-300',
    };
  }
  return list[0] || WALLET_OPTIONS[0];
}

function norm(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectWalletFromText(text = '') {
  const n = norm(text);
  if (/(mercado\s*pago|mercadopago|\bmp\b|qr\s*mp)/.test(n)) return 'mp';
  if (/(naranja\s*x|naranjax|\bnx\b)/.test(n)) return 'nx';
  if (/(visa|mastercard|amex|tarjeta|credito|debito)/.test(n)) return 'tarjeta';
  if (/(galicia|bbva|santander|brubank|macro|nacion|icbc|hsbc|modo|banco|cbu|transferencia\s*bancaria)/.test(n)) {
    return 'banco';
  }
  if (/(efectivo|cash|billete)/.test(n)) return 'efectivo';
  return 'mp';
}

export function suggestCategoryFromText(text = '', availableCategories = {}) {
  const n = norm(text);
  const pickIfExists = (id) => (availableCategories[id] ? id : null);

  if (/(super|coto|carrefour|jumbo|dia|disco|vea|changomas|makro|vital|verduleria|carniceria|almacen|chino|mayorista|dietetica)/.test(n)) {
    return pickIfExists('super') || 'otros';
  }
  if (/(cafe|starbucks|havanna|martinez|almuerzo|cena|desayuno|merienda|comida|pizza|burger|hamburguesa|mcdonald|mostaza|empanada|rappi|pedidosya|delivery|bar|birra|cerveza|restaurante|panaderia)/.test(n)) {
    return pickIfExists('comida') || 'otros';
  }
  if (/(sube|uber|cabify|didi|taxi|ypf|shell|axion|puma|nafta|combustible|peaje|autopista|estacionamiento|colectivo|subte|tren)/.test(n)) {
    return pickIfExists('transporte') || 'otros';
  }
  if (/(farmacity|farmacia|medico|clinica|osde|swiss|remedio|dentista|gym|gimnasio|proteina|creatina|suplemento|bjj|lucha|sportclub|megatlon)/.test(n)) {
    return pickIfExists('salud') || 'otros';
  }
  if (/(alquiler|expensas|edenor|edesur|metrogas|aysa|personal|flow|fibertel|telecentro|movistar|claro|ferreteria|easy|sodimac|hogar|depto)/.test(n)) {
    return pickIfExists('hogar') || 'otros';
  }
  if (/(cine|hoyts|cinemark|recital|entrada|steam|playstation|netflix|spotify|disney|salida|boliche|ropa|zapatillas|nike|adidas|zara|regalo)/.test(n)) {
    return pickIfExists('ocio') || 'otros';
  }
  if (/(mercado\s*libre|apple|icloud|google|chatgpt|openai|notion|cursor|aws|notebook|monitor|auriculares|tecnologia|software|app)/.test(n)) {
    return pickIfExists('tecnologia') || 'otros';
  }
  return pickIfExists('otros') || Object.keys(availableCategories)[0] || 'otros';
}

function parseArgentineMoney(rawLine) {
  const n = norm(rawLine);
  const isUSD = /\b(usd|u\$s|us\$|dolar|dolares|verdes)\b/.test(n);
  const currency = isUSD ? 'USD' : 'ARS';

  // "14,5 mil", "15 mil", "15k", "8 lucas"
  const thousandMatch = n.match(/(?:\$|us\$|u\$s)?\s*(\d+(?:[.,]\d+)?)\s*(mil|k|lucas?|palos?)\b/);
  if (thousandMatch) {
    const base = Number.parseFloat(thousandMatch[1].replace(',', '.'));
    const mult = thousandMatch[2].startsWith('palo') ? 1_000_000 : 1_000;
    return { amount: Math.round(base * mult), currency };
  }

  // "$14.500,50", "$14.500", "$ 8.000", "14500"
  const matches = [
    ...rawLine.matchAll(
      /(?:\$|ARS|US\$|U\$S|USD)\s*-?\s*(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/gi
    ),
  ];
  const target = matches[0]?.[1];
  if (target) {
    const amount = parseLocalizedNumber(target);
    if (Number.isFinite(amount) && amount > 0) {
      return { amount: Math.abs(amount), currency };
    }
  }

  // Fallback bare number > 10 (avoiding dates like 25/12)
  const strippedDates = rawLine.replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/g, '');
  const bareMatch = strippedDates.match(
    /\b(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\b/
  );
  if (bareMatch) {
    const amount = parseLocalizedNumber(bareMatch[1]);
    if (Number.isFinite(amount) && amount > 0) {
      return { amount: Math.abs(amount), currency };
    }
  }

  return { amount: 0, currency };
}

function parseLocalizedNumber(raw) {
  if (typeof raw === 'number') return raw;
  const s = String(raw ?? '')
    .trim()
    .replace(/[$€£\s]|ARS|USD|US\$|U\$S/gi, '');
  if (!s) return NaN;

  // Format: 14.500,50 or 14.500
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    return Number.parseFloat(s.replace(/\./g, '').replace(',', '.'));
  }
  // Format: 14,500.50 (US style)
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
    return Number.parseFloat(s.replace(/,/g, ''));
  }
  // Format: 14500,50 (single comma decimal)
  if (s.includes(',') && !s.includes('.')) {
    return Number.parseFloat(s.replace(',', '.'));
  }
  return Number.parseFloat(s);
}

const SPANISH_MONTHS = {
  enero: 1,
  ene: 1,
  febrero: 2,
  feb: 2,
  marzo: 3,
  mar: 3,
  abril: 4,
  abr: 4,
  mayo: 5,
  may: 5,
  junio: 6,
  jun: 6,
  julio: 7,
  jul: 7,
  agosto: 8,
  ago: 8,
  septiembre: 9,
  setiembre: 9,
  sep: 9,
  octubre: 10,
  oct: 10,
  noviembre: 11,
  nov: 11,
  diciembre: 12,
  dic: 12,
};

function detectDateFromReceipt(rawLine) {
  const n = norm(rawLine);
  if (/\bayer\b/.test(n)) return offsetDaysISO(-1);
  const iso = rawLine.match(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (iso) {
    return `${iso[1]}-${String(Number(iso[2])).padStart(2, '0')}-${String(
      Number(iso[3])
    ).padStart(2, '0')}`;
  }
  const dmy = rawLine.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  // Spanish written date: "25 de diciembre de 2026" or "25 dic 2026"
  const esMatch = n.match(
    /\b(\d{1,2})\s*(?:de\s+)?(enero|ene|febrero|feb|marzo|mar|abril|abr|mayo|may|junio|jun|julio|jul|agosto|ago|septiembre|setiembre|sep|octubre|oct|noviembre|nov|diciembre|dic)(?:\s*(?:de\s+)?(\d{4}))?\b/
  );
  if (esMatch) {
    const day = Number(esMatch[1]);
    const month = SPANISH_MONTHS[esMatch[2]];
    const year = esMatch[3] ? Number(esMatch[3]) : new Date().getFullYear();
    if (month && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return getTodayISO();
}

function extractMerchantFromReceipt(rawLine) {
  // Look for explicit "en <Comercio>" or "a <Destinatario>"
  const targetMatch = rawLine.match(
    /\b(?:en|a|para)\s+([A-Za-zÁÉÍÓÚáéíóúÑñ0-9&'.\- ]{2,42}?)(?=\s+(?:con|desde|por|el|hoy|ayer|mediante|usando|en\s+cuotas|via|vía)\b|[.,;!\n]|$)/i
  );
  if (targetMatch?.[1]) {
    const cleaned = targetMatch[1].trim();
    if (cleaned.length >= 2) {
      return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    }
  }

  // Fallback: strip verbs, wallet names, amounts, dates
  let cleaned = rawLine
    .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/g, '')
    .replace(
      /(?:\$|ARS|US\$|U\$S|USD)?\s*\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\$?\s*\d+(?:[.,]\d+)?\s*(?:mil|k|lucas?|pesos?|ars|usd|d[oó]lares?)?\b/gi,
      ''
    )
    .replace(
      /\b(pagaste|pagu[eé]|gastaste|gast[eé]|transferiste|transfer[ií]|compraste|compr[eé]|compra\s+aprobada|pago\s+aprobado|enviaste|debitamos|mercado\s*pago|mercadopago|naranja\s*x|naranjax|con|desde|en|a|por|hoy|ayer)\b/gi,
      ''
    )
    .replace(/[-–—:|]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!cleaned) cleaned = 'Pago con billetera';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * Mode 1: Smart Paste / Receipt text parser (supports single or multi-line receipts)
 */
export function parseWalletReceiptText(rawText, availableCategories = {}) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  // Check if entire pasted text looks like a single multi-line receipt (e.g. MP share summary)
  const linesWithAmounts = lines.filter((l) => parseArgentineMoney(l).amount > 0);
  const blocks =
    lines.length > 1 && linesWithAmounts.length === 1
      ? [lines.join(' ')]
      : lines;

  const parsed = [];
  for (const block of blocks) {
    const { amount, currency } = parseArgentineMoney(block);
    if (amount <= 0) continue;

    const wallet = detectWalletFromText(block);
    const description = extractMerchantFromReceipt(block);
    const category = suggestCategoryFromText(
      `${description} ${block}`,
      availableCategories
    );
    const date = detectDateFromReceipt(block);

    parsed.push({
      id: createId('wtx'),
      description,
      amount,
      currency,
      category,
      wallet,
      date,
      raw: block,
    });
  }

  return parsed;
}

const OCR_BOILERPLATE_RE =
  /^(listo|pagaste|transferiste|transferencia|comprobante|operacion|numero|codigo|cvu|cbu|cuit|cuil|alias|banco|mercado\s*pago|naranja\s*x|uala|brubank|modo|dinero\s+en\s+cuenta|con\s+dinero|debito|credito|compartir|descargar|volver|inicio|detalle|total|monto|importe|fecha|hora|enviada|aprobado|aprobada|exitosa|exitoso|pago\s+aprobado|pago\s+realizado|de\s*:|desde\s*:)/i;

/**
 * Specialized parser for multi-line OCR text extracted from Argentine receipt screenshots
 * (Mercado Pago, Naranja X, Ualá, Brubank, Modo, banks).
 */
export function parseReceiptOCRText(rawOcrText, availableCategories = {}) {
  const fullText = String(rawOcrText || '').trim();
  if (!fullText) return [];

  const lines = fullText
    .split(/\r?\n/)
    .map((l) => l.replace(/[|•·]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((l) => l.length >= 2);

  // 1. Find explicit currency-prefixed amounts across the screenshot
  const explicitAmounts = [];
  const currencyRegex =
    /(?:\$|ARS|US\$|U\$S|USD)\s*-?\s*(\d{1,3}(?:[.\s]\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/gi;

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    // Skip CVU/CUIT/ID lines
    if (/\b(cvu|cbu|cuit|cuil|operacion|codigo|coelsa|id)\b/i.test(norm(line))) {
      continue;
    }
    let m;
    currencyRegex.lastIndex = 0;
    while ((m = currencyRegex.exec(line)) !== null) {
      const cleanedNum = m[1].replace(/\s+/g, '');
      const val = parseLocalizedNumber(cleanedNum);
      if (Number.isFinite(val) && val >= 50 && val < 50_000_000) {
        const isUSD = /(US\$|U\$S|USD)/i.test(m[0]);
        explicitAmounts.push({
          amount: Math.abs(val),
          currency: isUSD ? 'USD' : 'ARS',
          lineIdx: idx,
        });
      }
    }
  }

  // If multiple independent lines look like a list of transactions (e.g. a movement history screenshot)
  const uniqueLineIndices = new Set(explicitAmounts.map((a) => a.lineIdx));
  const looksLikeMovementList =
    uniqueLineIndices.size >= 2 &&
    !/\b(comprobante|cvu|cbu|cuit|coelsa|codigo\s+de\s+identificacion|transferencia\s+enviada|pagaste)\b/i.test(
      norm(fullText)
    );

  if (looksLikeMovementList) {
    const listItems = parseWalletReceiptText(fullText, availableCategories);
    if (listItems.length > 0) return listItems;
  }

  // Single receipt screenshot flow
  let primary = explicitAmounts[0] || null;
  if (!primary) {
    // Fallback to standard parser on entire text
    const fallback = parseWalletReceiptText(fullText, availableCategories);
    if (fallback.length > 0) return fallback;
    return [];
  }

  // 2. Detect wallet & date from full screenshot text
  const wallet = detectWalletFromText(fullText);
  const date = detectDateFromReceipt(fullText);

  // 3. Extract merchant / recipient cleanly
  let merchant = '';

  // Priority A: Explicit label "Para:", "Comercio:", "Destinatario:", "En:"
  for (let i = 0; i < lines.length; i++) {
    const labelMatch = lines[i].match(
      /^(?:para|destinatario|comercio|local|beneficiario|a\s+nombre\s+de)\s*:?\s*(.*)$/i
    );
    if (labelMatch) {
      const inlineVal = (labelMatch[1] || '').trim();
      if (inlineVal.length >= 2 && !OCR_BOILERPLATE_RE.test(norm(inlineVal))) {
        merchant = inlineVal;
        break;
      }
      const nextLine = lines[i + 1]?.trim() || '';
      if (
        nextLine.length >= 2 &&
        !/^\$?\s*\d/.test(nextLine) &&
        !OCR_BOILERPLATE_RE.test(norm(nextLine))
      ) {
        merchant = nextLine;
        break;
      }
    }
  }

  // Priority B: Inline "en <Comercio>" or "a <Persona>"
  if (!merchant) {
    const inlineTarget = fullText.match(
      /\b(?:pagaste|compraste|gastaste|transferiste)[^.\n]{0,30}\b(?:en|a)\s+([A-Za-zÁÉÍÓÚáéíóúÑñ0-9&'.\- ]{2,40})/i
    );
    if (inlineTarget?.[1]) {
      const candidate = inlineTarget[1].trim();
      if (!OCR_BOILERPLATE_RE.test(norm(candidate))) {
        merchant = candidate;
      }
    }
  }

  // Priority C: Clean non-boilerplate text line immediately after (or before) the amount line
  if (!merchant) {
    const probeOffsets = [1, 2, -1, 3];
    for (const off of probeOffsets) {
      const candidate = lines[primary.lineIdx + off];
      if (!candidate) continue;
      const cNorm = norm(candidate);
      if (
        candidate.length >= 3 &&
        candidate.length <= 48 &&
        !/^\$?\s*[\d.,]+$/.test(candidate) &&
        !/\b\d{1,2}\s*(?:de\s+)?(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/i.test(
          cNorm
        ) &&
        !/\d{2}:\d{2}/.test(candidate) &&
        !OCR_BOILERPLATE_RE.test(cNorm)
      ) {
        merchant = candidate;
        break;
      }
    }
  }

  if (!merchant) {
    merchant = `Comprobante ${getWalletMeta(wallet).label}`;
  }
  merchant = merchant.charAt(0).toUpperCase() + merchant.slice(1);

  const category = suggestCategoryFromText(
    `${merchant} ${fullText}`,
    availableCategories
  );

  return [
    {
      id: createId('wtx'),
      description: merchant,
      amount: primary.amount,
      currency: primary.currency,
      category,
      wallet,
      date,
      raw: fullText,
    },
  ];
}

function normalizeSpreadsheetDate(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number' && raw > 20000 && raw < 90000) {
    const p = XLSX.SSF.parse_date_code(raw);
    if (p?.y && p?.m && p?.d) {
      return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
    }
  }
  const s = String(raw).trim();
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${String(Number(iso[2])).padStart(2, '0')}-${String(
      Number(iso[3])
    ).padStart(2, '0')}`;
  }
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (dmy) {
    const a = Number(dmy[1]);
    const b = Number(dmy[2]);
    let y = Number(dmy[3]);
    if (y < 100) y += 2000;
    // Argentine statements are DD/MM/YYYY
    const day = b > 12 ? b : a;
    const month = b > 12 ? a : b;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  const jsDate = new Date(s);
  if (!Number.isNaN(jsDate.getTime())) return toLocalISO(jsDate);
  return null;
}

/**
 * Mode 2: Parse Mercado Pago / Naranja X / Bank CSV or XLSX statement
 */
export function parseWalletStatementWorkbook(
  input,
  filename = 'extracto.xlsx',
  availableCategories = {}
) {
  try {
    const isString = typeof input === 'string';
    const wb = XLSX.read(input, {
      type: isString ? 'string' : 'array',
      raw: false,
      cellDates: false,
    });

    if (!wb.SheetNames?.length) {
      return { items: [], detectedWallet: 'mp', error: 'El extracto no tiene hojas con datos.' };
    }

    const walletFromName = detectWalletFromText(filename);
    const items = [];

    for (const sheetName of wb.SheetNames) {
      const sheet = wb.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(sheet, {
        header: 1,
        defval: '',
        blankrows: false,
      });
      if (!rows || rows.length < 2) continue;

      // Some MP/bank exports have 1-4 metadata rows before actual headers; scan first 8 rows
      let headerRowIdx = -1;
      let dateIdx = -1;
      let descIdx = -1;
      let amountIdx = -1;
      let debitIdx = -1;
      let walletColIdx = -1;

      for (let r = 0; r < Math.min(8, rows.length); r++) {
        const hs = rows[r].map((c) => norm(c));
        const dIdx = hs.findIndex(
          (h) => h.includes('fecha') || h.includes('date') || h === 'dia'
        );
        const cIdx = hs.findIndex(
          (h) =>
            h.includes('descripcion') ||
            h.includes('concepto') ||
            h.includes('detalle') ||
            h.includes('comercio') ||
            h.includes('movimiento') ||
            h.includes('operacion') ||
            h.includes('transaction_type') ||
            h.includes('referencia')
        );
        const aIdx = hs.findIndex(
          (h) =>
            h.includes('monto') ||
            h.includes('importe') ||
            h.includes('valor') ||
            h.includes('amount') ||
            h.includes('total')
        );
        const debIdx = hs.findIndex(
          (h) => h.includes('debito') || h.includes('egreso') || h.includes('salida')
        );
        const wIdx = hs.findIndex(
          (h) => h.includes('billetera') || h.includes('medio') || h.includes('cuenta') || h.includes('origen')
        );

        if (dIdx !== -1 && (aIdx !== -1 || debIdx !== -1)) {
          headerRowIdx = r;
          dateIdx = dIdx;
          descIdx = cIdx;
          amountIdx = aIdx;
          debitIdx = debIdx;
          walletColIdx = wIdx;
          break;
        }
      }

      if (headerRowIdx === -1) continue;

      // Check if statement uses negative numbers for expenses (common in MP / banks)
      let hasNegativeAmounts = false;
      if (amountIdx !== -1 && debitIdx === -1) {
        for (let i = headerRowIdx + 1; i < rows.length; i++) {
          const val = parseLocalizedNumber(rows[i][amountIdx]);
          if (Number.isFinite(val) && val < 0) {
            hasNegativeAmounts = true;
            break;
          }
        }
      }

      for (let i = headerRowIdx + 1; i < rows.length; i++) {
        const row = rows[i];
        const date = normalizeSpreadsheetDate(row[dateIdx]);
        if (!date) continue;

        let rawAmount =
          debitIdx !== -1
            ? parseLocalizedNumber(row[debitIdx])
            : parseLocalizedNumber(row[amountIdx]);
        if (!Number.isFinite(rawAmount) || rawAmount === 0) continue;

        // If statement mixes +income and -expenses, skip positive income lines (e.g. Rendimientos, Ingreso de dinero)
        if (hasNegativeAmounts && debitIdx === -1 && rawAmount > 0) {
          continue;
        }

        const amount = Math.round(Math.abs(rawAmount) * 100) / 100;
        const rawDesc =
          descIdx !== -1 ? String(row[descIdx] ?? '').trim() : 'Movimiento importado';
        if (!rawDesc) continue;

        // Skip internal yield/income keywords even if unsigned
        if (/(rendimiento|ingreso de dinero|dinero recibido|deposito|acreditacion)/i.test(norm(rawDesc))) {
          continue;
        }

        const walletVal =
          walletColIdx !== -1 && row[walletColIdx]
            ? detectWalletFromText(String(row[walletColIdx]))
            : walletFromName;

        items.push({
          id: createId('wtx'),
          date,
          description: rawDesc.charAt(0).toUpperCase() + rawDesc.slice(1),
          amount,
          currency: 'ARS',
          category: suggestCategoryFromText(rawDesc, availableCategories),
          wallet: walletVal,
        });
      }
    }

    if (items.length === 0) {
      return {
        items: [],
        detectedWallet: walletFromName,
        error: `No se detectaron gastos válidos (Fecha + Concepto + Monto) en "${filename}".`,
      };
    }

    return { items, detectedWallet: walletFromName, error: null };
  } catch {
    return {
      items: [],
      detectedWallet: 'mp',
      error: `No se pudo leer "${filename}". Verificá que sea un .csv o .xlsx válido.`,
    };
  }
}

export async function parseWalletStatementFile(file, availableCategories = {}) {
  const name = file?.name || 'extracto.xlsx';
  if (name.toLowerCase().endsWith('.csv') || file.type === 'text/csv') {
    const text = await file.text();
    return parseWalletStatementWorkbook(text, name, availableCategories);
  }
  const buf = await file.arrayBuffer();
  return parseWalletStatementWorkbook(new Uint8Array(buf), name, availableCategories);
}

/**
 * Deduplicates candidate transactions against existing finance.transactions
 * (by date + rounded amount + normalized description prefix).
 */
export function deduplicateTransactions(existingTransactions, candidates) {
  const makeKey = (tx) => {
    const amt = Math.round(Number(tx.amount) || 0);
    const descKey = norm(tx.description).slice(0, 18);
    return `${tx.date}|${amt}|${descKey}`;
  };

  const existingKeys = new Set(existingTransactions.map(makeKey));
  const fresh = [];
  let skippedDuplicates = 0;

  for (const item of candidates) {
    const k = makeKey(item);
    if (existingKeys.has(k)) {
      skippedDuplicates += 1;
    } else {
      existingKeys.add(k);
      fresh.push(item);
    }
  }

  return { fresh, skippedDuplicates };
}

export function buildSampleWalletStatementXLSX() {
  const wb = XLSX.utils.book_new();
  const rows = [
    ['Fecha', 'Descripción', 'Medio de pago', 'Monto'],
    [getTodayISO(), 'Pago QR Carrefour Express', 'Mercado Pago', -14500],
    [getTodayISO(), 'Café de especialidad', 'Naranja X', -5800],
    [offsetDaysISO(-1), 'YPF Estación de servicio', 'Mercado Pago', -29000],
    [offsetDaysISO(-2), 'Farmacity', 'Naranja X', -16400],
    [offsetDaysISO(-2), 'Rendimiento diario MP', 'Mercado Pago', 2150],
    [offsetDaysISO(-3), 'PedidosYa - Cena', 'Mercado Pago', -19200],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Movimientos');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
}
