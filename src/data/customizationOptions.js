export const ACCENT_PALETTE = [
  {
    id: 'emerald',
    label: 'Esmeralda',
    hex: '#34D399',
    dotClass: 'bg-emerald-400',
    accentBg: 'bg-emerald-500/12',
    accentText: 'text-emerald-400',
    chipClass: 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300',
    badgeClass: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
  },
  {
    id: 'sky',
    label: 'Celeste',
    hex: '#38BDF8',
    dotClass: 'bg-sky-400',
    accentBg: 'bg-sky-500/12',
    accentText: 'text-sky-400',
    chipClass: 'border-sky-500/40 bg-sky-500/12 text-sky-300',
    badgeClass: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
  },
  {
    id: 'violet',
    label: 'Violeta',
    hex: '#A78BFA',
    dotClass: 'bg-violet-400',
    accentBg: 'bg-violet-500/12',
    accentText: 'text-violet-400',
    chipClass: 'border-violet-500/40 bg-violet-500/12 text-violet-300',
    badgeClass: 'border-violet-500/25 bg-violet-500/10 text-violet-300',
  },
  {
    id: 'rose',
    label: 'Rosa',
    hex: '#FB7185',
    dotClass: 'bg-rose-400',
    accentBg: 'bg-rose-500/12',
    accentText: 'text-rose-400',
    chipClass: 'border-rose-500/40 bg-rose-500/12 text-rose-300',
    badgeClass: 'border-rose-500/25 bg-rose-500/10 text-rose-300',
  },
  {
    id: 'amber',
    label: 'Ámbar',
    hex: '#FBBF24',
    dotClass: 'bg-amber-400',
    accentBg: 'bg-amber-500/12',
    accentText: 'text-amber-400',
    chipClass: 'border-amber-500/40 bg-amber-500/12 text-amber-300',
    badgeClass: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
  },
  {
    id: 'cyan',
    label: 'Cian',
    hex: '#22D3EE',
    dotClass: 'bg-cyan-400',
    accentBg: 'bg-cyan-500/12',
    accentText: 'text-cyan-400',
    chipClass: 'border-cyan-500/40 bg-cyan-500/12 text-cyan-300',
    badgeClass: 'border-cyan-500/25 bg-cyan-500/10 text-cyan-300',
  },
  {
    id: 'fuchsia',
    label: 'Fucsia',
    hex: '#E879F9',
    dotClass: 'bg-fuchsia-400',
    accentBg: 'bg-fuchsia-500/12',
    accentText: 'text-fuchsia-400',
    chipClass: 'border-fuchsia-500/40 bg-fuchsia-500/12 text-fuchsia-300',
    badgeClass: 'border-fuchsia-500/25 bg-fuchsia-500/10 text-fuchsia-300',
  },
  {
    id: 'orange',
    label: 'Naranja',
    hex: '#FB923C',
    dotClass: 'bg-orange-400',
    accentBg: 'bg-orange-500/12',
    accentText: 'text-orange-400',
    chipClass: 'border-orange-500/40 bg-orange-500/12 text-orange-300',
    badgeClass: 'border-orange-500/25 bg-orange-500/10 text-orange-300',
  },
  {
    id: 'lime',
    label: 'Lima',
    hex: '#A3E635',
    dotClass: 'bg-lime-400',
    accentBg: 'bg-lime-500/12',
    accentText: 'text-lime-400',
    chipClass: 'border-lime-500/40 bg-lime-500/12 text-lime-300',
    badgeClass: 'border-lime-500/25 bg-lime-500/10 text-lime-300',
  },
  {
    id: 'zinc',
    label: 'Grafito',
    hex: '#A1A1AA',
    dotClass: 'bg-zinc-400',
    accentBg: 'bg-zinc-500/15',
    accentText: 'text-zinc-300',
    chipClass: 'border-zinc-500/40 bg-zinc-500/15 text-zinc-200',
    badgeClass: 'border-zinc-500/25 bg-zinc-500/12 text-zinc-300',
  },
];

export const FINANCE_ICON_CHOICES = [
  { id: 'ShoppingCart', label: 'Súper' },
  { id: 'Coffee', label: 'Café' },
  { id: 'Utensils', label: 'Comida' },
  { id: 'Car', label: 'Transporte' },
  { id: 'HeartPulse', label: 'Salud' },
  { id: 'Dumbbell', label: 'Entreno' },
  { id: 'Home', label: 'Hogar' },
  { id: 'Sparkles', label: 'Ocio' },
  { id: 'Laptop', label: 'Tech' },
  { id: 'BookOpen', label: 'Estudio' },
  { id: 'Plane', label: 'Viajes' },
  { id: 'Gift', label: 'Regalos' },
  { id: 'CreditCard', label: 'Tarjeta' },
  { id: 'Zap', label: 'Servicios' },
  { id: 'Smartphone', label: 'Celular' },
  { id: 'Tag', label: 'Etiqueta' },
];

export function getAccentById(id) {
  return ACCENT_PALETTE.find((a) => a.id === id) || ACCENT_PALETTE[0];
}

export function guessAccentIdFromClasses(str = '') {
  for (const acc of ACCENT_PALETTE) {
    if (str.includes(acc.id)) return acc.id;
  }
  return 'zinc';
}
