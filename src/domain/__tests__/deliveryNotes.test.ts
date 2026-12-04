import { describe, expect, it } from 'vitest';
import {
  canEmitDeliveryNote,
  DELIVERY_NOTE_MOTIVE,
  formatDateTimeCV,
  formatDeliveryNoteCode,
  ISSUER_INFO,
} from '../deliveryNotes';
import type { OrderItem } from '../../types/domain';

const sampleItem: OrderItem = {
  productId: 'p01',
  productName: 'Carcaça',
  category: 'Pão Tradicional',
  unit: 'unidade',
  unitPrice: 15,
  qty: 120,
  deliveredQty: null,
  divergenceNote: '',
};

describe('Domain: Guias de Remessa (deliveryNotes)', () => {
  it('formata códigos sequenciais no padrão GR-AAAA-NNNN', () => {
    expect(formatDeliveryNoteCode(2026, 1)).toBe('GR-2026-0001');
    expect(formatDeliveryNoteCode(2026, 42)).toBe('GR-2026-0042');
    expect(formatDeliveryNoteCode(2026, 1234)).toBe('GR-2026-1234');
  });

  it('permite emissão apenas para encomendas confirmadas sem guia existente', () => {
    expect(
      canEmitDeliveryNote({ status: 'confirmada', items: [sampleItem] }, false)
    ).toEqual({ ok: true });

    // Impede duplicação quando já existe guia
    const duplicate = canEmitDeliveryNote({ status: 'confirmada', items: [sampleItem] }, true);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toContain('já possui uma guia');

    // Bloqueia outros estados e encomenda vazia
    expect(canEmitDeliveryNote({ status: 'rascunho', items: [sampleItem] }, false).ok).toBe(false);
    expect(
      canEmitDeliveryNote({ status: 'em_distribuicao', items: [sampleItem] }, false).ok
    ).toBe(false);
    expect(canEmitDeliveryNote({ status: 'entregue', items: [sampleItem] }, false).ok).toBe(false);
    expect(canEmitDeliveryNote({ status: 'confirmada', items: [] }, false).ok).toBe(false);
  });

  it('expõe dados do emitente e motivo legal interno sem valor fiscal', () => {
    expect(ISSUER_INFO.name).toBe('Padaria Pão em Ordem, Lda.');
    expect(DELIVERY_NOTE_MOTIVE).toContain('sem valor fiscal');
    expect(formatDateTimeCV('2026-11-30T08:15:00.000Z')).toMatch(/30\/11\/2026/);
  });
});
