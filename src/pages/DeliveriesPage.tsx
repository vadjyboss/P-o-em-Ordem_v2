import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Loader2,
  PackageCheck,
  Truck,
} from 'lucide-react';
import { DeliveryConferenceModal } from '../components/DeliveryConferenceModal';
import { useAuth } from '../contexts/AuthContext';
import { formatDateTimeCV } from '../domain/deliveryNotes';
import { getTodayCapeVerdeISO, ORDER_SHIFT_LABELS } from '../domain/orders';
import { subscribeClients } from '../services/clientsService';
import { subscribeOrdersByDate } from '../services/ordersService';
import { formatCVE, formatDateCV, type Client, type Order } from '../types/domain';

type DeliveryTab = 'pendentes' | 'entregues';

export function DeliveriesPage() {
  const { user } = useAuth();
  const todayISO = useMemo(() => getTodayCapeVerdeISO(), []);

  const [orders, setOrders] = useState<Order[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [selectedRoute, setSelectedRoute] = useState<string>('todas');
  const [activeTab, setActiveTab] = useState<DeliveryTab>('pendentes');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'offline'; text: string } | null>(
    null
  );

  const [activeOrder, setActiveOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    setError(null);
    const unsubOrders = subscribeOrdersByDate(
      user.uid,
      todayISO,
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
  }, [user, todayISO]);

  useEffect(() => {
    if (!user) return;
    const unsubClients = subscribeClients(
      user.uid,
      setClients,
      (err) => setError(err.message)
    );
    return () => unsubClients();
  }, [user]);

  const availableRoutes = useMemo(() => {
    const set = new Set<string>();
    for (const o of orders) {
      if ((o.status === 'em_distribuicao' || o.status === 'entregue') && o.route) {
        set.add(o.route);
      }
    }
    for (const c of clients) {
      if (c.route && c.route.trim()) {
        set.add(c.route.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt'));
  }, [orders, clients]);

  const pendingDeliveries = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === 'em_distribuicao' &&
          (selectedRoute === 'todas' || (o.route || '—') === selectedRoute)
      ),
    [orders, selectedRoute]
  );

  const completedDeliveries = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === 'entregue' &&
          (selectedRoute === 'todas' || (o.route || '—') === selectedRoute)
      ),
    [orders, selectedRoute]
  );

  const visibleList = activeTab === 'pendentes' ? pendingDeliveries : completedDeliveries;

  if (!user) return null;

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">Entregas</h1>
        <p className="text-sm text-stone-600 mt-0.5">
          Conferência no cliente · Hoje, {formatDateCV(todayISO)}
        </p>
      </div>

      {/* Filtro por rota + Separadores */}
      <div className="bg-white border border-stone-200 rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div className="space-y-1.5">
            <label htmlFor="delivery-route" className="block text-xs font-semibold text-stone-700">
              Rota (opcional)
            </label>
            <select
              id="delivery-route"
              value={selectedRoute}
              onChange={(e) => setSelectedRoute(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 bg-stone-50 border border-stone-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
            >
              <option value="todas">Todas as rotas</option>
              {availableRoutes.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div
            className="grid grid-cols-2 gap-1 p-1 bg-stone-100 rounded-xl"
            role="tablist"
            aria-label="Estado das entregas"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'pendentes'}
              onClick={() => setActiveTab('pendentes')}
              className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'pendentes'
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Por entregar ({pendingDeliveries.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'entregues'}
              onClick={() => setActiveTab('entregues')}
              className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'entregues'
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Entregues ({completedDeliveries.length})
            </button>
          </div>
        </div>
      </div>

      {banner && (
        <div
          role="status"
          className={`p-4 rounded-2xl border text-sm flex items-start gap-2.5 ${
            banner.type === 'offline'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{banner.text}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-sm flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span className="break-words">{error}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-10 flex flex-col items-center justify-center text-stone-600">
          <Loader2 className="w-6 h-6 animate-spin text-amber-700 mb-2" />
          <p className="text-sm">A carregar entregas de hoje...</p>
        </div>
      ) : visibleList.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-stone-100 text-stone-500 flex items-center justify-center mx-auto">
            <Truck className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-stone-900">
            {activeTab === 'pendentes'
              ? 'Sem entregas pendentes para hoje'
              : 'Ainda não há entregas concluídas hoje'}
          </h2>
          <p className="text-sm text-stone-600 max-w-md mx-auto">
            {activeTab === 'pendentes'
              ? 'As encomendas aparecem aqui depois de emitida a guia de remessa (estado "Em distribuição") para a data de hoje.'
              : 'As entregas concluídas aparecem aqui em modo de leitura para conferência.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleList.map((order) => {
            const totalUnits = order.items.reduce((acc, it) => acc + Number(it.qty || 0), 0);
            const isDelivered = order.status === 'entregue';

            return (
              <article
                key={order.id}
                className={`bg-white border rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                  isDelivered && order.hasDivergence ? 'border-red-300' : 'border-stone-200'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-stone-500 font-mono-tabular">
                        <span className="font-semibold text-stone-700">{order.code}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ORDER_SHIFT_LABELS[order.shift]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{order.route || '—'}</span>
                      </div>
                      <h2 className="text-base font-semibold text-stone-900 mt-1 truncate">
                        {order.clientName}
                      </h2>
                    </div>

                    {isDelivered ? (
                      order.hasDivergence ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 whitespace-nowrap shrink-0">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Entregue c/ divergência</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                          <PackageCheck className="w-3.5 h-3.5" />
                          <span>Entregue</span>
                        </span>
                      )
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 whitespace-nowrap shrink-0">
                        <Truck className="w-3.5 h-3.5" />
                        <span>Em distribuição</span>
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-stone-600 space-y-1">
                    <p>
                      {order.items.length} artigo(s) · {totalUnits} un. ·{' '}
                      <strong className="font-mono-tabular text-stone-900">
                        {formatCVE(order.total)}
                      </strong>
                    </p>
                    {isDelivered && (
                      <p className="text-stone-500">
                        Recebido por <strong>{order.receivedBy}</strong> ·{' '}
                        <span className="font-mono-tabular">
                          {formatDateTimeCV(order.receivedAt)}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-stone-100">
                  {isDelivered ? (
                    <button
                      type="button"
                      onClick={() => setActiveOrder(order)}
                      className="w-full min-h-[44px] px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                      <span>Ver conferência (só leitura)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveOrder(order)}
                      className="w-full min-h-[48px] px-4 py-2.5 bg-amber-700 hover:bg-amber-800 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <PackageCheck className="w-4 h-4" />
                      <span>Conferir entrega</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <DeliveryConferenceModal
        order={activeOrder}
        uid={user.uid}
        onClose={() => setActiveOrder(null)}
        onCompleted={({ orderCode, queuedOffline }) => {
          setActiveOrder(null);
          setBanner(
            queuedOffline
              ? {
                  type: 'offline',
                  text: `Entrega de ${orderCode} guardada localmente (sem ligação). Será sincronizada automaticamente quando a rede voltar.`,
                }
              : {
                  type: 'success',
                  text: `Entrega de ${orderCode} concluída e sincronizada com sucesso.`,
                }
          );
        }}
      />
    </section>
  );
}
