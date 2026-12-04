import { describe, expect, it } from 'vitest';
import {
  buildItemsFromPreviousOrder,
  buildItemsFromStandardLines,
  calculateOrderItemSubtotal,
  calculateOrderTotal,
  canEditOrderQuantities,
  canTransitionOrderStatus,
  filterOrders,
  generateNextOrderCode,
  getWeekdayFromISODate,
  sanitizeOrderItems,
  validateOrderItems,
  validateOrderTransition,
} from '../orders';
import {
  formatCVE,
  formatDateCV,
  type Order,
  type OrderItem,
  type Product,
  type StandardLine,
} from '../../types/domain';

const sampleProducts: Product[] = [
  {
    id: 'p01',
    ownerId: 'u1',
    code: 'P01',
    name: 'Carcaça',
    category: 'Pão Tradicional',
    unit: 'unidade',
    unitPrice: 15,
    active: true,
  },
  {
    id: 'p02',
    ownerId: 'u1',
    code: 'P02',
    name: 'Hambúrguer',
    category: 'Pão Especial',
    unit: 'unidade',
    unitPrice: 18,
    active: true,
  },
  {
    id: 'p09',
    ownerId: 'u1',
    code: 'P09',
    name: 'Pão de Leite',
    category: 'Pão Especial',
    unit: 'unidade',
    unitPrice: 20,
    active: true,
  },
  {
    id: 'p13',
    ownerId: 'u1',
    code: 'P13',
    name: 'Pão de Côco',
    category: 'Pastelaria',
    unit: 'unidade',
    unitPrice: 15,
    active: false,
  },
];

const productsById = new Map(sampleProducts.map((p) => [p.id, p]));

const makeItem = (overrides: Partial<OrderItem> = {}): OrderItem => ({
  productId: 'p01',
  productName: 'Carcaça',
  category: 'Pão Tradicional',
  unit: 'unidade',
  unitPrice: 15,
  qty: 120,
  deliveredQty: null,
  divergenceNote: '',
  ...overrides,
});

describe('Domain: Encomendas (orders)', () => {
  it('calcula subtotais e total em CVE corretamente', () => {
    expect(calculateOrderItemSubtotal(120, 15)).toBe(1800);
    expect(calculateOrderItemSubtotal(40, 18)).toBe(720);
    expect(calculateOrderItemSubtotal(-5, 15)).toBe(0);

    const total = calculateOrderTotal([
      { qty: 120, unitPrice: 15 },
      { qty: 40, unitPrice: 18 },
    ]);
    expect(total).toBe(2520);
  });

  it('formata valores em CVE e datas para Cabo Verde (dd/mm/aaaa)', () => {
    expect(formatDateCV('2026-11-30')).toBe('30/11/2026');
    expect(formatDateCV('')).toBe('—');
    expect(formatCVE(2520)).toContain('CVE');
  });

  it('valida limites de linhas (1 a 40) e quantidades positivas', () => {
    expect(validateOrderItems([]).ok).toBe(false);
    expect(validateOrderItems([makeItem({ qty: 0 })]).ok).toBe(false);

    const fortyOneItems = Array.from({ length: 41 }, (_, idx) =>
      makeItem({ productId: `p${idx}`, productName: `Artigo ${idx}`, qty: 1 })
    );
    expect(validateOrderItems(fortyOneItems).ok).toBe(false);
    expect(validateOrderItems([makeItem()]).ok).toBe(true);
  });

  it('aplica a máquina de estados: rascunho → confirmada → em_distribuicao → entregue', () => {
    expect(canTransitionOrderStatus('rascunho', 'confirmada')).toBe(true);
    expect(canTransitionOrderStatus('confirmada', 'em_distribuicao')).toBe(true);
    expect(canTransitionOrderStatus('em_distribuicao', 'entregue')).toBe(true);

    // Transições inválidas (saltar estados ou retroceder)
    expect(canTransitionOrderStatus('rascunho', 'em_distribuicao')).toBe(false);
    expect(canTransitionOrderStatus('confirmada', 'rascunho')).toBe(false);
    expect(canTransitionOrderStatus('entregue', 'confirmada')).toBe(false);

    // Confirmar exige pelo menos 1 item válido
    expect(validateOrderTransition({ status: 'rascunho', items: [] }, 'confirmada').ok).toBe(false);
    expect(
      validateOrderTransition({ status: 'rascunho', items: [makeItem()] }, 'confirmada').ok
    ).toBe(true);
  });

  it('permite editar quantidades em rascunho/confirmada apenas se não houver guia emitida', () => {
    expect(canEditOrderQuantities('rascunho', false)).toBe(true);
    expect(canEditOrderQuantities('confirmada', false)).toBe(true);
    expect(canEditOrderQuantities('confirmada', true)).toBe(false);
    expect(canEditOrderQuantities('em_distribuicao', true)).toBe(false);
    expect(canEditOrderQuantities('entregue', true)).toBe(false);
  });

  it('carrega encomenda padrão com precedência do dia da semana e ignora produtos inativos', () => {
    // 2026-11-30 é segunda-feira ('1')
    expect(getWeekdayFromISODate('2026-11-30')).toBe('1');

    const standardLines: StandardLine[] = [
      { id: 'sl1', ownerId: 'u1', clientId: 'c01', productId: 'p01', qty: 120, weekday: 'todos' },
      { id: 'sl2', ownerId: 'u1', clientId: 'c01', productId: 'p01', qty: 150, weekday: '1' },
      { id: 'sl3', ownerId: 'u1', clientId: 'c01', productId: 'p02', qty: 40, weekday: 'todos' },
      { id: 'sl4', ownerId: 'u1', clientId: 'c01', productId: 'p13', qty: 10, weekday: 'todos' }, // inativo
    ];

    const items = buildItemsFromStandardLines(standardLines, '2026-11-30', productsById);
    expect(items).toHaveLength(2);
    expect(items.find((i) => i.productId === 'p01')?.qty).toBe(150);
    expect(items.find((i) => i.productId === 'p02')?.qty).toBe(40);
    expect(items.find((i) => i.productId === 'p13')).toBeUndefined();
  });

  it('repete a última encomenda atualizando preços do catálogo e ignorando produtos inativos', () => {
    const previousOrder: Order = {
      id: 'ord-prev',
      ownerId: 'u1',
      code: 'ENC-261129-01',
      clientId: 'c07',
      clientName: 'Café Brisa do Mar',
      route: 'ROT-004',
      deliveryDate: '2026-11-29',
      shift: 'manha',
      status: 'entregue',
      items: [
        makeItem({
          productId: 'p09',
          productName: 'Pão de Leite (antigo)',
          unitPrice: 18,
          qty: 20,
          deliveredQty: 18,
          divergenceNote: 'Falta',
        }),
        makeItem({
          productId: 'p13',
          productName: 'Pão de Côco',
          unitPrice: 15,
          qty: 10,
        }),
      ],
      total: 510,
      notes: '',
      hasDivergence: true,
      receivedBy: 'Maria',
      receivedAt: '2026-11-29T08:00:00Z',
    };

    const repeated = buildItemsFromPreviousOrder(previousOrder, productsById);
    expect(repeated).toHaveLength(1);
    expect(repeated[0]).toMatchObject({
      productId: 'p09',
      productName: 'Pão de Leite',
      unitPrice: 20,
      qty: 20,
      deliveredQty: null,
      divergenceNote: '',
    });
  });

  it('filtra encomendas por turno, estado e cliente e gera código sequencial ENC-AAMMDD-NN', () => {
    const orders: Order[] = [
      {
        id: 'o1',
        ownerId: 'u1',
        code: 'ENC-261130-01',
        clientId: 'c01',
        clientName: 'Posto Fragatas',
        route: 'ROT-002',
        deliveryDate: '2026-11-30',
        shift: 'manha',
        status: 'confirmada',
        items: [makeItem()],
        total: 1800,
        notes: '',
        hasDivergence: false,
        receivedBy: '',
        receivedAt: '',
      },
      {
        id: 'o2',
        ownerId: 'u1',
        code: 'ENC-261130-02',
        clientId: 'c07',
        clientName: 'Café Brisa do Mar',
        route: 'ROT-004',
        deliveryDate: '2026-11-30',
        shift: 'tarde',
        status: 'rascunho',
        items: [makeItem({ productId: 'p09', qty: 20, unitPrice: 20 })],
        total: 400,
        notes: '',
        hasDivergence: false,
        receivedBy: '',
        receivedAt: '',
      },
    ];

    expect(
      filterOrders(orders, { shift: 'manha', status: 'confirmada', clientId: 'todos' })
    ).toHaveLength(1);
    expect(
      filterOrders(orders, { shift: 'todos', status: 'todos', clientId: 'c07' })[0].id
    ).toBe('o2');
    expect(generateNextOrderCode('2026-11-30', orders)).toBe('ENC-261130-03');
    expect(sanitizeOrderItems([makeItem({ qty: 0 }), makeItem({ qty: 5 })])).toHaveLength(1);
  });
});
