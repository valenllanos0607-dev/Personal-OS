import { getTodayISO, offsetDaysISO, toLocalISO } from '../utils/storage.js';

export const FINANCE_CATEGORIES = {
  super: {
    id: 'super',
    label: 'Supermercado',
    icon: 'ShoppingCart',
    accentBg: 'bg-emerald-500/12',
    accentText: 'text-emerald-400',
    accentDot: 'bg-emerald-400',
  },
  comida: {
    id: 'comida',
    label: 'Comida y café',
    icon: 'Coffee',
    accentBg: 'bg-amber-500/12',
    accentText: 'text-amber-400',
    accentDot: 'bg-amber-400',
  },
  transporte: {
    id: 'transporte',
    label: 'Transporte',
    icon: 'Car',
    accentBg: 'bg-sky-500/12',
    accentText: 'text-sky-400',
    accentDot: 'bg-sky-400',
  },
  salud: {
    id: 'salud',
    label: 'Salud y entreno',
    icon: 'HeartPulse',
    accentBg: 'bg-rose-500/12',
    accentText: 'text-rose-400',
    accentDot: 'bg-rose-400',
  },
  hogar: {
    id: 'hogar',
    label: 'Hogar y servicios',
    icon: 'Home',
    accentBg: 'bg-violet-500/12',
    accentText: 'text-violet-400',
    accentDot: 'bg-violet-400',
  },
  ocio: {
    id: 'ocio',
    label: 'Ocio y salidas',
    icon: 'Sparkles',
    accentBg: 'bg-fuchsia-500/12',
    accentText: 'text-fuchsia-400',
    accentDot: 'bg-fuchsia-400',
  },
  tecnologia: {
    id: 'tecnologia',
    label: 'Tecnología',
    icon: 'Laptop',
    accentBg: 'bg-cyan-500/12',
    accentText: 'text-cyan-400',
    accentDot: 'bg-cyan-400',
  },
  otros: {
    id: 'otros',
    label: 'Otros',
    icon: 'Tag',
    accentBg: 'bg-zinc-500/15',
    accentText: 'text-zinc-300',
    accentDot: 'bg-zinc-400',
  },
};

export const ACTIVITY_OPTIONS = [
  { id: 'gym', label: 'Gym', accent: 'border-sky-500/40 bg-sky-500/12 text-sky-300' },
  { id: 'bjj', label: 'BJJ / Lucha', accent: 'border-violet-500/40 bg-violet-500/12 text-violet-300' },
  { id: 'sparring', label: 'Sparring', accent: 'border-rose-500/40 bg-rose-500/12 text-rose-300' },
  { id: 'descanso', label: 'Descanso', accent: 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300' },
];

export const EISENHOWER_QUADRANTS = [
  {
    id: 'do',
    title: 'Hacer ahora',
    subtitle: 'Urgente e importante',
    dotClass: 'bg-rose-400',
    badgeClass: 'text-rose-300 bg-rose-500/10 border-rose-500/20',
  },
  {
    id: 'schedule',
    title: 'Planificar',
    subtitle: 'Importante, no urgente',
    dotClass: 'bg-sky-400',
    badgeClass: 'text-sky-300 bg-sky-500/10 border-sky-500/20',
  },
  {
    id: 'delegate',
    title: 'Delegar',
    subtitle: 'Urgente, no importante',
    dotClass: 'bg-amber-400',
    badgeClass: 'text-amber-300 bg-amber-500/10 border-amber-500/20',
  },
  {
    id: 'eliminate',
    title: 'Eliminar / Después',
    subtitle: 'Ni urgente ni importante',
    dotClass: 'bg-zinc-500',
    badgeClass: 'text-zinc-400 bg-zinc-500/10 border-zinc-500/20',
  },
];

export const MIND_CATEGORIES = {
  facultad: {
    id: 'facultad',
    label: 'Facultad',
    hex: '#38BDF8',
    dotClass: 'bg-sky-400',
    badgeClass: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
  },
  mma: {
    id: 'mma',
    label: 'MMA / Lucha',
    hex: '#FB7185',
    dotClass: 'bg-rose-400',
    badgeClass: 'border-rose-500/25 bg-rose-500/10 text-rose-300',
  },
  cursos: {
    id: 'cursos',
    label: 'Cursos',
    hex: '#A78BFA',
    dotClass: 'bg-violet-400',
    badgeClass: 'border-violet-500/25 bg-violet-500/10 text-violet-300',
  },
  lecturas: {
    id: 'lecturas',
    label: 'Lecturas / Ideas',
    hex: '#FBBF24',
    dotClass: 'bg-amber-400',
    badgeClass: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
  },
};

export const MIND_STATUSES = {
  to_learn: {
    id: 'to_learn',
    label: 'Por aprender',
    badgeClass: 'border-zinc-700 bg-zinc-800/70 text-zinc-300',
  },
  in_progress: {
    id: 'in_progress',
    label: 'En progreso',
    badgeClass: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
  },
  mastered: {
    id: 'mastered',
    label: 'Dominado',
    badgeClass: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
  },
};

function safeDayInCurrentMonth(dayNum) {
  const now = new Date();
  const clamped = Math.max(1, Math.min(dayNum, now.getDate()));
  return toLocalISO(new Date(now.getFullYear(), now.getMonth(), clamped));
}

export function createInitialFinance() {
  const today = getTodayISO();
  const yesterday = offsetDaysISO(-1);
  const nowDay = new Date().getDate();

  return {
    usdRate: 1220,
    usdReference: 'mep',
    monthlyBudget: 850000,
    transactions: [
      {
        id: 'tx_1',
        description: 'Supermercado Coto',
        amount: 46800,
        currency: 'ARS',
        category: 'super',
        wallet: 'mp',
        date: today,
      },
      {
        id: 'tx_2',
        description: 'Café flat white + medialunas',
        amount: 7400,
        currency: 'ARS',
        category: 'comida',
        wallet: 'nx',
        date: today,
      },
      {
        id: 'tx_3',
        description: 'Carga SUBE',
        amount: 12000,
        currency: 'ARS',
        category: 'transporte',
        wallet: 'mp',
        date: yesterday,
      },
      {
        id: 'tx_4',
        description: 'Verdulería del barrio',
        amount: 18500,
        currency: 'ARS',
        category: 'super',
        wallet: 'efectivo',
        date: yesterday,
      },
      {
        id: 'tx_5',
        description: 'Farmacity (creatina y magnesio)',
        amount: 34200,
        currency: 'ARS',
        category: 'salud',
        wallet: 'tarjeta',
        date: safeDayInCurrentMonth(Math.max(1, nowDay - 4)),
      },
      {
        id: 'tx_6',
        description: 'Fibertel + luz del depto',
        amount: 68500,
        currency: 'ARS',
        category: 'hogar',
        wallet: 'banco',
        date: safeDayInCurrentMonth(Math.max(1, Math.round(nowDay * 0.55))),
      },
      {
        id: 'tx_7',
        description: 'Cena con amigos en Palermo',
        amount: 38900,
        currency: 'ARS',
        category: 'ocio',
        wallet: 'mp',
        date: safeDayInCurrentMonth(Math.max(1, Math.round(nowDay * 0.35))),
      },
      {
        id: 'tx_8',
        description: 'Compra mensual mayorista',
        amount: 142000,
        currency: 'ARS',
        category: 'super',
        wallet: 'tarjeta',
        date: safeDayInCurrentMonth(Math.max(1, Math.min(3, nowDay))),
      },
    ],
    installments: [
      {
        id: 'inst_1',
        name: 'Zapatillas running',
        card: 'Visa Galicia',
        paidInstallments: 3,
        totalInstallments: 6,
        monthlyAmount: 28500,
        currency: 'ARS',
      },
      {
        id: 'inst_2',
        name: 'Monitor 27" 4K',
        card: 'Mastercard BBVA',
        paidInstallments: 4,
        totalInstallments: 12,
        monthlyAmount: 42000,
        currency: 'ARS',
      },
      {
        id: 'inst_3',
        name: 'Auriculares ANC',
        card: 'Visa Galicia',
        paidInstallments: 2,
        totalInstallments: 3,
        monthlyAmount: 31000,
        currency: 'ARS',
      },
    ],
    subscriptions: [
      {
        id: 'sub_1',
        name: 'Gimnasio + BJJ',
        amount: 58000,
        currency: 'ARS',
        billingDay: 5,
        active: true,
      },
      {
        id: 'sub_2',
        name: 'ChatGPT Plus',
        amount: 20,
        currency: 'USD',
        billingDay: 14,
        active: true,
      },
      {
        id: 'sub_3',
        name: 'Spotify Individual',
        amount: 4990,
        currency: 'ARS',
        billingDay: 19,
        active: true,
      },
      {
        id: 'sub_4',
        name: 'iCloud+ 200GB',
        amount: 2.99,
        currency: 'USD',
        billingDay: 22,
        active: true,
      },
    ],
    assets: [
      {
        id: 'asset_amzn',
        ticker: 'AMZN',
        name: 'CEDEAR AMAZON.COM, INC',
        assetType: 'cedear',
        quantity: 4,
        avgPrice: 3132,
        currentPrice: 3332.5,
        purchaseDate: offsetDaysISO(-38),
        dpt: 38,
        dailyVariationPct: 0,
        currency: 'ARS',
        analysis: {
          horizon: 'Largo plazo (+2 años)',
          sector: 'Big Tech / Cloud (AWS)',
          conviction: 5,
          targetPrice: '4100',
          stopPrice: '2800',
          valuationNote: 'AWS + Ads acelerando márgenes',
          thesis:
            'Crecimiento compuesto en AWS + publicidad de alto margen y eficiencia logística en retail. Cobertura natural en CCL.',
          catalysts:
            'Expansión de margen operativo en AWS e integración de IA en infraestructura cloud.',
          risks:
            'Desaceleración de consumo en EE.UU. o compresión de múltiplos en tecnológicas.',
          journal: [
            {
              id: 'an_1',
              date: offsetDaysISO(-10),
              text: 'Posición en Balanz manteniéndose firme por encima del precio promedio.',
            },
          ],
        },
      },
      {
        id: 'asset_gld',
        ticker: 'GLD',
        name: 'CEDEAR ETF SPDR GOLD TRUST',
        assetType: 'cedear',
        quantity: 1,
        avgPrice: 12290,
        currentPrice: 11700,
        purchaseDate: offsetDaysISO(-87),
        dpt: 87,
        dailyVariationPct: 0,
        currency: 'ARS',
        analysis: {
          horizon: 'Largo plazo (+2 años)',
          sector: 'Commodities / Cobertura',
          conviction: 4,
          targetPrice: '13800',
          stopPrice: '10500',
          thesis: 'Cobertura defensiva contra volatilidad macro y tasas reales.',
        },
      },
      {
        id: 'asset_googl',
        ticker: 'GOOGL',
        name: 'CEDEAR GOOGLE INC.',
        assetType: 'cedear',
        quantity: 6,
        avgPrice: 8765.17,
        currentPrice: 8900,
        purchaseDate: offsetDaysISO(-45),
        dpt: 45,
        dailyVariationPct: 0,
        currency: 'ARS',
        analysis: {},
      },
      {
        id: 'asset_nvda',
        ticker: 'NVDA',
        name: 'CEDEAR NVIDIA CORPORATION',
        assetType: 'cedear',
        quantity: 3,
        avgPrice: 10934.33,
        currentPrice: 10370,
        purchaseDate: offsetDaysISO(-29),
        dpt: 29,
        dailyVariationPct: 0,
        currency: 'ARS',
        analysis: {
          horizon: 'Mediano plazo (6m - 2a)',
          sector: 'Semiconductores / IA',
          conviction: 4,
          targetPrice: '13200',
          stopPrice: '9200',
          thesis:
            'Líder indiscutido en cómputo para centros de datos IA. Aprovechar retrocesos para promediar a la baja.',
        },
      },
      {
        id: 'asset_btc',
        ticker: 'BTC',
        name: 'Bitcoin',
        assetType: 'cripto',
        coinGeckoId: 'bitcoin',
        quantity: 0.015,
        avgPrice: 81000,
        currentPrice: 92500,
        purchaseDate: offsetDaysISO(-60),
        currency: 'USD',
        analysis: {},
      },
      {
        id: 'asset_usdt',
        ticker: 'USDT',
        name: 'USDT (Cripto dólar)',
        assetType: 'cripto',
        coinGeckoId: 'tether',
        quantity: 500,
        avgPrice: 1,
        currentPrice: 1,
        purchaseDate: offsetDaysISO(-30),
        currency: 'USD',
        analysis: {},
      },
      {
        id: 'asset_fci',
        ticker: 'MP',
        name: 'Mercado Pago / Balanz Ahorro',
        assetType: 'fci',
        amount: 380000,
        tna: 34.5,
        purchaseDate: offsetDaysISO(-20),
        currency: 'ARS',
        analysis: {},
      },
      {
        id: 'asset_usd',
        ticker: 'USD',
        name: 'Caja de ahorro USD',
        assetType: 'efectivo',
        amount: 800,
        purchaseDate: offsetDaysISO(-40),
        currency: 'USD',
        analysis: {},
      },
    ],
    portfolioHistory: [
      { date: offsetDaysISO(-28), totalARS: 3280000, totalUSD: 2688 },
      { date: offsetDaysISO(-21), totalARS: 3410000, totalUSD: 2795 },
      { date: offsetDaysISO(-14), totalARS: 3520000, totalUSD: 2885 },
      { date: offsetDaysISO(-7), totalARS: 3640000, totalUSD: 2983 },
      { date: offsetDaysISO(-1), totalARS: 3765000, totalUSD: 3086 },
    ],
  };
}

export function createInitialHome() {
  return {
    title: 'Centro de control',
    subtitle: '',
    blockOrder: ['workpulse', 'priorities', 'summary'],
    hiddenBlocks: [],
    prioritiesDate: getTodayISO(),
    priorities: [
      { id: 'p_1', text: 'Cerrar entregas importantes de la semana', done: false },
      { id: 'p_2', text: 'Entrenar 60 min y cumplir objetivo de proteína', done: true },
      { id: 'p_3', text: 'Revisar posiciones y análisis en Balanz', done: false },
    ],
  };
}

export function createInitialWorkPulse() {
  const mkLog = (daysAgo, startHour, durationMin, state, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    d.setHours(startHour, 0, 0, 0);
    const startedAt = d.getTime();
    const durationSec = durationMin * 60;
    return {
      id: `wp_init_${daysAgo}_${idx}`,
      state,
      date: offsetDaysISO(-daysAgo),
      startedAt,
      endedAt: startedAt + durationSec * 1000,
      durationSec,
    };
  };

  return {
    active: null,
    logs: [
      mkLog(3, 9, 95, 'trabajo', 1),
      mkLog(3, 11, 20, 'descanso', 2),
      mkLog(3, 15, 35, 'distraccion', 3),
      mkLog(2, 10, 110, 'trabajo', 1),
      mkLog(2, 12, 25, 'descanso', 2),
      mkLog(2, 16, 20, 'distraccion', 3),
      mkLog(1, 9, 120, 'trabajo', 1),
      mkLog(1, 11, 15, 'distraccion', 2),
      mkLog(1, 14, 30, 'descanso', 3),
      mkLog(1, 15, 75, 'trabajo', 4),
    ],
  };
}

export function createInitialHabits() {
  const buildRecentDates = (patternOffsets) => patternOffsets.map((d) => offsetDaysISO(-d));
  return [
    {
      id: 'hab_1',
      name: 'Leer 20 minutos',
      completedDates: buildRecentDates([0, 1, 2, 3, 5, 6, 8, 9, 11, 13, 15, 17, 19]),
    },
    {
      id: 'hab_2',
      name: 'Hidratación 3L',
      completedDates: buildRecentDates([0, 1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 14, 16, 18]),
    },
    {
      id: 'hab_3',
      name: 'Sin pantallas desde 23:30',
      completedDates: buildRecentDates([1, 2, 4, 6, 7, 9, 12, 14, 15, 18]),
    },
    {
      id: 'hab_4',
      name: 'Movilidad / estiramiento 10 min',
      completedDates: buildRecentDates([0, 2, 3, 4, 6, 8, 10, 13, 16, 19]),
    },
  ];
}

export function createInitialPlanning() {
  return [
    {
      id: 'task_1',
      text: 'Pagar resumen Visa antes del vencimiento',
      quadrant: 'do',
      done: false,
      createdAt: getTodayISO(),
    },
    {
      id: 'task_2',
      text: 'Preparar notas para la reunión de mañana',
      quadrant: 'do',
      done: false,
      createdAt: getTodayISO(),
    },
    {
      id: 'task_3',
      text: 'Planificar ahorro mensual y rebalanceo CEDEARs',
      quadrant: 'schedule',
      done: false,
      createdAt: getTodayISO(),
    },
    {
      id: 'task_4',
      text: 'Sacar turno para chequeo médico anual',
      quadrant: 'schedule',
      done: false,
      createdAt: getTodayISO(),
    },
    {
      id: 'task_5',
      text: 'Coordinar envío con logística / correo',
      quadrant: 'delegate',
      done: false,
      createdAt: getTodayISO(),
    },
    {
      id: 'task_6',
      text: 'Limpiar suscripciones viejas de newsletters',
      quadrant: 'eliminate',
      done: true,
      createdAt: getTodayISO(),
    },
  ];
}

export function createInitialTraining() {
  const sampleDays = [
    {
      offset: 9,
      weight: 78.3,
      macrosHit: true,
      calories: 2360,
      protein: 164,
      carbs: 274,
      fat: 65,
      sessions: [
        {
          id: 'ses_9_1',
          categoryId: 'artes_marciales',
          subcategoryId: 'bjj_nogi',
          details: {},
          durationMin: 75,
          rpe: 7,
          notes: 'Pasajes de guardia cerrada y defensa de triángulo. 5 rounds de 5 min.',
        },
      ],
    },
    {
      offset: 8,
      weight: 78.2,
      macrosHit: true,
      calories: 2320,
      protein: 166,
      carbs: 264,
      fat: 64,
      sessions: [
        {
          id: 'ses_8_1',
          categoryId: 'gym',
          subcategoryId: 'fuerza',
          details: { focus: 'Tren superior' },
          durationMin: 60,
          rpe: 8,
          notes: 'Press militar 4x6 @ 55 kg, fondos 3x10, face pulls y trabajo de agarre.',
        },
      ],
    },
    {
      offset: 7,
      weight: 78.4,
      macrosHit: false,
      calories: 2180,
      protein: 138,
      carbs: 252,
      fat: 68,
      sessions: [
        {
          id: 'ses_7_1',
          categoryId: 'recuperacion',
          subcategoryId: 'estiramiento',
          details: {},
          durationMin: 20,
          rpe: 2,
          notes: 'Descanso activo y estiramiento de cadena posterior.',
        },
      ],
    },
    {
      offset: 6,
      weight: 78.1,
      macrosHit: true,
      calories: 2350,
      protein: 165,
      carbs: 272,
      fat: 65,
      sessions: [
        {
          id: 'ses_6_1',
          categoryId: 'gym',
          subcategoryId: 'fuerza',
          details: { focus: 'Tren inferior' },
          durationMin: 65,
          rpe: 8,
          notes: 'Peso muerto rumano 4x8 @ 100 kg, búlgaras 3x10 por pierna, gemelos.',
        },
      ],
    },
    {
      offset: 5,
      weight: 78.0,
      macrosHit: true,
      calories: 2490,
      protein: 172,
      carbs: 298,
      fat: 66,
      sessions: [
        {
          id: 'ses_5_1',
          categoryId: 'artes_marciales',
          subcategoryId: 'wrestling',
          details: {},
          durationMin: 50,
          rpe: 8,
          notes: 'Lucha contra la jaula (wall wrestling) y defensa de single leg.',
        },
        {
          id: 'ses_5_2',
          categoryId: 'artes_marciales',
          subcategoryId: 'sparring',
          details: {},
          durationMin: 40,
          rpe: 9,
          notes: '5 rounds de sparring de MMA controlado enfocado en distancia.',
        },
      ],
    },
    {
      offset: 4,
      weight: 77.9,
      macrosHit: true,
      calories: 2310,
      protein: 164,
      carbs: 266,
      fat: 64,
      sessions: [
        {
          id: 'ses_4_1',
          categoryId: 'gym',
          subcategoryId: 'cardio',
          details: { zone: 'Z2', modality: 'Correr' },
          durationMin: 40,
          rpe: 5,
          notes: 'Trote aeróbico sostenido ~142 ppm, respiración nasal.',
        },
      ],
    },
    {
      offset: 3,
      weight: 78.0,
      macrosHit: true,
      calories: 2210,
      protein: 158,
      carbs: 246,
      fat: 66,
      sessions: [
        {
          id: 'ses_3_1',
          categoryId: 'recuperacion',
          subcategoryId: 'movilidad',
          details: {},
          durationMin: 20,
          rpe: 3,
          notes: 'Movilidad de cadera, torácica y foam roller.',
        },
      ],
    },
    {
      offset: 2,
      weight: 77.8,
      macrosHit: true,
      calories: 2390,
      protein: 168,
      carbs: 278,
      fat: 65,
      sessions: [
        {
          id: 'ses_2_1',
          categoryId: 'artes_marciales',
          subcategoryId: 'bjj_nogi',
          details: {},
          durationMin: 90,
          rpe: 8,
          notes: 'Secuencia de knee-cut a mount + 6 rounds de 5 min con foco en presión de cadera.',
        },
      ],
    },
    {
      offset: 1,
      weight: 77.7,
      macrosHit: true,
      calories: 2460,
      protein: 171,
      carbs: 292,
      fat: 66,
      sessions: [
        {
          id: 'ses_1_1',
          categoryId: 'gym',
          subcategoryId: 'resistencia',
          details: { enduranceType: 'Anaeróbica / HIIT' },
          durationMin: 35,
          rpe: 8,
          notes: '8 intervalos de 30s al 90% x 90s recuperación en airbike + core.',
        },
      ],
    },
    {
      offset: 0,
      weight: 77.6,
      macrosHit: true,
      calories: 2330,
      protein: 166,
      carbs: 268,
      fat: 64,
      sessions: [
        {
          id: 'ses_0_1',
          categoryId: 'gym',
          subcategoryId: 'fuerza',
          details: { focus: 'Tren superior' },
          durationMin: 60,
          rpe: 8,
          notes: 'Press banca 4x6 @ 85 kg (RIR 1), dominadas 4x8 y accesorios de cuello/core.',
        },
        {
          id: 'ses_0_2',
          categoryId: 'artes_marciales',
          subcategoryId: 'bjj_nogi',
          details: {},
          durationMin: 75,
          rpe: 7,
          notes: 'Drills de media guardia (underhook) + 4 rounds posicionales.',
        },
      ],
    },
  ];

  const logs = {};
  for (const item of sampleDays) {
    const date = offsetDaysISO(-item.offset);
    logs[date] = {
      date,
      weight: item.weight,
      macrosHit: item.macrosHit,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      sessions: item.sessions,
    };
  }
  return logs;
}

export function createInitialMind() {
  const today = getTodayISO();
  return [
    {
      id: 'node_1',
      title: 'Estadística e inferencia',
      category: 'facultad',
      status: 'in_progress',
      content:
        'Distribuciones muestrales, intervalos de confianza y contraste de hipótesis. Clave para distinguir señal real de ruido diario (tanto en experimentos como en métricas personales de peso y gasto).',
      links: ['node_5', 'node_6', 'node_7', 'node_8'],
      x: 340,
      y: 170,
      updatedAt: today,
    },
    {
      id: 'node_2',
      title: 'Media guardia y underhook',
      category: 'mma',
      status: 'mastered',
      content:
        'Regla central: nunca quedar plano de espalda. Ganar esgrima (underhook) profunda, bloquear la rodilla contraria y subir a dog-fight o tomar espalda. Conectar directamente con lucha de pie.',
      links: ['node_3', 'node_4', 'node_7'],
      x: 565,
      y: 315,
      updatedAt: today,
    },
    {
      id: 'node_3',
      title: 'Lucha contra la jaula',
      category: 'mma',
      status: 'in_progress',
      content:
        'Control de cabeza en la sien, cadera pesada y control de muñeca para evitar la separación. Transición limpia entre body-lock, single leg y control de manos al ras del piso.',
      links: ['node_2', 'node_4'],
      x: 715,
      y: 235,
      updatedAt: today,
    },
    {
      id: 'node_4',
      title: 'Palancas, cuñas y base',
      category: 'mma',
      status: 'mastered',
      content:
        'Principio biomecánico del grappling: crear cuñas (wedges) para inmovilizar hombros o caderas y aplicar palancas lejos del eje de rotación para minimizar fuerza bruta.',
      links: ['node_2', 'node_3', 'node_5'],
      x: 560,
      y: 155,
      updatedAt: today,
    },
    {
      id: 'node_5',
      title: 'Torque y centro de masa',
      category: 'facultad',
      status: 'mastered',
      content:
        'El momento de fuerza crece linealmente con el brazo de palanca (τ = r × F). Bajar el centro de masa aumenta estabilidad y obliga al rival a recorrer mayor distancia para desequilibrar.',
      links: ['node_1', 'node_4'],
      x: 455,
      y: 85,
      updatedAt: today,
    },
    {
      id: 'node_6',
      title: 'Modelado de datos en Python',
      category: 'cursos',
      status: 'in_progress',
      content:
        'Limpieza de datasets con pandas, medias móviles exponenciales (como la tendencia de peso de MacroFactor) y visualización limpia de series temporales.',
      links: ['node_1', 'node_8'],
      x: 195,
      y: 255,
      updatedAt: today,
    },
    {
      id: 'node_7',
      title: 'Periodización y fatiga (RPE)',
      category: 'cursos',
      status: 'to_learn',
      content:
        'Gestionar volumen semanal entre fuerza y sparring usando RPE (1–10) y descargas programadas para sostener progresión sin sobreentrenar el sistema nervioso central.',
      links: ['node_1', 'node_2'],
      x: 425,
      y: 350,
      updatedAt: today,
    },
    {
      id: 'node_8',
      title: 'Pensamiento sistémico',
      category: 'lecturas',
      status: 'mastered',
      content:
        'Bucles de retroalimentación, stocks y flujos (Donella Meadows). Los hábitos diarios son flujos pequeños que cambian el stock acumulado a largo plazo mucho más que esfuerzos aislados.',
      links: ['node_1', 'node_6'],
      x: 190,
      y: 120,
      updatedAt: today,
    },
  ];
}

export function createInitialExams() {
  return [
    {
      id: 'exam_1',
      subject: 'Análisis Matemático II',
      type: 'Parcial',
      date: offsetDaysISO(11),
      targetHours: 15,
      manualHours: 0,
      completed: false,
    },
    {
      id: 'exam_2',
      subject: 'Probabilidad y Estadística',
      type: 'Final',
      date: offsetDaysISO(24),
      targetHours: 20,
      manualHours: 0,
      completed: false,
    },
  ];
}

export function createInitialCultureArchive() {
  return [
    {
      id: 'cult_1',
      title: 'Dune: Part Two',
      type: 'pelicula',
      status: 'completed',
      completedDate: offsetDaysISO(-14),
      score: 94,
      review:
        'Escala visual y diseño sonoro descomunales. La transformación trágica de Paul se siente inevitable sin perder pulso humano.',
      quote: 'Long live the fighters.',
      tags: ['#spoiler-free', '#obra-maestra'],
    },
    {
      id: 'cult_2',
      title: 'Elden Ring',
      type: 'videojuego',
      status: 'completed',
      completedDate: offsetDaysISO(-40),
      score: 96,
      review:
        'Exploración sin flechas ni ruido visual. Cada rincón premia la curiosidad y el ritmo de combate exige lectura real.',
      quote: 'Put these foolish ambitions to rest.',
      tags: ['#obra-maestra', '#recomendado'],
    },
    {
      id: 'cult_3',
      title: 'Meditaciones — Marco Aurelio',
      type: 'libro',
      status: 'in_progress',
      completedDate: '',
      score: 91,
      review:
        'Lectura para volver de a dos páginas por noche. Claridad quirúrgica para separar lo controlable del ruido.',
      quote: 'El impedimento a la acción hace avanzar la acción.',
      tags: ['#rewatch', '#favorito'],
    },
  ];
}

export function createInitialProjects() {
  return [
    {
      id: 'proj_1',
      name: 'Portfolio personal + GitHub limpio',
      tag: 'Tech',
      targetDate: offsetDaysISO(21),
      milestones: [
        { id: 'ms_1', text: 'Definir estructura y proyectos destacados', done: true },
        { id: 'ms_2', text: 'Subir READMEs prolijos con capturas', done: true },
        { id: 'ms_3', text: 'Diseñar landing minimalista en negro', done: false },
        { id: 'ms_4', text: 'Publicar dominio y compartir link', done: false },
      ],
    },
    {
      id: 'proj_2',
      name: 'Preparación torneo BJJ No-Gi',
      tag: 'MMA / Lucha',
      targetDate: offsetDaysISO(35),
      milestones: [
        { id: 'ms_5', text: 'Definir gameplan de derribo y pase', done: true },
        { id: 'ms_6', text: 'Completar 4 semanas de sparring específico', done: false },
        { id: 'ms_7', text: 'Ajustar peso objetivo con MacroFactor', done: false },
      ],
    },
  ];
}

export function createInitialRadarEvents() {
  return [
    {
      id: 'ev_1',
      title: 'UFC Main Card',
      date: offsetDaysISO(4),
      time: '22:00',
      category: 'deporte',
      notes: 'Ver peleas estelares y anotar detalles de grappling.',
    },
    {
      id: 'ev_2',
      title: 'Escapada de fin de semana',
      date: offsetDaysISO(15),
      time: '09:00',
      category: 'viaje',
      notes: 'Armar mochila la noche anterior.',
    },
  ];
}
