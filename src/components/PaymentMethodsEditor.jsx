import { useState } from 'react';
import {
  Banknote,
  CreditCard,
  Landmark,
  Pencil,
  Plus,
  Smartphone,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  ACCENT_PALETTE,
  getAccentById,
  guessAccentIdFromClasses,
} from '../data/customizationOptions.js';
import {
  ASSIGNED_CARD_TYPES,
  PAYMENT_METHOD_KINDS,
  formatAssignedCardLabel,
} from '../utils/paymentMethods.js';
import { createId } from '../utils/storage.js';

const KIND_ICONS = {
  billetera: Smartphone,
  tarjeta: CreditCard,
  cuenta: Landmark,
  efectivo: Banknote,
  otro: Wallet,
};

function supportsAssignedCards(kind) {
  return kind === 'billetera' || kind === 'cuenta' || kind === 'otro';
}

function makeShortLabel(label) {
  const trimmed = label.trim();
  if (trimmed.length <= 14) return trimmed;
  return `${trimmed.slice(0, 12)}…`;
}

export default function PaymentMethodsEditor({
  paymentMethods = [],
  setPaymentMethods,
  onNotify,
}) {
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({
    label: '',
    kind: 'billetera',
    detail: '',
    color: 'sky',
    hasCard: false,
  });

  // Inline "add card to specific account" state
  const [addingCardForId, setAddingCardForId] = useState(null);
  const [cardDraft, setCardDraft] = useState({
    label: '',
    cardType: 'debito',
    last4: '',
  });

  // Add new payment method form
  const [newForm, setNewForm] = useState({
    label: '',
    kind: 'billetera',
    detail: '',
    color: 'sky',
    hasCard: false,
    cardLabel: '',
    cardType: 'debito',
    cardLast4: '',
  });

  const startEdit = (m) => {
    setEditingId(m.id);
    setEditDraft({
      label: m.label || '',
      kind: m.kind || 'billetera',
      detail: m.detail || '',
      color: guessAccentIdFromClasses(m.badgeClass),
      hasCard: Boolean(m.hasCard || (m.cards && m.cards.length > 0)),
    });
  };

  const handleSaveEdit = (id) => {
    const label = editDraft.label.trim();
    if (!label) return;
    const acc = getAccentById(editDraft.color);
    setPaymentMethods((prev) =>
      (prev || []).map((m) => {
        if (m.id !== id) return m;
        const canHaveCards = supportsAssignedCards(editDraft.kind);
        const keepHasCard = canHaveCards ? Boolean(editDraft.hasCard) : editDraft.kind === 'tarjeta';
        return {
          ...m,
          label,
          short: makeShortLabel(label),
          kind: editDraft.kind || 'otro',
          detail: editDraft.detail.trim(),
          hasCard: keepHasCard,
          cards: keepHasCard ? m.cards || [] : [],
          badgeClass: acc.badgeClass,
        };
      })
    );
    setEditingId(null);
    onNotify?.('Método de pago actualizado.');
  };

  const handleAddCardToMethod = (methodId, e) => {
    e.preventDefault();
    const cleanLabel = cardDraft.label.trim();
    const typeLabel =
      ASSIGNED_CARD_TYPES.find((t) => t.id === cardDraft.cardType)?.label ||
      'Débito';
    const last4 = cardDraft.last4.replace(/\D/g, '').slice(-4);
    const finalLabel = cleanLabel || `Tarjeta ${typeLabel}`;

    const newCard = {
      id: createId('card'),
      label: finalLabel,
      cardType: cardDraft.cardType || 'debito',
      last4,
    };

    setPaymentMethods((prev) =>
      (prev || []).map((m) =>
        m.id === methodId
          ? {
              ...m,
              hasCard: true,
              cards: [...(m.cards || []), newCard],
            }
          : m
      )
    );
    setCardDraft({ label: '', cardType: 'debito', last4: '' });
    setAddingCardForId(null);
    onNotify?.('Tarjeta asignada a la cuenta.');
  };

  const handleRemoveCardFromMethod = (methodId, cardId) => {
    setPaymentMethods((prev) =>
      (prev || []).map((m) => {
        if (m.id !== methodId) return m;
        const nextCards = (m.cards || []).filter((c) => c.id !== cardId);
        return {
          ...m,
          cards: nextCards,
          hasCard: nextCards.length > 0,
        };
      })
    );
    onNotify?.('Tarjeta quitada de la cuenta.');
  };

  const handleAdd = (e) => {
    e.preventDefault();
    const label = newForm.label.trim();
    if (!label) return;
    const acc = getAccentById(newForm.color);
    const canHaveCards = supportsAssignedCards(newForm.kind);
    const initialCards = [];

    if (canHaveCards && newForm.hasCard) {
      const typeLabel =
        ASSIGNED_CARD_TYPES.find((t) => t.id === newForm.cardType)?.label ||
        'Débito';
      const last4 = newForm.cardLast4.replace(/\D/g, '').slice(-4);
      initialCards.push({
        id: createId('card'),
        label: newForm.cardLabel.trim() || `${label} ${typeLabel}`,
        cardType: newForm.cardType || 'debito',
        last4,
      });
    }

    const next = {
      id: createId('pm'),
      label,
      short: makeShortLabel(label),
      kind: newForm.kind || 'otro',
      detail: newForm.detail.trim(),
      hasCard: canHaveCards ? Boolean(newForm.hasCard) : newForm.kind === 'tarjeta',
      cards: initialCards,
      badgeClass: acc.badgeClass,
    };

    setPaymentMethods((prev) => [...(prev || []), next]);
    setNewForm({
      label: '',
      kind: newForm.kind,
      detail: '',
      color: newForm.color,
      hasCard: false,
      cardLabel: '',
      cardType: 'debito',
      cardLast4: '',
    });
    onNotify?.(`Método "${label}" agregado.`);
  };

  const handleDelete = (id) => {
    if ((paymentMethods || []).length <= 1) return;
    setPaymentMethods((prev) => (prev || []).filter((m) => m.id !== id));
    if (editingId === id) setEditingId(null);
    if (addingCardForId === id) setAddingCardForId(null);
    onNotify?.('Método de pago eliminado.');
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        {(paymentMethods || []).map((m) => {
          const Icon = KIND_ICONS[m.kind] || Wallet;
          const isEditing = editingId === m.id;
          const isAddingCard = addingCardForId === m.id;
          const kindLabel =
            PAYMENT_METHOD_KINDS.find((k) => k.id === m.kind)?.label || 'Otro';
          const canHaveCards = supportsAssignedCards(m.kind);
          const assignedCards = Array.isArray(m.cards) ? m.cards : [];
          const hasAssignedCard = Boolean(m.hasCard || assignedCards.length > 0);

          return (
            <div
              key={m.id}
              className="rounded-xl border border-[#19191E] bg-[#08080A] px-3.5 py-3 space-y-2.5"
            >
              {isEditing ? (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={editDraft.label}
                      onChange={(e) =>
                        setEditDraft((p) => ({ ...p, label: e.target.value }))
                      }
                      placeholder="Nombre"
                      className="flex-1 min-w-[130px] rounded-lg border border-[#2A2A34] bg-[#0F0F13] px-2.5 py-1.5 text-base sm:text-xs text-white outline-none"
                    />
                    <select
                      value={editDraft.kind}
                      onChange={(e) =>
                        setEditDraft((p) => ({ ...p, kind: e.target.value }))
                      }
                      className="rounded-lg border border-[#2A2A34] bg-[#0F0F13] px-2 py-1.5 text-xs text-zinc-200 outline-none"
                    >
                      {PAYMENT_METHOD_KINDS.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={editDraft.detail}
                      onChange={(e) =>
                        setEditDraft((p) => ({ ...p, detail: e.target.value }))
                      }
                      placeholder="CBU / Alias / Nota (opc.)"
                      className="w-40 rounded-lg border border-[#2A2A34] bg-[#0F0F13] px-2.5 py-1.5 text-base sm:text-xs text-zinc-200 placeholder:text-zinc-600 outline-none"
                    />
                    <select
                      value={editDraft.color}
                      onChange={(e) =>
                        setEditDraft((p) => ({ ...p, color: e.target.value }))
                      }
                      className="rounded-lg border border-[#2A2A34] bg-[#0F0F13] px-2 py-1.5 text-xs text-zinc-200 outline-none"
                    >
                      {ACCENT_PALETTE.map((col) => (
                        <option key={col.id} value={col.id}>
                          {col.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {supportsAssignedCards(editDraft.kind) ? (
                      <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editDraft.hasCard}
                          onChange={(e) =>
                            setEditDraft((p) => ({
                              ...p,
                              hasCard: e.target.checked,
                            }))
                          }
                          className="accent-white rounded"
                        />
                        <span>Esta cuenta tiene tarjeta asignada</span>
                      </label>
                    ) : (
                      <span />
                    )}

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(m.id)}
                        className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium text-black cursor-pointer"
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-lg p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${m.badgeClass}`}
                      >
                        <Icon className="h-4 w-4" strokeWidth={1.8} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm text-zinc-100 truncate">
                            {m.label}
                          </p>
                          {canHaveCards && (
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] ${
                                hasAssignedCard
                                  ? 'border-violet-500/25 bg-violet-500/10 text-violet-300'
                                  : 'border-[#22222A] bg-[#121216] text-zinc-500'
                              }`}
                            >
                              {hasAssignedCard
                                ? assignedCards.length > 0
                                  ? `${assignedCards.length} ${
                                      assignedCards.length === 1
                                        ? 'tarjeta'
                                        : 'tarjetas'
                                    }`
                                  : 'Con tarjeta'
                                : 'Sin tarjeta'}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-500 truncate">
                          {kindLabel}
                          {m.detail ? ` · ${m.detail}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {canHaveCards && (
                        <button
                          type="button"
                          onClick={() => {
                            setAddingCardForId(isAddingCard ? null : m.id);
                            setCardDraft({
                              label: '',
                              cardType: 'debito',
                              last4: '',
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#24242E] bg-[#121216] px-2 py-1 text-[11px] text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
                          title="Asignar tarjeta a esta cuenta"
                        >
                          <CreditCard className="h-3 w-3 text-violet-400" />
                          <span>
                            {assignedCards.length > 0
                              ? '+ Tarjeta'
                              : 'Asignar tarjeta'}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => startEdit(m)}
                        className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
                        aria-label="Editar método de pago"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      {paymentMethods.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDelete(m.id)}
                          className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                          aria-label="Eliminar método de pago"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Assigned Cards specifically linked to this account */}
                  {canHaveCards && assignedCards.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pl-11">
                      {assignedCards.map((card) => (
                        <span
                          key={card.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#242430] bg-[#101016] px-2.5 py-1 text-[11px] text-zinc-200"
                        >
                          <CreditCard className="h-3 w-3 text-violet-400 shrink-0" />
                          <span className="mono-num">
                            {formatAssignedCardLabel(card)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleRemoveCardFromMethod(m.id, card.id)
                            }
                            aria-label="Quitar tarjeta"
                            className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Inline Add Card Form for this account */}
                  {isAddingCard && (
                    <form
                      onSubmit={(e) => handleAddCardToMethod(m.id, e)}
                      className="ml-0 sm:ml-11 grid grid-cols-1 sm:grid-cols-12 gap-2 rounded-xl border border-[#22222C] bg-[#0D0D12] p-2.5"
                    >
                      <input
                        type="text"
                        placeholder={`Ej. Visa ${m.short}, Mastercard Prepaga`}
                        value={cardDraft.label}
                        onChange={(e) =>
                          setCardDraft((p) => ({ ...p, label: e.target.value }))
                        }
                        className="sm:col-span-5 rounded-lg border border-[#262630] bg-[#070709] px-2.5 py-1.5 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
                      />
                      <select
                        value={cardDraft.cardType}
                        onChange={(e) =>
                          setCardDraft((p) => ({
                            ...p,
                            cardType: e.target.value,
                          }))
                        }
                        className="sm:col-span-3 rounded-lg border border-[#262630] bg-[#070709] px-2 py-1.5 text-xs text-zinc-200 outline-none"
                      >
                        {ASSIGNED_CARD_TYPES.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        maxLength={4}
                        inputMode="numeric"
                        placeholder="Últ. 4"
                        value={cardDraft.last4}
                        onChange={(e) =>
                          setCardDraft((p) => ({
                            ...p,
                            last4: e.target.value.replace(/\D/g, '').slice(0, 4),
                          }))
                        }
                        className="mono-num sm:col-span-2 rounded-lg border border-[#262630] bg-[#070709] px-2.5 py-1.5 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
                      />
                      <button
                        type="submit"
                        className="sm:col-span-2 rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
                      >
                        Asignar
                      </button>
                    </form>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Add new payment method */}
      <form
        onSubmit={handleAdd}
        className="space-y-2.5 pt-3 border-t border-[#17171C]"
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            required
            placeholder="Nuevo método (ej. Galicia, Brubank, Lemon...)"
            value={newForm.label}
            onChange={(e) =>
              setNewForm((p) => ({ ...p, label: e.target.value }))
            }
            className="sm:col-span-4 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
          />
          <select
            value={newForm.kind}
            onChange={(e) =>
              setNewForm((p) => ({ ...p, kind: e.target.value }))
            }
            className="sm:col-span-2 rounded-xl border border-[#222228] bg-[#060608] px-2.5 py-2 text-xs text-zinc-200 outline-none"
          >
            {PAYMENT_METHOD_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Alias / detalle (opcional)"
            value={newForm.detail}
            onChange={(e) =>
              setNewForm((p) => ({ ...p, detail: e.target.value }))
            }
            className="sm:col-span-2 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-zinc-500"
          />
          <select
            value={newForm.color}
            onChange={(e) =>
              setNewForm((p) => ({ ...p, color: e.target.value }))
            }
            className="sm:col-span-2 rounded-xl border border-[#222228] bg-[#060608] px-2.5 py-2 text-xs text-zinc-200 outline-none"
          >
            {ACCENT_PALETTE.map((col) => (
              <option key={col.id} value={col.id}>
                {col.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-medium text-black hover:opacity-90 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Agregar</span>
          </button>
        </div>

        {/* Optional: Assign card directly when creating a wallet or bank account */}
        {supportsAssignedCards(newForm.kind) && (
          <div className="space-y-2 rounded-xl border border-[#1B1B22] bg-[#07070A] px-3 py-2.5">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={newForm.hasCard}
                onChange={(e) =>
                  setNewForm((p) => ({ ...p, hasCard: e.target.checked }))
                }
                className="accent-white rounded"
              />
              <span>Esta billetera / cuenta bancaria tiene tarjeta asignada</span>
            </label>

            {newForm.hasCard && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                <input
                  type="text"
                  placeholder="Nombre tarjeta (ej. Visa Débito, Mastercard Prepaga)"
                  value={newForm.cardLabel}
                  onChange={(e) =>
                    setNewForm((p) => ({ ...p, cardLabel: e.target.value }))
                  }
                  className="sm:col-span-6 rounded-lg border border-[#24242E] bg-[#0C0C10] px-2.5 py-1.5 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
                />
                <select
                  value={newForm.cardType}
                  onChange={(e) =>
                    setNewForm((p) => ({ ...p, cardType: e.target.value }))
                  }
                  className="sm:col-span-3 rounded-lg border border-[#24242E] bg-[#0C0C10] px-2 py-1.5 text-xs text-zinc-200 outline-none"
                >
                  {ASSIGNED_CARD_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  maxLength={4}
                  inputMode="numeric"
                  placeholder="Últimos 4 (opc.)"
                  value={newForm.cardLast4}
                  onChange={(e) =>
                    setNewForm((p) => ({
                      ...p,
                      cardLast4: e.target.value.replace(/\D/g, '').slice(0, 4),
                    }))
                  }
                  className="mono-num sm:col-span-3 rounded-lg border border-[#24242E] bg-[#0C0C10] px-2.5 py-1.5 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none"
                />
              </div>
            )}
          </div>
        )}
      </form>
    </div>
  );
}
