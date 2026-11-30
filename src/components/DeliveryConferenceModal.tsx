import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import { formatDateTimeCV } from '../domain/deliveryNotes';
import {
  buildInitialDeliveryItems,
  computeDeliveryDivergence,
  hasItemDivergence,
  validateDeliveryCompletion,
} from '../domain/deliveries';
import { ORDER_SHIFT_LABELS } from '../domain/orders';
import { completeOrderDelivery } from '../services/ordersService';
import { formatDateCV, type Order, type OrderItem } from '../types/domain';
import { SignatureCanvas } from './SignatureCanvas';

interface DeliveryDraft {
  items: {
    productId: string;
    deliveredQty: number;
    divergenceNote: string;
  }[];
  receivedBy: string;
  signature: string;
  updatedAt: string;
}

interface DeliveryConferenceModalProps {
  order: Order | null;
  uid: string;
  onClose: () => void;
  onCompleted: (result: { orderCode: string; queuedOffline: boolean }) => void;
}

function getDraftStorageKey(uid: string, orderId: string): string {
  return `pao_em_ordem_delivery_draft_${uid}_${orderId}`;
}

export function DeliveryConferenceModal({
  order,
  uid,
  onClose,
  onCompleted,
}: DeliveryConferenceModalProps) {
  const [items, setItems] = useState<OrderItem[]>([]);
  const [receivedBy, setReceivedBy] = useState('');
  const [signature, setSignature] = useState('');
  const [draftRestored, setDraftRestored] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isReadOnly = order?.status === 'entregue';

  useEffect(() => {
    if (!order) return;
    setFormError(null);
    setSubmitting(false);
    setDraftRestored(false);

    if (order.status === 'entregue') {
      setItems(buildInitialDeliveryItems(order.items));
      setReceivedBy(order.receivedBy || '');
      setSignature(order.signature || '');
      return;
    }

    const baseItems = buildInitialDeliveryItems(order.items);
    const key = getDraftStorageKey(uid, order.id);

    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const draft = JSON.parse(raw) as DeliveryDraft;
        const draftMap = new Map(draft.items?.map((d) => [d.productId, d]) || []);
        const merged = baseItems.map((it) => {
          const saved = draftMap.get(it.productId);
          if (!saved) return it;
          return {
            ...it,
            deliveredQty:
              typeof saved.deliveredQty === 'number' && saved.deliveredQty >= 0
                ? saved.deliveredQty
                : it.deliveredQty,
            divergenceNote: saved.divergenceNote ?? '',
          };
        });
        setItems(merged);
        setReceivedBy(draft.receivedBy ?? '');
        setSignature(draft.signature ?? '');
        setDraftRestored(true);
        return;
      }
    } catch {
      // ignore corrupted local draft
    }

    setItems(baseItems);
    setReceivedBy('');
    setSignature('');
  }, [order, uid]);

  // Autosave no localStorage enquanto estiver em conferência
  useEffect(() => {
    if (!order || isReadOnly || items.length === 0) return;
    const key = getDraftStorageKey(uid, order.id);
    const draft: DeliveryDraft = {
      items: items.map((it) => ({
        productId: it.productId,
        deliveredQty: it.deliveredQty ?? it.qty,
        divergenceNote: it.divergenceNote ?? '',
      })),
      receivedBy,
      signature,
      updatedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(key, JSON.stringify(draft));
    } catch {
      // ignore storage quota errors
    }
  }, [order, uid, isReadOnly, items, receivedBy, signature]);

  if (!order) return null;

  const hasAnyDivergence = computeDeliveryDivergence(items);

  const handleStepDelivered = (productId: string, delta: number) => {
    if (isReadOnly) return;
    setItems((prev) =>
      prev.map((it) => {
        if (it.productId !== productId) return it;
        const current = it.deliveredQty ?? it.qty;
        const next = Math.max(0, current + delta);
        return {
          ...it,
          deliveredQty: next,
          divergenceNote: next === it.qty ? '' : it.divergenceNote,
        };
      })
    );
  };

  const handleSetDelivered = (productId: string, rawValue: string) => {
    if (isReadOnly) return;
    const parsed = rawValue === '' ? 0 : Number(rawValue);
    const safeVal = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    setItems((prev) =>
      prev.map((it) => {
        if (it.productId !== productId) return it;
        return {
          ...it,
          deliveredQty: safeVal,
          divergenceNote: safeVal === it.qty ? '' : it.divergenceNote,
        };
      })
    );
  };

  const handleNoteChange = (productId: string, note: string) => {
    if (isReadOnly) return;
    setItems((prev) =>
      prev.map((it) => (it.productId === productId ? { ...it, divergenceNote: note } : it))
    );
  };

  const handleComplete = async () => {
    if (isReadOnly || submitting) return;

    const validation = validateDeliveryCompletion(items, receivedBy, signature);
    if (!validation.ok) {
      setFormError(validation.reason || 'Verifique os dados da conferência.');
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      const result = await completeOrderDelivery(order.id, {
        items,
        hasDivergence: hasAnyDivergence,
        receivedBy,
        receivedAt: new Date().toISOString(),
        signature,
      });

      try {
        localStorage.removeItem(getDraftStorageKey(uid, order.id));
      } catch {
        // ignore
      }

      onCompleted({
        orderCode: order.code,
        queuedOffline: result.queuedOffline,
      });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Não foi possível concluir a entrega.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delivery-modal-title"
    >
      <div className="w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-2xl border border-stone-200 max-h-[94vh] flex flex-col">
        {/* Cabeçalho */}
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-stone-500 font-mono-tabular">
              {order.code} · {formatDateCV(order.deliveryDate)} · {ORDER_SHIFT_LABELS[order.shift]} · {order.route || '—'}
            </p>
            <h2 id="delivery-modal-title" className="text-lg font-bold text-stone-900 truncate">
              {order.clientName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-500 hover:text-stone-900 rounded-xl cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo */}
        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          {isReadOnly && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Entrega concluída (só leitura)</p>
                <p className="text-xs mt-0.5">
                  Recebido por <strong>{order.receivedBy}</strong> em{' '}
                  <span className="font-mono-tabular">{formatDateTimeCV(order.receivedAt)}</span>
                </p>
              </div>
            </div>
          )}

          {!isReadOnly && draftRestored && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
              <Info className="w-4 h-4 shrink-0" />
              <span>Rascunho local recuperado automaticamente.</span>
            </div>
          )}

          {formError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm flex items-start gap-2.5"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span className="break-words">{formError}</span>
            </div>
          )}

          {/* Lista de Artigos para Conferência */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-stone-700">
                Conferência de artigos ({items.length})
              </h3>
              {hasAnyDivergence && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Com divergência</span>
                </span>
              )}
            </div>

            <div className="space-y-2.5">
              {items.map((item) => {
                const delivered = item.deliveredQty ?? item.qty;
                const divergent = hasItemDivergence(item);

                return (
                  <div
                    key={item.productId}
                    className={`rounded-2xl border p-3.5 space-y-3 transition-colors ${
                      divergent
                        ? 'border-red-300 bg-red-50/70'
                        : 'border-stone-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-stone-900">
                          {item.productName}
                        </p>
                        <p className="text-xs text-stone-600 font-mono-tabular">
                          Encomendado: <strong>{item.qty}</strong> {item.unit}
                        </p>
                      </div>

                      {isReadOnly ? (
                        <div className="text-right font-mono-tabular">
                          <p className="text-sm font-bold text-stone-900">
                            Entregue: {delivered} {item.unit}
                          </p>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between sm:justify-end gap-1.5">
                          <span className="text-xs font-medium text-stone-600 sm:hidden">
                            Entregue:
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleStepDelivered(item.productId, -1)}
                              aria-label={`Diminuir entregue de ${item.productName}`}
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-stone-100 hover:bg-stone-200 text-stone-900 rounded-xl transition-colors cursor-pointer"
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <input
                              type="number"
                              inputMode="numeric"
                              min="0"
                              step="1"
                              aria-label={`Quantidade entregue de ${item.productName}`}
                              value={delivered}
                              onChange={(e) =>
                                handleSetDelivered(item.productId, e.target.value)
                              }
                              className={`w-20 min-h-[44px] px-2 py-1.5 bg-white border rounded-xl text-sm font-mono-tabular font-bold text-center focus:outline-none focus:ring-2 ${
                                divergent
                                  ? 'border-red-400 text-red-900 focus:ring-red-500/30'
                                  : 'border-stone-300 text-stone-900 focus:ring-amber-700/30'
                              }`}
                            />
                            <button
                              type="button"
                              onClick={() => handleStepDelivered(item.productId, 1)}
                              aria-label={`Aumentar entregue de ${item.productName}`}
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-stone-100 hover:bg-stone-200 text-stone-900 rounded-xl transition-colors cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {divergent && (
                      <div className="space-y-2 pt-2 border-t border-red-200">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-red-800">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>
                            Divergência detetada: pedido {item.qty}, entregue {delivered}
                          </span>
                        </div>

                        {isReadOnly ? (
                          <p className="text-xs text-red-900 bg-white/80 border border-red-200 rounded-xl px-3 py-2">
                            Motivo: {item.divergenceNote || '—'}
                          </p>
                        ) : (
                          <div>
                            <label
                              htmlFor={`div-note-${item.productId}`}
                              className="block text-xs font-semibold text-red-900 mb-1"
                            >
                              Motivo da divergência (obrigatório) *
                            </label>
                            <input
                              id={`div-note-${item.productId}`}
                              type="text"
                              maxLength={180}
                              value={item.divergenceNote || ''}
                              onChange={(e) =>
                                handleNoteChange(item.productId, e.target.value)
                              }
                              placeholder="Ex: Falta de produto, devolução, quantidade ajustada..."
                              className="w-full min-h-[44px] px-3 py-2 bg-white border border-red-300 rounded-xl text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recebido por */}
          <div>
            <label
              htmlFor="received-by"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              Recebido por (obrigatório, mín. 2 caracteres) *
            </label>
            <input
              id="received-by"
              type="text"
              maxLength={120}
              disabled={isReadOnly}
              value={receivedBy}
              onChange={(e) => setReceivedBy(e.target.value)}
              placeholder="Nome de quem recebeu a encomenda"
              className="w-full min-h-[44px] px-3.5 py-2 bg-stone-50 border border-stone-300 rounded-xl text-sm disabled:opacity-75 focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
            />
          </div>

          {/* Assinatura */}
          {isReadOnly ? (
            signature ? (
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-stone-700">
                  Assinatura recolhida
                </span>
                <div className="border border-stone-200 rounded-xl p-2 bg-white inline-block">
                  <img
                    src={signature}
                    alt={`Assinatura de ${receivedBy}`}
                    className="max-h-32 w-auto"
                  />
                </div>
              </div>
            ) : (
              <p className="text-xs text-stone-500">Sem assinatura recolhida.</p>
            )
          ) : (
            <SignatureCanvas value={signature} onChange={setSignature} />
          )}
        </div>

        {/* Rodapé */}
        <div className="px-5 py-4 border-t border-stone-200 bg-stone-50/80 rounded-b-2xl">
          {isReadOnly ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[48px] px-4 py-2.5 bg-stone-900 hover:bg-stone-800 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Fechar
            </button>
          ) : (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] px-4 py-2.5 bg-white border border-stone-300 hover:bg-stone-100 text-stone-800 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleComplete}
                className={`flex-1 min-h-[48px] px-5 py-2.5 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${
                  hasAnyDivergence
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>A concluir...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {hasAnyDivergence
                        ? 'Concluir entrega com divergência'
                        : 'Concluir entrega'}
                    </span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
