import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Eye,
  FileEdit,
  Loader2,
  PackageCheck,
  Pencil,
  Plus,
  Truck,
} from 'lucide-react';
import { OrderFormModal } from '../components/OrderFormModal';
import { useAuth } from '../contexts/AuthContext';
import {
  canEditOrderQuantities,
  filterOrders,
  getTodayCapeVerdeISO,
  ORDER_SHIFT_LABELS,
  ORDER_STATUS_LABELS,
} from '../domain/orders';
import { subscribeClients } from '../services/clientsService';
import {
  confirmOrder,
  subscribeActiveDeliveryNoteOrderIds,
  subscribeOrdersByDate,
} from '../services/ordersService';
import { subscribeProducts } from '../services/productsService';
import {
  formatCVE,
  formatDateCV,
  type Client,
  type Order,
  type OrderShift,
  type OrderStatus,
  type Product,
} from '../types/domain';

type ShiftFilter = 'todos' | OrderShift;
type StatusFilter = 'todos' | OrderStatus;

function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

function StatusIndicator({ status }: { status: OrderStatus }) {
  if (status === 'rascunho') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600 whitespace-nowrap shrink-0">
        <FileEdit className="w-3.5 h-3.5" />
        <span>{ORDER_STATUS_LABELS[status]}</span>
      </span>
    );
  }
  if (status === 'confirmada') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>{ORDER_STATUS_LABELS[status]}</span>
      </span>
    );
  }
  if (status === 'em_distribuicao') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 whitespace-nowrap shrink-0">
        <Truck className="w-3.5 h-3.5" />
        <span>{ORDER_STATUS_LABELS[status]}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-800 whitespace-nowrap shrink-0">
      <PackageCheck className="w-3.5 h-3.5" />
      <span>{ORDER_STATUS_LABELS[status]}</span>
    </span>
  );
}

export function OrdersPage() {
  const { user } = useAuth();
  const todayISO = useMemo(() => getTodayCapeVerdeISO(), []);
  const tomorrowISO = useMemo(() => addDaysISO(todayISO, 1), [todayISO]);

  const [selectedDate, setSelectedDate] = useState<string>(todayISO);
  const [shiftFilter, setShiftFilter] = useState<ShiftFilter>('todos');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
  const [clientFilter, setClientFilter] = useState<string>('todos');

  const [orders, setOrders] = useState<Order[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orderIdsWithGuide, setOrderIdsWithGuide] = useState<Set<string>>(new Set());

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    setError(null);
    const unsubOrders = subscribeOrdersByDate(
      user.uid,
      selectedDate,
      (list) => {
        setOrders(list);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsubOrders();
  }, [user, selectedDate]);

  useEffect(() => {
    if (!user) return;
    const unsubClients = subscribeClients(
      user.uid,
      setClients,
      (err) => setError(err.message)
    );
    const unsubProducts = subscribeProducts(
      user.uid,
      setProducts,
      (err) => setError(err.message)
    );
    const unsubGuides = subscribeActiveDeliveryNoteOrderIds(
      user.uid,
      setOrderIdsWithGuide,
      (err) => setError(err.message)
    );
    return () => {
      unsubClients();
      unsubProducts();
      unsubGuides();
    };
  }, [user]);

  const filteredOrders = useMemo(
    () =>
      filterOrders(orders, {
        shift: shiftFilter,
        status: statusFilter,
        clientId: clientFilter,
      }),
    [orders, shiftFilter, statusFilter, clientFilter]
  );

  const totalFilteredCVE = useMemo(
    () => filteredOrders.reduce((acc, o) => acc + (o.total || 0), 0),
    [filteredOrders]
  );

  const openCreateModal = () => {
    setEditingOrder(null);
    setModalOpen(true);
  };

  const openOrderModal = (order: Order) => {
    setEditingOrder(order);
    setModalOpen(true);
  };

  const handleConfirmOrder = async (order: Order) => {
    if (!user || confirmingId) return;
    setConfirmingId(order.id);
    setError(null);
    try {
      await confirmOrder(user.uid, order.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao confirmar encomenda.');
    } finally {
      setConfirmingId(null);
    }
  };

  if (!user) return null;

  return (
    <section className="space-y-5">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Encomendas</h1>
          <p className="text-sm text-stone-600 mt-0.5">
            Pedidos para {formatDateCV(selectedDate)}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-[44px] px-4 py-2.5 bg-amber-700 hover:bg-amber-800 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nova encomenda</span>
        </button>
      </div>

      {/* Filtros: Data na consulta + Turno / Estado / Cliente no cliente */}
      <div className="bg-white border border-stone-200 rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Data (consulta Firestore) */}
          <div className="space-y-1.5">
            <label htmlFor="filter-date" className="block text-xs font-semibold text-stone-700">
              Data de entrega
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Calendar className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="filter-date"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                  className="w-full min-h-[44px] pl-10 pr-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
                />
              </div>
              <button
                type="button"
                onClick={() => setSelectedDate(todayISO)}
                className={`min-h-[44px] px-3 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
                  selectedDate === todayISO
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                Hoje
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(tomorrowISO)}
                className={`min-h-[44px] px-3 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
                  selectedDate === tomorrowISO
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                Amanhã
              </button>
            </div>
          </div>

          {/* Cliente (filtro local) */}
          <div className="space-y-1.5">
            <label htmlFor="filter-client" className="block text-xs font-semibold text-stone-700">
              Cliente
            </label>
            <select
              id="filter-client"
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 bg-stone-50 border border-stone-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
            >
              <option value="todos">Todos os clientes</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {/* Turno (filtro local) */}
          <div
            className="flex items-center gap-1 p-1 bg-stone-100 rounded-xl"
            role="group"
            aria-label="Filtrar por turno"
          >
            {(
              [
                { value: 'todos', label: 'Todos os turnos' },
                { value: 'manha', label: 'Manhã' },
                { value: 'tarde', label: 'Tarde' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setShiftFilter(opt.value)}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  shiftFilter === opt.value
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Estado (filtro local) */}
          <div
            className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 rounded-xl"
            role="group"
            aria-label="Filtrar por estado"
          >
            {(
              [
                { value: 'todos', label: 'Todos' },
                { value: 'rascunho', label: 'Rascunho' },
                { value: 'confirmada', label: 'Confirmada' },
                { value: 'em_distribuicao', label: 'Em distribuição' },
                { value: 'entregue', label: 'Entregue' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatusFilter(opt.value)}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === opt.value
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Resumo numérico */}
      {!loading && orders.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-stone-600">
          <span>
            A mostrar <strong className="text-stone-900">{filteredOrders.length}</strong> de{' '}
            {orders.length} encomenda(s)
          </span>
          <span className="font-mono-tabular font-semibold text-stone-900">
            Total listado: {formatCVE(totalFilteredCVE)}
          </span>
        </div>
      )}

      {/* Erro */}
      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-sm flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span className="break-words">{error}</span>
        </div>
      )}

      {/* Carregamento / Vazio / Lista */}
      {loading ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-10 flex flex-col items-center justify-center text-stone-600">
          <Loader2 className="w-6 h-6 animate-spin text-amber-700 mb-2" />
          <p className="text-sm">A carregar encomendas...</p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-stone-100 text-stone-500 flex items-center justify-center mx-auto">
            <ClipboardList className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-stone-900">Sem encomendas para esta seleção</h2>
          <p className="text-sm text-stone-600 max-w-md mx-auto">
            {orders.length === 0
              ? `Não existem encomendas registadas para ${formatDateCV(selectedDate)}. Crie uma nova encomenda ou carregue os dados padrão do cliente.`
              : 'Nenhuma encomenda corresponde aos filtros de turno, estado ou cliente.'}
          </p>
          {orders.length === 0 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={openCreateModal}
                className="min-h-[44px] px-4 py-2.5 bg-amber-700 hover:bg-amber-800 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Criar primeira encomenda</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredOrders.map((order) => {
            const hasGuide = orderIdsWithGuide.has(order.id);
            const editable = canEditOrderQuantities(order.status, hasGuide);
            const itemsSummary = order.items
              .slice(0, 3)
              .map((it) => `${it.qty}× ${it.productName}`)
              .join(' · ');
            const remainingCount = order.items.length - 3;

            return (
              <article
                key={order.id}
                className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-stone-500 font-mono-tabular">
                        <span className="font-semibold text-stone-700">{order.code}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateCV(order.deliveryDate)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ORDER_SHIFT_LABELS[order.shift]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{order.route || '—'}</span>
                      </div>
                      <h2 className="text-base font-semibold text-stone-900 mt-1 truncate">
                        {order.clientName}
                      </h2>
                    </div>

                    <StatusIndicator status={order.status} />
                  </div>

                  <p className="text-sm text-stone-600">
                    {itemsSummary}
                    {remainingCount > 0 ? ` · +${remainingCount} artigo(s)` : ''}
                  </p>

                  {order.notes && (
                    <p className="text-xs text-stone-500 italic line-clamp-2">{order.notes}</p>
                  )}

                  <div className="flex items-baseline justify-between pt-1">
                    <span className="text-xs text-stone-500">
                      {order.items.length} linha(s)
                      {hasGuide ? ' · Guia emitida' : ''}
                    </span>
                    <span className="text-lg font-bold text-stone-900 font-mono-tabular">
                      {formatCVE(order.total)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-stone-100">
                  {order.status === 'rascunho' && (
                    <button
                      type="button"
                      disabled={confirmingId === order.id}
                      onClick={() => handleConfirmOrder(order)}
                      className="flex-1 min-h-[44px] px-3 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {confirmingId === order.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>Confirmar</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openOrderModal(order)}
                    className="flex-1 min-h-[44px] px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {editable ? (
                      <>
                        <Pencil className="w-3.5 h-3.5" />
                        <span>
                          {order.status === 'confirmada' ? 'Editar quantidades' : 'Editar'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Ver detalhes</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Criar / Editar Encomenda */}
      <OrderFormModal
        open={modalOpen}
        uid={user.uid}
        clients={clients}
        products={products}
        defaultDate={selectedDate}
        existingOrdersForDate={orders}
        editingOrder={editingOrder}
        hasDeliveryNote={editingOrder ? orderIdsWithGuide.has(editingOrder.id) : false}
        onClose={() => setModalOpen(false)}
      />
    </section>
  );
}
