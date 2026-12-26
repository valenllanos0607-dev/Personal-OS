import { createId, getTodayISO, offsetDaysISO } from './storage.js';

function normalizeText(str) {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function splitIntoClauses(raw) {
  const cleaned = raw.trim();
  if (!cleaned) return [];

  // Split by " y ", ";", ".", or newline — while keeping phrases like "bjj y lucha" intact if short
  const parts = cleaned
    .split(/(?:\s+y\s+|[;\n]+|\.\s+)/i)
    .map((p) => p.trim())
    .filter(Boolean);

  return parts.length > 0 ? parts : [cleaned];
}

function parseAmountAndCurrency(clause) {
  const norm = normalizeText(clause);

  const isUSD = /\b(usd|u\$s|us\$|dolar|dolares|verdes)\b/.test(norm);
  const currency = isUSD ? 'USD' : 'ARS';

  // Match "15 mil", "15,5 mil", "15.5 mil", "15k", "3 lucas"
  const thousandMatch = norm.match(/\$?\s*(\d+(?:[.,]\d+)?)\s*(mil|k|lucas?|palos?)\b/);
  if (thousandMatch) {
    const base = Number.parseFloat(thousandMatch[1].replace(',', '.'));
    const unit = thousandMatch[2];
    const mult = unit.startsWith('palo') ? 1_000_000 : 1_000;
    return { amount: Math.round(base * mult), currency, matchedText: thousandMatch[0] };
  }

  // Match formatted numbers like "$15.500", "15.500", "15500", "20,50"
  const numMatch = norm.match(/(?:\$|us\$|u\$s)?\s*(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)/);
  if (numMatch) {
    let rawNum = numMatch[1];
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(rawNum)) {
      rawNum = rawNum.replace(/\./g, '').replace(',', '.');
    } else if (rawNum.includes(',') && !rawNum.includes('.')) {
      rawNum = rawNum.replace(',', '.');
    }
    const parsed = Number.parseFloat(rawNum);
    if (Number.isFinite(parsed) && parsed > 0) {
      return { amount: parsed, currency, matchedText: numMatch[0] };
    }
  }

  return { amount: 0, currency, matchedText: '' };
}

function guessFinanceCategory(norm) {
  if (/(super|coto|carrefour|jumbo|dia|disco|verduleria|carniceria|almacen|chino|mayorista)/.test(norm)) {
    return 'super';
  }
  if (/(cafe|cafecito|almuerzo|cena|desayuno|merienda|comida|pizza|hamburguesa|empanada|delivery|rappi|pedidosya|bar|birra|restaurante)/.test(norm)) {
    return 'comida';
  }
  if (/(sube|uber|cabify|didi|taxi|nafta|combustible|peaje|estacionamiento|colectivo|subte|tren)/.test(norm)) {
    return 'transporte';
  }
  if (/(farmacia|medico|remedio|dentista|gym|gimnasio|proteina|creatina|suplemento|bjj|lucha)/.test(norm)) {
    return 'salud';
  }
  if (/(alquiler|expensas|luz|gas|agua|internet|fibertel|telefono|celular|ferreteria|casa|depto)/.test(norm)) {
    return 'hogar';
  }
  if (/(cine|recital|salida|boliche|juego|steam|netflix|spotify|regalo|ropa|zapatillas)/.test(norm)) {
    return 'ocio';
  }
  if (/(compu|notebook|monitor|celular|auriculares|cargador|cable|tecnologia|app|software|chatgpt)/.test(norm)) {
    return 'tecnologia';
  }
  return 'otros';
}

function cleanFinanceDescription(clause) {
  let desc = clause
    .replace(/^(hoy|ayer|recien|recién)\s+/i, '')
    .replace(/^(gast[eé]|pagu[eé]|compr[eé]|cargu[eé]|transfer[ií]|pus[e]|sal[ií]\s+a|me\s+sali[oó])\s+/i, '')
    .replace(/\$?\s*\d+(?:[.,]\d+)?\s*(mil|k|lucas?|pesos?|ars|usd|d[oó]lares?|verdes?)\b/gi, '')
    .replace(/\b(en\s+el|en\s+la|en|de|por|para)\s+/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!desc) desc = 'Gasto registrado por voz';
  return desc.charAt(0).toUpperCase() + desc.slice(1);
}

function detectDate(norm) {
  if (/\bayer\b/.test(norm)) return offsetDaysISO(-1);
  return getTodayISO();
}

export function parseVoiceCommand(rawText) {
  const clauses = splitIntoClauses(rawText);

  return clauses.map((clause) => {
    const norm = normalizeText(clause);

    // 1. Check Training / Nutrition signals
    const weightMatch = norm.match(/(?:pese|peso|estoy\s+en|marco|marque)\s*(\d{2,3}(?:[.,]\d)?)\s*(?:kg|kilos?)?|\b(\d{2,3}(?:[.,]\d)?)\s*(?:kg|kilos?)\b/);
    const activities = [];
    if (/\b(gym|gimnasio|fierros|pesas|musculacion)\b/.test(norm)) activities.push('gym');
    if (/\b(bjj|jiu\s*jitsu|lucha|grappling|judo)\b/.test(norm)) activities.push('bjj');
    if (/\b(sparring|guanteo|boxeo|boxing)\b/.test(norm)) activities.push('sparring');
    if (/\b(descanso|descanse|dia\s+libre|rest\s+day)\b/.test(norm)) activities.push('descanso');
    const macrosMention = /\b(macros?|proteina|calorias)\b/.test(norm);
    const trainingVerb = /\b(entrene|entrenamiento|pese|peso)\b/.test(norm);

    const financeVerb = /\b(gaste|pague|compre|cargue|transferi|me\s+salio|sali\s+a\s+comer|gasto|pago)\b/.test(norm);
    const hasMoneyUnit = /\b(mil|k|lucas?|pesos?|usd|dolares?|verdes)\b|\$\s*\d/.test(norm);

    if (
      !financeVerb &&
      !hasMoneyUnit &&
      (weightMatch || activities.length > 0 || macrosMention || trainingVerb)
    ) {
      const rawW = weightMatch ? (weightMatch[1] || weightMatch[2]) : '';
      const weight = rawW ? Number.parseFloat(rawW.replace(',', '.')) : '';
      return {
        id: createId('vc'),
        module: 'entreno',
        raw: clause,
        date: detectDate(norm),
        weight: weight && weight >= 30 && weight <= 250 ? weight : '',
        activities,
        macrosHit: macrosMention ? !/\b(no\s+cumpli|sin\s+macros|no\s+llegue)\b/.test(norm) : false,
        // Defaults in case user switches module in editor
        description: clause,
        amount: 0,
        currency: 'ARS',
        category: 'otros',
        taskText: clause.charAt(0).toUpperCase() + clause.slice(1),
        quadrant: 'do',
      };
    }

    // 2. Check Finance signals
    const { amount, currency } = parseAmountAndCurrency(clause);
    if (financeVerb || (hasMoneyUnit && amount > 0)) {
      return {
        id: createId('vc'),
        module: 'finanzas',
        raw: clause,
        date: detectDate(norm),
        description: cleanFinanceDescription(clause),
        amount,
        currency,
        category: guessFinanceCategory(norm),
        // Defaults in case user switches module
        taskText: clause.charAt(0).toUpperCase() + clause.slice(1),
        quadrant: 'do',
        weight: '',
        activities: [],
        macrosHit: false,
      };
    }

    // 3. Default to Planning (Eisenhower Matrix)
    let quadrant = 'schedule';
    if (/(hoy|manana|urgente|parcial|examen|entrega|entregar|vence|vencimiento|ya|ahora|pagar)/.test(norm)) {
      quadrant = 'do';
    } else if (/(delegar|pedir\s+a|avisar\s+a|mandar\s+a|coordinar)/.test(norm)) {
      quadrant = 'delegate';
    } else if (/(despues|algun\s+dia|capaz|eliminar|baja\s+prioridad)/.test(norm)) {
      quadrant = 'eliminate';
    }

    const cleanedTask = clause
      .replace(/^(recordame|acordarme\s+de|anota|anotame|agrega|tengo\s+que)\s+/i, '')
      .trim();
    const taskText = cleanedTask
      ? cleanedTask.charAt(0).toUpperCase() + cleanedTask.slice(1)
      : clause.charAt(0).toUpperCase() + clause.slice(1);

    return {
      id: createId('vc'),
      module: 'planning',
      raw: clause,
      date: getTodayISO(),
      taskText,
      quadrant,
      // Defaults in case user switches module
      description: taskText,
      amount: 0,
      currency: 'ARS',
      category: 'otros',
      weight: '',
      activities: [],
      macrosHit: false,
    };
  });
}
