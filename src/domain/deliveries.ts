import type { OrderItem } from '../types/domain';

export const MAX_SIGNATURE_BYTES = 100 * 1024; // 100 KB

export function buildInitialDeliveryItems(items: OrderItem[]): OrderItem[] {
  return items.map((item) => ({
    ...item,
    deliveredQty:
      item.deliveredQty !== null && item.deliveredQty !== undefined
        ? Number(item.deliveredQty)
        : Number(item.qty),
    divergenceNote: item.divergenceNote ?? '',
  }));
}

export function hasItemDivergence(item: Pick<OrderItem, 'qty' | 'deliveredQty'>): boolean {
  const delivered =
    item.deliveredQty !== null && item.deliveredQty !== undefined
      ? Number(item.deliveredQty)
      : Number(item.qty);
  return delivered !== Number(item.qty);
}

export function computeDeliveryDivergence(items: Pick<OrderItem, 'qty' | 'deliveredQty'>[]): boolean {
  return items.some((it) => hasItemDivergence(it));
}

export function estimateDataUrlBytes(dataUrl: string): number {
  if (!dataUrl) return 0;
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Math.ceil((base64.length * 3) / 4);
}

export function validateDeliveryCompletion(
  items: OrderItem[],
  receivedBy: string,
  signature?: string
): { ok: boolean; reason?: string } {
  if (!Array.isArray(items) || items.length === 0) {
    return { ok: false, reason: 'A encomenda não possui artigos para conferir.' };
  }

  for (const item of items) {
    const delivered = item.deliveredQty;
    if (delivered === null || delivered === undefined || !Number.isFinite(delivered) || delivered < 0) {
      return {
        ok: false,
        reason: `Indique uma quantidade entregue válida (0 ou superior) para "${item.productName}".`,
      };
    }
    if (hasItemDivergence(item) && (!item.divergenceNote || item.divergenceNote.trim().length < 2)) {
      return {
        ok: false,
        reason: `Indique o motivo da divergência para "${item.productName}".`,
      };
    }
  }

  if (!receivedBy || receivedBy.trim().length < 2) {
    return {
      ok: false,
      reason: 'O campo "Recebido por" é obrigatório (mínimo 2 caracteres).',
    };
  }

  if (signature && estimateDataUrlBytes(signature) > MAX_SIGNATURE_BYTES) {
    return {
      ok: false,
      reason: 'A assinatura excede o limite de 100 KB. Limpe e assine novamente.',
    };
  }

  return { ok: true };
}
