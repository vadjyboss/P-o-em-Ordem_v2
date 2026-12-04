import { describe, expect, it } from 'vitest';
import { aggregateProduction, extractAvailableRoutes } from '../production';
import type { Order } from '../../types/domain';

const makeOrder = (overrides: Partial<Order>): Order => ({
  id: 'o1',
  ownerId: 'u1',
  code: 'ENC-261130-01',
  clientId: 'c01',
  clientName: 'Posto Fragatas',
  route: 'ROT-002',
  deliveryDate: '2026-11-30',
  shift: 'manha',
  status: 'confirmada',
  items: [],
  total: 0,
  notes: '',
  hasDivergence: false,
  receivedBy: '',
  receivedAt: '',
  ...overrides,
});

describe('Domain: Produção (production)', () => {
  const orders: Order[] = [
    makeOrder({
      id: 'o1',
      code: 'ENC-261130-01',
      clientId: 'c01',
      clientName: 'Posto Fragatas',
      route: 'ROT-002',
      shift: 'manha',
      status: 'confirmada',
      items: [
        {
          productId: 'p01',
          productName: 'Carcaça',
          category: 'Pão Tradicional',
          unit: 'unidade',
          unitPrice: 15,
          qty: 120,
          deliveredQty: null,
          divergenceNote: '',
        },
        {
          productId: 'p02',
          productName: 'Hambúrguer',
          category: 'Pão Especial',
          unit: 'unidade',
          unitPrice: 18,
          qty: 40,
          deliveredQty: null,
          divergenceNote: '',
        },
      ],
    }),
    makeOrder({
      id: 'o2',
      code: 'ENC-261130-02',
      clientId: 'c02',
      clientName: 'Meu Super',
      route: 'ROT-002',
      shift: 'manha',
      status: 'em_distribuicao',
      items: [
        {
          productId: 'p01',
          productName: 'Carcaça',
          category: 'Pão Tradicional',
          unit: 'unidade',
          unitPrice: 15,
          qty: 100,
          deliveredQty: null,
          divergenceNote: '',
        },
      ],
    }),
    makeOrder({
      id: 'o3',
      code: 'ENC-261130-03',
      clientId: 'c03',
      clientName: 'Mercearia Salamansa Norte',
      route: 'ROT-001',
      shift: 'manha',
      status: 'entregue',
      items: [
        {
          productId: 'p01',
          productName: 'Carcaça',
          category: 'Pão Tradicional',
          unit: 'unidade',
          unitPrice: 15,
          qty: 60,
          deliveredQty: 60,
          divergenceNote: '',
        },
        {
          productId: 'p06',
          productName: 'Pãozinha',
          category: 'Pão Tradicional',
          unit: 'unidade',
          unitPrice: 15,
          qty: 30,
          deliveredQty: 30,
          divergenceNote: '',
        },
      ],
    }),
    // Deve ser ignorada por estar em rascunho
    makeOrder({
      id: 'o4-draft',
      code: 'ENC-261130-04',
      route: 'ROT-001',
      shift: 'manha',
      status: 'rascunho',
      items: [
        {
          productId: 'p01',
          productName: 'Carcaça',
          category: 'Pão Tradicional',
          unit: 'unidade',
          unitPrice: 15,
          qty: 500,
          deliveredQty: null,
          divergenceNote: '',
        },
      ],
    }),
    // Deve ser ignorada ao consultar turno da manhã
    makeOrder({
      id: 'o5-tarde',
      code: 'ENC-261130-05',
      route: 'ROT-003',
      shift: 'tarde',
      status: 'confirmada',
      items: [
        {
          productId: 'p01',
          productName: 'Carcaça',
          category: 'Pão Tradicional',
          unit: 'unidade',
          unitPrice: 15,
          qty: 50,
          deliveredQty: null,
          divergenceNote: '',
        },
      ],
    }),
  ];

  it('agrega 3 encomendas elegíveis do turno da manhã, exclui rascunhos e soma por categoria', () => {
    const summary = aggregateProduction(orders, 'manha', 'todas');

    expect(summary.orderCount).toBe(3);
    expect(summary.distinctProductCount).toBe(3);
    expect(summary.globalQty).toBe(350); // 120 + 40 + 100 + 60 + 30
    expect(summary.globalValue).toBe(5370); // (280*15) + (30*15) + (40*18) = 4200 + 450 + 720

    const traditional = summary.categories.find((c) => c.category === 'Pão Tradicional');
    expect(traditional).toBeDefined();
    expect(traditional?.subtotalQty).toBe(310);
    expect(traditional?.subtotalValue).toBe(4650);

    const carcaca = traditional?.items.find((i) => i.productId === 'p01');
    expect(carcaca?.totalQty).toBe(280);
    expect(carcaca?.orderCount).toBe(3);
  });

  it('filtra produção por rota específica e atualiza os totais', () => {
    const rot2 = aggregateProduction(orders, 'manha', 'ROT-002');
    expect(rot2.orderCount).toBe(2);
    expect(rot2.globalQty).toBe(260); // 120 + 40 + 100
    expect(rot2.globalValue).toBe(4020); // 220*15 + 40*18 = 3300 + 720
  });

  it('extrai rotas disponíveis ordenadas apenas de encomendas elegíveis', () => {
    expect(extractAvailableRoutes(orders)).toEqual(['ROT-001', 'ROT-002', 'ROT-003']);
  });
});
