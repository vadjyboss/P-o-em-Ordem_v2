import { describe, expect, it } from 'vitest';
import {
  buildInitialDeliveryItems,
  computeDeliveryDivergence,
  estimateDataUrlBytes,
  hasItemDivergence,
  MAX_SIGNATURE_BYTES,
  validateDeliveryCompletion,
} from '../deliveries';
import type { OrderItem } from '../../types/domain';

const baseItems: OrderItem[] = [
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
];

describe('Domain: Entregas e Conferência (deliveries)', () => {
  it('inicializa deliveredQty igual a qty e preserva rascunho prévio', () => {
    const initialized = buildInitialDeliveryItems(baseItems);
    expect(initialized[0].deliveredQty).toBe(120);
    expect(initialized[1].deliveredQty).toBe(40);

    const recovered = buildInitialDeliveryItems([
      { ...baseItems[0], deliveredQty: 115, divergenceNote: 'Quebra' },
    ]);
    expect(recovered[0].deliveredQty).toBe(115);
    expect(recovered[0].divergenceNote).toBe('Quebra');
  });

  it('deteta divergências por linha e no conjunto da entrega', () => {
    const items = buildInitialDeliveryItems(baseItems);
    expect(computeDeliveryDivergence(items)).toBe(false);

    const withMismatch = [{ ...items[0] }, { ...items[1], deliveredQty: 35 }];
    expect(hasItemDivergence(withMismatch[0])).toBe(false);
    expect(hasItemDivergence(withMismatch[1])).toBe(true);
    expect(computeDeliveryDivergence(withMismatch)).toBe(true);
  });

  it('valida conclusão sem divergência e exige "Recebido por" com mínimo 2 caracteres', () => {
    const items = buildInitialDeliveryItems(baseItems);
    expect(validateDeliveryCompletion(items, 'J').ok).toBe(false);
    expect(validateDeliveryCompletion(items, '   ').ok).toBe(false);
    expect(validateDeliveryCompletion(items, 'João Silva').ok).toBe(true);
  });

  it('exige motivo obrigatório quando há divergência de quantidade', () => {
    const items = buildInitialDeliveryItems(baseItems);
    items[1].deliveredQty = 35;
    items[1].divergenceNote = '';

    const missingNote = validateDeliveryCompletion(items, 'João Silva');
    expect(missingNote.ok).toBe(false);
    expect(missingNote.reason).toContain('Hambúrguer');

    items[1].divergenceNote = 'Quebra no transporte';
    expect(validateDeliveryCompletion(items, 'João Silva').ok).toBe(true);
  });

  it('bloqueia quantidades negativas e assinaturas acima de 100 KB', () => {
    const items = buildInitialDeliveryItems(baseItems);
    expect(
      validateDeliveryCompletion([{ ...items[0], deliveredQty: -1 }], 'João Silva').ok
    ).toBe(false);

    const oversizedBase64 = 'A'.repeat(145_000);
    const oversizedSignature = `data:image/png;base64,${oversizedBase64}`;
    expect(estimateDataUrlBytes(oversizedSignature)).toBeGreaterThan(MAX_SIGNATURE_BYTES);
    expect(validateDeliveryCompletion(items, 'João Silva', oversizedSignature).ok).toBe(false);

    const validSignature = `data:image/png;base64,${'A'.repeat(1000)}`;
    expect(validateDeliveryCompletion(items, 'João Silva', validSignature).ok).toBe(true);
  });
});
