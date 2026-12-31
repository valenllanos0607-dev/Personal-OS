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
