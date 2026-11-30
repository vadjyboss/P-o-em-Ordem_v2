import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Info,
  ListChecks,
  Loader2,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { formatDateTimeCV } from '../domain/deliveryNotes';
import {
  buildItemsFromPreviousOrder,
  buildItemsFromStandardLines,
  calculateOrderItemSubtotal,
  calculateOrderTotal,
  canEditOrderQuantities,
  ORDER_SHIFT_LABELS,
  ORDER_STATUS_LABELS,
  validateOrderItems,
} from '../domain/orders';
import {
  createOrder,
  getLastOrderForClient,
  getStandardLinesForClient,
  updateOrder,
} from '../services/ordersService';
import {
  formatCVE,
  formatDateCV,
  type Client,
  type Order,
  type OrderItem,
  type OrderShift,
  type Product,
} from '../types/domain';

interface OrderFormModalProps {
  open: boolean;
  uid: string;
  clients: Client[];
  products: Product[];
  defaultDate: string;
  existingOrdersForDate: Pick<Order, 'code'>[];
  editingOrder: Order | null;
  hasDeliveryNote: boolean;
  onClose: () => void;
}

export function OrderFormModal({
  open,
  uid,
  clients,
  products,
  defaultDate,
  existingOrdersForDate,
  editingOrder,
  hasDeliveryNote,
  onClose,
}: OrderFormModalProps) {
  const [clientId, setClientId] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(defaultDate);
  const [shift, setShift] = useState<OrderShift>('manha');
  const [items, setItems] = useState<OrderItem[]>([]);
  const [notes, setNotes] = useState('');

  const [selectedProductId, setSelectedProductId] = useState('');
  const [addQty, setAddQty] = useState('1');

  const [shortcutLoading, setShortcutLoading] = useState<'last' | 'standard' | null>(null);
  const [shortcutNotice, setShortcutNotice] = useState<{
    type: 'info' | 'success';
    text: string;
  } | null>(null);

  const [formError, setFormError] = useState<string | null>(null);
  const [savingTarget, setSavingTarget] = useState<'rascunho' | 'confirmada' | 'save' | null>(
    null
  );

  const activeClients = useMemo(
    () => clients.filter((c) => c.active || c.id === editingOrder?.clientId),
    [clients, editingOrder?.clientId]
  );

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);

  const productsById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) {
      map.set(p.id, p);
    }
    return map;
  }, [products]);

  const availableProductsToAdd = useMemo(() => {
    const usedIds = new Set(items.map((it) => it.productId));
    return activeProducts.filter((p) => !usedIds.has(p.id));
  }, [activeProducts, items]);

  const isEditing = Boolean(editingOrder);
  const isReadOnly = editingOrder
    ? !canEditOrderQuantities(editingOrder.status, hasDeliveryNote)
    : false;
  const isConfirmedEditable = editingOrder?.status === 'confirmada' && !hasDeliveryNote;
  const canEditHeaderFields = !isReadOnly && !isConfirmedEditable;

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setShortcutNotice(null);
    setSavingTarget(null);
    setShortcutLoading(null);

    if (editingOrder) {
      setClientId(editingOrder.clientId);
      setDeliveryDate(editingOrder.deliveryDate);
      setShift(editingOrder.shift);
      setItems(editingOrder.items.map((it) => ({ ...it })));
      setNotes(editingOrder.notes || '');
    } else {
      const firstClient = activeClients[0]?.id ?? '';
      setClientId(firstClient);
      setDeliveryDate(defaultDate);
      setShift('manha');
      setItems([]);
      setNotes('');
    }
    setSelectedProductId('');
    setAddQty('1');
  }, [open, editingOrder, defaultDate]);

  useEffect(() => {
    if (availableProductsToAdd.length > 0) {
      if (!selectedProductId || !availableProductsToAdd.some((p) => p.id === selectedProductId)) {
        setSelectedProductId(availableProductsToAdd[0].id);
      }
    } else {
      setSelectedProductId('');
    }
  }, [availableProductsToAdd, selectedProductId]);

  if (!open) return null;

  const selectedClient = clients.find((c) => c.id === clientId);
  const total = calculateOrderTotal(items);

  const handleRepeatLastOrder = async () => {
    if (!clientId || shortcutLoading || isReadOnly) return;
    setShortcutLoading('last');
    setShortcutNotice(null);
    setFormError(null);
    try {
      const prev = await getLastOrderForClient(uid, clientId, editingOrder?.id);
      if (!prev) {
        setShortcutNotice({
          type: 'info',
          text: 'Este cliente ainda não tem encomendas anteriores registadas.',
        });
        return;
      }
      const nextItems = buildItemsFromPreviousOrder(prev, productsById);
      if (nextItems.length === 0) {
        setShortcutNotice({
          type: 'info',
          text: 'A última encomenda não possui artigos ativos para carregar.',
        });
        return;
      }
      setItems(nextItems);
      setShortcutNotice({
        type: 'success',
        text: `Carregados ${nextItems.length} artigo(s) da última encomenda (${formatDateCV(prev.deliveryDate)}).`,
      });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Erro ao procurar a última encomenda.'
      );
    } finally {
      setShortcutLoading(null);
    }
  };

  const handleLoadStandardOrder = async () => {
    if (!clientId || shortcutLoading || isReadOnly) return;
    setShortcutLoading('standard');
    setShortcutNotice(null);
    setFormError(null);
    try {
      const lines = await getStandardLinesForClient(uid, clientId);
      const nextItems = buildItemsFromStandardLines(lines, deliveryDate, productsById);
      if (nextItems.length === 0) {
        setShortcutNotice({
          type: 'info',
          text: 'Este cliente não tem quantidades padrão configuradas para este dia.',
        });
        return;
      }
      setItems(nextItems);
      setShortcutNotice({
        type: 'success',
        text: `Carregados ${nextItems.length} artigo(s) da encomenda padrão.`,
      });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Erro ao carregar a encomenda padrão.'
      );
    } finally {
      setShortcutLoading(null);
    }
  };

  const handleAddItem = () => {
    if (isReadOnly || !selectedProductId) return;
    const product = productsById.get(selectedProductId);
    if (!product) return;

    const parsedQty = Number(addQty.replace(',', '.'));
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setFormError('Indique uma quantidade válida maior que zero para adicionar.');
      return;
    }

    if (items.length >= 40) {
      setFormError('Limite máximo de 40 artigos por encomenda atingido.');
      return;
    }

    setFormError(null);
    setItems((prev) => [
      ...prev,
      {
        productId: product.id,
        productName: product.name,
        category: product.category,
        unit: product.unit,
        unitPrice: product.unitPrice,
        qty: parsedQty,
        deliveredQty: null,
        divergenceNote: '',
      },
    ]);
    setAddQty('1');
  };

  const handleUpdateQty = (productId: string, nextQty: number) => {
    if (isReadOnly) return;
    const safeQty = Number.isFinite(nextQty) && nextQty >= 0 ? nextQty : 0;
    setItems((prev) =>
      prev.map((it) => (it.productId === productId ? { ...it, qty: safeQty } : it))
    );
  };

  const handleStepQty = (productId: string, delta: number) => {
    if (isReadOnly) return;
    setItems((prev) =>
      prev.map((it) => {
        if (it.productId !== productId) return it;
        const next = Math.max(1, it.qty + delta);
        return { ...it, qty: next };
      })
    );
  };

  const handleRemoveItem = (productId: string) => {
    if (isReadOnly) return;
    setItems((prev) => prev.filter((it) => it.productId !== productId));
  };

  const handleSave = async (targetStatus: 'rascunho' | 'confirmada') => {
    if (savingTarget || isReadOnly) return;

    if (!clientId || !selectedClient) {
      setFormError('Selecione um cliente.');
      return;
    }
    if (!deliveryDate) {
      setFormError('Indique a data de entrega.');
      return;
    }

    const itemsCheck = validateOrderItems(items);
    if (!itemsCheck.ok) {
      setFormError(itemsCheck.reason || 'Verifique as linhas da encomenda.');
      return;
    }

    setFormError(null);
    setSavingTarget(editingOrder && editingOrder.status === 'confirmada' ? 'save' : targetStatus);

    try {
      if (editingOrder) {
        const finalStatus =
          editingOrder.status === 'confirmada' ? 'confirmada' : targetStatus;
        await updateOrder(uid, editingOrder.id, editingOrder.status, {
          clientId: selectedClient.id,
          clientName: selectedClient.name,
          route: selectedClient.route || '—',
          deliveryDate,
          shift,
          status: finalStatus,
          items,
          notes,
        });
      } else {
        await createOrder(
          uid,
          {
            clientId: selectedClient.id,
            clientName: selectedClient.name,
            route: selectedClient.route || '—',
            deliveryDate,
            shift,
            status: targetStatus,
            items,
            notes,
          },
          existingOrdersForDate
        );
      }
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Não foi possível guardar a encomenda.'
      );
    } finally {
      setSavingTarget(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-modal-title"
    >
      <div className="w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-2xl border border-stone-200 max-h-[94vh] flex flex-col">
        {/* Cabeçalho */}
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between gap-3">
          <div>
            <h2 id="order-modal-title" className="text-lg font-bold text-stone-900">
              {isReadOnly
                ? `Encomenda ${editingOrder?.code}`
                : isEditing
                ? `Editar encomenda ${editingOrder?.code}`
                : 'Nova encomenda'}
            </h2>
            {editingOrder && (
              <p className="text-xs text-stone-500 mt-0.5">
                Estado: <span className="font-semibold text-stone-700">{ORDER_STATUS_LABELS[editingOrder.status]}</span>
                {hasDeliveryNote ? ' · Guia de remessa emitida' : ''}
              </p>
            )}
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
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-start gap-2.5">
              <Info className="w-5 h-5 shrink-0 mt-0.5" />
              <span>
                {hasDeliveryNote
                  ? 'Esta encomenda já tem uma guia de remessa emitida, pelo que está em modo de leitura.'
                  : 'Esta encomenda já não permite alterações por estar em distribuição ou entregue.'}
              </span>
            </div>
          )}

          {isConfirmedEditable && (
            <div className="p-3.5 rounded-xl bg-stone-100 border border-stone-200 text-stone-800 text-xs flex items-start gap-2">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-stone-600" />
              <span>
                Encomenda confirmada (sem guia emitida): pode ajustar quantidades, artigos e notas.
              </span>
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

          {/* Cliente, Data e Turno */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="order-client"
                className="block text-xs font-semibold text-stone-700 mb-1"
              >
                Cliente *
              </label>
              <select
                id="order-client"
                value={clientId}
                disabled={!canEditHeaderFields}
                onChange={(e) => {
                  setClientId(e.target.value);
                  setShortcutNotice(null);
                }}
                className="w-full min-h-[44px] px-3.5 py-2 bg-stone-50 border border-stone-300 rounded-xl text-sm disabled:opacity-70 focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
              >
                <option value="">Selecionar cliente...</option>
                {activeClients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name} ({c.route || '—'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="order-date"
                className="block text-xs font-semibold text-stone-700 mb-1"
              >
                Data de entrega *
              </label>
              <input
                id="order-date"
                type="date"
                value={deliveryDate}
                disabled={!canEditHeaderFields}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 bg-stone-50 border border-stone-300 rounded-xl text-sm font-mono-tabular disabled:opacity-70 focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-stone-700 mb-1">Turno *</span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-stone-100 rounded-xl">
                {(['manha', 'tarde'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={!canEditHeaderFields}
                    onClick={() => setShift(s)}
                    className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed ${
                      shift === s
                        ? 'bg-white text-stone-900 shadow-sm'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {ORDER_SHIFT_LABELS[s]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Atalhos: Repetir última & Carregar padrão */}
          {canEditHeaderFields && (
            <div className="space-y-2.5">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={handleRepeatLastOrder}
                  disabled={!clientId || shortcutLoading !== null}
                  className="flex-1 min-h-[44px] px-3.5 py-2 bg-stone-100 hover:bg-stone-200 disabled:opacity-50 text-stone-800 text-xs font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {shortcutLoading === 'last' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>Repetir última encomenda</span>
                </button>

                <button
                  type="button"
                  onClick={handleLoadStandardOrder}
                  disabled={!clientId || shortcutLoading !== null}
                  className="flex-1 min-h-[44px] px-3.5 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-200 disabled:opacity-50 text-amber-900 text-xs font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {shortcutLoading === 'standard' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ListChecks className="w-4 h-4" />
                  )}
                  <span>Carregar encomenda padrão</span>
                </button>
              </div>

              {shortcutNotice && (
                <div
                  role="status"
                  className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                    shortcutNotice.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-stone-50 border-stone-200 text-stone-700'
                  }`}
                >
                  {shortcutNotice.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <Info className="w-4 h-4 shrink-0" />
                  )}
                  <span>{shortcutNotice.text}</span>
                </div>
              )}
            </div>
          )}

          {/* Adicionar artigo */}
          {!isReadOnly && (
            <div className="bg-stone-50 border border-stone-200 rounded-2xl p-3.5 space-y-2">
              <span className="block text-xs font-semibold text-stone-700">
                Adicionar artigo ({items.length}/40)
              </span>
              {availableProductsToAdd.length === 0 ? (
                <p className="text-xs text-stone-500">
                  Todos os produtos ativos já foram adicionados a esta encomenda.
                </p>
              ) : (
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    aria-label="Selecionar artigo"
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                    className="flex-1 min-h-[44px] px-3 py-2 bg-white border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
                  >
                    {availableProductsToAdd.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} — {p.name} ({formatCVE(p.unitPrice)})
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      step="1"
                      aria-label="Quantidade a adicionar"
                      value={addQty}
                      onChange={(e) => setAddQty(e.target.value)}
                      className="w-24 min-h-[44px] px-3 py-2 bg-white border border-stone-300 rounded-xl text-sm font-mono-tabular text-center focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
                    />
                    <button
                      type="button"
                      onClick={handleAddItem}
                      className="min-h-[44px] px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Adicionar</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Lista de Linhas da Encomenda */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-stone-700">
                Artigos da encomenda ({items.length})
              </h3>
            </div>

            {items.length === 0 ? (
              <div className="border border-dashed border-stone-300 rounded-2xl p-6 text-center text-sm text-stone-500">
                Sem artigos adicionados. Utilize os atalhos acima ou adicione artigos manualmente.
              </div>
            ) : (
              <div className="divide-y divide-stone-100 border border-stone-200 rounded-2xl overflow-hidden">
                {items.map((item) => {
                  const subtotal = calculateOrderItemSubtotal(item.qty, item.unitPrice);
                  const isDelivered = editingOrder?.status === 'entregue';
                  const deliveredQty = item.deliveredQty ?? item.qty;
                  const itemDivergent = isDelivered && deliveredQty !== item.qty;

                  return (
                    <div
                      key={item.productId}
                      className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        itemDivergent ? 'bg-red-50/60' : 'bg-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-stone-900 truncate">
                          {item.productName}
                        </p>
                        <p className="text-xs text-stone-500 font-mono-tabular">
                          {item.category} · {formatCVE(item.unitPrice)} / {item.unit}
                        </p>
                        {isDelivered && (
                          <p
                            className={`text-xs mt-1 font-mono-tabular ${
                              itemDivergent ? 'text-red-800 font-semibold' : 'text-emerald-800'
                            }`}
                          >
                            Entregue: {deliveredQty} {item.unit}
                            {itemDivergent && item.divergenceNote
                              ? ` · Motivo: ${item.divergenceNote}`
                              : ''}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2.5">
                        {isReadOnly ? (
                          <span className="text-sm font-mono-tabular font-semibold text-stone-800">
                            {item.qty} {item.unit}
                          </span>
                        ) : (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleStepQty(item.productId, -1)}
                              aria-label={`Diminuir quantidade de ${item.productName}`}
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl transition-colors cursor-pointer"
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <input
                              type="number"
                              inputMode="numeric"
                              min="1"
                              step="1"
                              aria-label={`Quantidade de ${item.productName}`}
                              value={item.qty}
                              onChange={(e) =>
                                handleUpdateQty(item.productId, Number(e.target.value))
                              }
                              className="w-16 min-h-[44px] px-2 py-1.5 bg-stone-50 border border-stone-300 rounded-xl text-sm font-mono-tabular text-center focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
                            />
                            <button
                              type="button"
                              onClick={() => handleStepQty(item.productId, 1)}
                              aria-label={`Aumentar quantidade de ${item.productName}`}
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl transition-colors cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        )}

                        <div className="w-24 text-right font-mono-tabular text-sm font-bold text-stone-900">
                          {formatCVE(subtotal)}
                        </div>

                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.productId)}
                            aria-label={`Remover ${item.productName}`}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-400 hover:text-red-700 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {editingOrder?.status === 'entregue' && (
            <div
              className={`rounded-2xl border p-4 space-y-2.5 ${
                editingOrder.hasDivergence
                  ? 'border-red-200 bg-red-50/70 text-red-950'
                  : 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold">
                {editingOrder.hasDivergence ? (
                  <>
                    <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
                    <span>Conferência registada com divergência</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Conferência de entrega sem divergências</span>
                  </>
                )}
              </div>
              <p className="text-xs">
                Recebido por: <strong>{editingOrder.receivedBy || '—'}</strong> ·{' '}
                <span className="font-mono-tabular">
                  {formatDateTimeCV(editingOrder.receivedAt)}
                </span>
              </p>
              {editingOrder.signature && (
                <div className="pt-1">
                  <span className="block text-[11px] font-medium opacity-80 mb-1">
                    Assinatura recolhida:
                  </span>
                  <div className="inline-block bg-white border border-stone-200 rounded-xl p-2">
                    <img
                      src={editingOrder.signature}
                      alt={`Assinatura de ${editingOrder.receivedBy}`}
                      className="max-h-24 w-auto"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Observações */}
          <div>
            <label htmlFor="order-notes" className="block text-xs font-semibold text-stone-700 mb-1">
              Observações (opcional)
            </label>
            <textarea
              id="order-notes"
              rows={2}
              maxLength={300}
              disabled={isReadOnly}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notas internas para produção ou entrega..."
              className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-300 rounded-xl text-sm disabled:opacity-70 focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
            />
          </div>
        </div>

        {/* Rodapé com Total e Ações */}
        <div className="px-5 py-4 border-t border-stone-200 bg-stone-50/80 rounded-b-2xl space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-stone-600">Total da encomenda</span>
            <span className="text-xl font-bold text-stone-900 font-mono-tabular">
              {formatCVE(total)}
            </span>
          </div>

          {isReadOnly ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[44px] px-4 py-2.5 bg-stone-900 hover:bg-stone-800 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Fechar
            </button>
          ) : isConfirmedEditable ? (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[44px] px-4 py-2.5 bg-white border border-stone-300 hover:bg-stone-100 text-stone-800 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingTarget !== null}
                onClick={() => handleSave('confirmada')}
                className="flex-1 min-h-[44px] px-4 py-2.5 bg-amber-700 hover:bg-amber-800 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {savingTarget === 'save' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>A guardar...</span>
                  </>
                ) : (
                  <span>Guardar quantidades</span>
                )}
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2.5 bg-white border border-stone-300 hover:bg-stone-100 text-stone-800 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingTarget !== null}
                onClick={() => handleSave('rascunho')}
                className="flex-1 min-h-[44px] px-4 py-2.5 bg-stone-200 hover:bg-stone-300 disabled:opacity-60 text-stone-900 text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {savingTarget === 'rascunho' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>A guardar...</span>
                  </>
                ) : (
                  <span>Guardar rascunho</span>
                )}
              </button>
              <button
                type="button"
                disabled={savingTarget !== null}
                onClick={() => handleSave('confirmada')}
                className="flex-1 min-h-[44px] px-4 py-2.5 bg-amber-700 hover:bg-amber-800 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {savingTarget === 'confirmada' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>A confirmar...</span>
                  </>
                ) : (
                  <span>Confirmar encomenda</span>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
