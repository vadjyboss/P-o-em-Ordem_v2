import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  ChefHat,
  Loader2,
  Printer,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getTodayCapeVerdeISO, ORDER_SHIFT_LABELS, ORDER_STATUS_LABELS } from '../domain/orders';
import { aggregateProduction, extractAvailableRoutes } from '../domain/production';
import { subscribeClients } from '../services/clientsService';
import { subscribeOrdersByDate } from '../services/ordersService';
import { formatCVE, formatDateCV, type Client, type Order, type OrderShift } from '../types/domain';

function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

function getCapeVerdeNowFormatted(): string {
  return new Intl.DateTimeFormat('pt-PT', {
    timeZone: 'Atlantic/Cape_Verde',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
}

export function ProductionPage() {
  const { user } = useAuth();
  const todayISO = useMemo(() => getTodayCapeVerdeISO(), []);
  const tomorrowISO = useMemo(() => addDaysISO(todayISO, 1), [todayISO]);

  const [selectedDate, setSelectedDate] = useState<string>(todayISO);
  const [selectedShift, setSelectedShift] = useState<OrderShift>('manha');
  const [selectedRoute, setSelectedRoute] = useState<string>('todas');

  const [orders, setOrders] = useState<Order[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
    return () => unsubClients();
  }, [user]);

  const availableRoutes = useMemo(() => {
    const routeSet = new Set<string>(extractAvailableRoutes(orders));
    for (const c of clients) {
      if (c.route && c.route.trim()) {
        routeSet.add(c.route.trim());
      }
    }
    return Array.from(routeSet).sort((a, b) => a.localeCompare(b, 'pt'));
  }, [orders, clients]);

  useEffect(() => {
    if (selectedRoute !== 'todas' && availableRoutes.length > 0 && !availableRoutes.includes(selectedRoute)) {
      setSelectedRoute('todas');
    }
  }, [availableRoutes, selectedRoute]);

  const summary = useMemo(
    () => aggregateProduction(orders, selectedShift, selectedRoute),
    [orders, selectedShift, selectedRoute]
  );

  const handlePrint = () => {
    window.print();
  };

  if (!user) return null;

  return (
    <section className="space-y-5">
      {/* Cabeçalho Ecrã */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Produção</h1>
          <p className="text-sm text-stone-600 mt-0.5">
            Consolidação de encomendas confirmadas, em distribuição e entregues
          </p>
        </div>

        <button
          type="button"
          onClick={handlePrint}
          disabled={loading || summary.categories.length === 0}
          className="min-h-[44px] px-4 py-2.5 bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>Imprimir / Guardar PDF</span>
        </button>
      </div>

      {/* Filtros (ocultos na impressão) */}
      <div className="print:hidden bg-white border border-stone-200 rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Data (obrigatório) */}
          <div className="space-y-1.5">
            <label htmlFor="prod-date" className="block text-xs font-semibold text-stone-700">
              Data de entrega *
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Calendar className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="prod-date"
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

          {/* Turno (obrigatório) */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-stone-700">Turno *</span>
            <div
              className="grid grid-cols-2 gap-1 p-1 bg-stone-100 rounded-xl"
              role="group"
              aria-label="Selecionar turno"
            >
              {(['manha', 'tarde'] as const).map((shift) => (
                <button
                  key={shift}
                  type="button"
                  onClick={() => setSelectedShift(shift)}
                  className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    selectedShift === shift
                      ? 'bg-white text-stone-900 shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {ORDER_SHIFT_LABELS[shift]}
                </button>
              ))}
            </div>
          </div>

          {/* Rota (opcional) */}
          <div className="space-y-1.5">
            <label htmlFor="prod-route" className="block text-xs font-semibold text-stone-700">
              Rota (opcional)
            </label>
            <select
              id="prod-route"
              value={selectedRoute}
              onChange={(e) => setSelectedRoute(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 bg-stone-50 border border-stone-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
            >
              <option value="todas">Todas as rotas</option>
              {availableRoutes.map((route) => (
                <option key={route} value={route}>
                  {route}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Cabeçalho exclusivo de Impressão */}
      <div className="hidden print:block border-b-2 border-stone-900 pb-3 mb-4">
        <div className="flex items-baseline justify-between">
          <h1 className="text-xl font-bold text-black">
            Pão em Ordem — Mapa de Produção
          </h1>
          <span className="text-xs text-stone-700 font-mono-tabular">
            Emitido: {getCapeVerdeNowFormatted()}
          </span>
        </div>
        <p className="text-sm text-stone-800 mt-1 font-mono-tabular">
          Data: <strong>{formatDateCV(selectedDate)}</strong> · Turno:{' '}
          <strong>{ORDER_SHIFT_LABELS[selectedShift]}</strong> · Rota:{' '}
          <strong>{selectedRoute === 'todas' ? 'Todas' : selectedRoute}</strong> · Encomendas:{' '}
          <strong>{summary.orderCount}</strong>
        </p>
      </div>

      {/* Erro */}
      {error && (
        <div
          role="alert"
          className="print:hidden p-4 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-sm flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span className="break-words">{error}</span>
        </div>
      )}

      {/* Carregamento / Vazio / Mapa Consolidado */}
      {loading ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-10 flex flex-col items-center justify-center text-stone-600">
          <Loader2 className="w-6 h-6 animate-spin text-amber-700 mb-2" />
          <p className="text-sm">A consolidar encomendas...</p>
        </div>
      ) : summary.categories.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-stone-100 text-stone-500 flex items-center justify-center mx-auto">
            <ChefHat className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-stone-900">
            Sem artigos para produzir nesta seleção
          </h2>
          <p className="text-sm text-stone-600 max-w-md mx-auto">
            Não existem encomendas confirmadas, em distribuição ou entregues para{' '}
            {formatDateCV(selectedDate)} no turno da {ORDER_SHIFT_LABELS[selectedShift].toLowerCase()}
            {selectedRoute !== 'todas' ? ` (rota ${selectedRoute})` : ''}. Encomendas em rascunho
            não entram na produção.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Métricas de Resumo */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 print:grid-cols-4 print:gap-2">
            <div className="bg-white border border-stone-200 print:border-stone-400 rounded-2xl print:rounded-lg p-4 print:p-2.5">
              <p className="text-xs text-stone-500 print:text-stone-700">Encomendas</p>
              <p className="text-2xl print:text-lg font-bold text-stone-900 font-mono-tabular mt-1">
                {summary.orderCount}
              </p>
            </div>
            <div className="bg-white border border-stone-200 print:border-stone-400 rounded-2xl print:rounded-lg p-4 print:p-2.5">
              <p className="text-xs text-stone-500 print:text-stone-700">Artigos distintos</p>
              <p className="text-2xl print:text-lg font-bold text-stone-900 font-mono-tabular mt-1">
                {summary.distinctProductCount}
              </p>
            </div>
            <div className="bg-white border border-stone-200 print:border-stone-400 rounded-2xl print:rounded-lg p-4 print:p-2.5">
              <p className="text-xs text-stone-500 print:text-stone-700">Total global (qtd.)</p>
              <p className="text-2xl print:text-lg font-bold text-amber-800 print:text-black font-mono-tabular mt-1">
                {summary.globalQty}
              </p>
            </div>
            <div className="bg-white border border-stone-200 print:border-stone-400 rounded-2xl print:rounded-lg p-4 print:p-2.5">
              <p className="text-xs text-stone-500 print:text-stone-700">Valor estimado</p>
              <p className="text-xl print:text-base font-bold text-stone-900 font-mono-tabular mt-1">
                {formatCVE(summary.globalValue)}
              </p>
            </div>
          </div>

          {/* Tabelas Agrupadas por Categoria */}
          <div className="space-y-4">
            {summary.categories.map((group) => (
              <div
                key={group.category}
                className="bg-white border border-stone-200 print:border-stone-400 rounded-2xl print:rounded-lg overflow-hidden break-inside-avoid"
              >
                <div className="px-4 py-3 bg-stone-50 print:bg-white border-b border-stone-200 print:border-stone-400 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-stone-900">{group.category}</h2>
                  <span className="text-xs text-stone-600 font-mono-tabular">
                    {group.items.length} artigo(s)
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-stone-200 text-xs text-stone-500 print:text-stone-700">
                        <th className="py-2.5 px-4 font-semibold">Artigo</th>
                        <th className="py-2.5 px-3 font-semibold text-center">Encom.</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Qtd. Total</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Valor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 print:divide-stone-200 text-sm">
                      {group.items.map((item) => (
                        <tr key={item.productId}>
                          <td className="py-2.5 px-4 font-medium text-stone-900">
                            {item.productName}{' '}
                            <span className="text-xs text-stone-500">({item.unit})</span>
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono-tabular text-stone-600">
                            {item.orderCount}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular font-bold text-stone-900">
                            {item.totalQty}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular text-stone-700">
                            {formatCVE(item.totalValue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-stone-300 bg-stone-50/70 print:bg-white text-sm font-semibold">
                        <td colSpan={2} className="py-2.5 px-4 text-stone-800">
                          Subtotal {group.category}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular text-stone-900">
                          {group.subtotalQty}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular text-stone-900">
                          {formatCVE(group.subtotalValue)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            ))}
          </div>

          {/* Total Global */}
          <div className="bg-stone-900 print:bg-white text-white print:text-black border border-stone-900 print:border-2 print:border-black rounded-2xl print:rounded-lg p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold">Total Global de Produção</p>
              <p className="text-xs text-stone-300 print:text-stone-700">
                {formatDateCV(selectedDate)} · {ORDER_SHIFT_LABELS[selectedShift]} ·{' '}
                {selectedRoute === 'todas' ? 'Todas as rotas' : selectedRoute}
              </p>
            </div>
            <div className="flex items-baseline gap-5 font-mono-tabular">
              <span className="text-lg font-bold">{summary.globalQty} un.</span>
              <span className="text-lg font-bold">{formatCVE(summary.globalValue)}</span>
            </div>
          </div>

          {/* Encomendas incluídas (referência de conferência) */}
          <div className="bg-white border border-stone-200 print:border-stone-400 rounded-2xl print:rounded-lg p-4 break-inside-avoid">
            <h3 className="text-xs font-semibold text-stone-700 mb-2">
              Encomendas consideradas ({summary.includedOrders.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs text-stone-600">
              {summary.includedOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="py-1.5 px-2.5 bg-stone-50 print:bg-white border border-stone-200 print:border-stone-300 rounded-lg flex items-center justify-between gap-2"
                >
                  <span className="truncate">
                    <strong className="font-mono-tabular text-stone-800">{ord.code}</strong> ·{' '}
                    {ord.clientName}
                  </span>
                  <span className="font-mono-tabular shrink-0 text-stone-500">
                    {ord.route} · {ORDER_STATUS_LABELS[ord.status]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
