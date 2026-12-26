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
import { PAYMENT_METHOD_KINDS } from '../utils/walletParser.js';
import { createId } from '../utils/storage.js';

const KIND_ICONS = {
  billetera: Smartphone,
  tarjeta: CreditCard,
  cuenta: Landmark,
  efectivo: Banknote,
  otro: Wallet,
};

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
  });
  const [newForm, setNewForm] = useState({
    label: '',
    kind: 'tarjeta',
    detail: '',
    color: 'violet',
  });

  const startEdit = (m) => {
    setEditingId(m.id);
    setEditDraft({
      label: m.label || '',
      kind: m.kind || 'billetera',
      detail: m.detail || '',
      color: guessAccentIdFromClasses(m.badgeClass),
    });
  };

  const handleSaveEdit = (id) => {
    const label = editDraft.label.trim();
    if (!label) return;
    const acc = getAccentById(editDraft.color);
    setPaymentMethods((prev) =>
      (prev || []).map((m) =>
        m.id === id
          ? {
              ...m,
              label,
              short: makeShortLabel(label),
              kind: editDraft.kind || 'otro',
              detail: editDraft.detail.trim(),
              badgeClass: acc.badgeClass,
            }
          : m
      )
    );
    setEditingId(null);
    onNotify?.('Método de pago actualizado.');
  };

  const handleAdd = (e) => {
    e.preventDefault();
    const label = newForm.label.trim();
    if (!label) return;
    const acc = getAccentById(newForm.color);
    const next = {
      id: createId('pm'),
      label,
      short: makeShortLabel(label),
      kind: newForm.kind || 'otro',
      detail: newForm.detail.trim(),
      badgeClass: acc.badgeClass,
    };
    setPaymentMethods((prev) => [...(prev || []), next]);
    setNewForm({
      label: '',
      kind: newForm.kind,
      detail: '',
      color: newForm.color,
    });
    onNotify?.(`Método "${label}" agregado.`);
  };

  const handleDelete = (id) => {
    if ((paymentMethods || []).length <= 1) return;
    setPaymentMethods((prev) => (prev || []).filter((m) => m.id !== id));
    if (editingId === id) setEditingId(null);
    onNotify?.('Método de pago eliminado.');
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {(paymentMethods || []).map((m) => {
          const Icon = KIND_ICONS[m.kind] || Wallet;
          const isEditing = editingId === m.id;
          const kindLabel =
            PAYMENT_METHOD_KINDS.find((k) => k.id === m.kind)?.label || 'Otro';

          return (
            <div
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#19191E] bg-[#08080A] px-3.5 py-2.5"
            >
              {isEditing ? (
                <div className="flex flex-wrap items-center gap-2 flex-1">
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
                    placeholder="Cuenta / últimos 4 (opc.)"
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
              ) : (
                <>
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${m.badgeClass}`}
                    >
                      <Icon className="h-4 w-4" strokeWidth={1.8} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm text-zinc-100 truncate">
                        {m.label}
                      </p>
                      <p className="text-[11px] text-zinc-500 truncate">
                        {kindLabel}
                        {m.detail ? ` · ${m.detail}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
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
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Add new payment method */}
      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-3 border-t border-[#17171C]"
      >
        <input
          type="text"
          required
          placeholder="Nuevo método (ej. Visa Galicia, Brubank, Lemon...)"
          value={newForm.label}
          onChange={(e) => setNewForm((p) => ({ ...p, label: e.target.value }))}
          className="sm:col-span-4 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
        />
        <select
          value={newForm.kind}
          onChange={(e) => setNewForm((p) => ({ ...p, kind: e.target.value }))}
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
          placeholder="Cuenta / últimos 4 (opcional)"
          value={newForm.detail}
          onChange={(e) =>
            setNewForm((p) => ({ ...p, detail: e.target.value }))
          }
          className="sm:col-span-2 rounded-xl border border-[#222228] bg-[#060608] px-3 py-2 text-base sm:text-xs text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-zinc-500"
        />
        <select
          value={newForm.color}
          onChange={(e) => setNewForm((p) => ({ ...p, color: e.target.value }))}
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
      </form>
    </div>
  );
}
