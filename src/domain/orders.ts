import type {
  Order,
  OrderItem,
  OrderShift,
  OrderStatus,
  Product,
  StandardLine,
} from '../types/domain';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  rascunho: 'Rascunho',
  confirmada: 'Confirmada',
  em_distribuicao: 'Em distribuição',
  entregue: 'Entregue',
};

export const ORDER_SHIFT_LABELS: Record<OrderShift, string> = {
  manha: 'Manhã',
  tarde: 'Tarde',
};

const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  rascunho: ['confirmada'],
  confirmada: ['em_distribuicao'],
  em_distribuicao: ['entregue'],
  entregue: [],
};

export function getTodayCapeVerdeISO(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Atlantic/Cape_Verde',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Devolve o dia da semana ('0' = domingo ... '6' = sábado) a partir de 'aaaa-mm-dd'.
 */
export function getWeekdayFromISODate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return String(new Date().getDay());
  }
  const [year, month, day] = parts;
  const utcMidday = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return String(utcMidday.getUTCDay());
}

export function calculateOrderItemSubtotal(qty: number, unitPrice: number): number {
  const safeQty = Number.isFinite(qty) && qty > 0 ? qty : 0;
  const safePrice = Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : 0;
  return Math.round(safeQty * safePrice * 100) / 100;
}

export function calculateOrderTotal(items: Pick<OrderItem, 'qty' | 'unitPrice'>[]): number {
  const sum = items.reduce(
    (acc, item) => acc + calculateOrderItemSubtotal(item.qty, item.unitPrice),
    0
  );
  return Math.round(sum * 100) / 100;
}

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

export function validateOrderItems(items: OrderItem[]): { ok: boolean; reason?: string } {
  if (!Array.isArray(items) || items.length === 0) {
    return { ok: false, reason: 'Adicione pelo menos um artigo à encomenda.' };
  }
  if (items.length > 40) {
    return { ok: false, reason: 'Uma encomenda pode ter no máximo 40 linhas.' };
  }
  for (const item of items) {
    if (!Number.isFinite(item.qty) || item.qty <= 0) {
      return {
        ok: false,
        reason: `A quantidade de "${item.productName}" deve ser maior que zero.`,
      };
    }
  }
  return { ok: true };
}

export function validateOrderTransition(
  order: Pick<Order, 'status' | 'items'>,
  nextStatus: OrderStatus
): { ok: boolean; reason?: string } {
  if (!canTransitionOrderStatus(order.status, nextStatus)) {
    return {
      ok: false,
      reason: `Não é possível passar de "${ORDER_STATUS_LABELS[order.status]}" para "${ORDER_STATUS_LABELS[nextStatus]}".`,
    };
  }
  if (nextStatus === 'confirmada') {
    return validateOrderItems(order.items);
  }
  return { ok: true };
}

export function canEditOrderQuantities(
  status: OrderStatus,
  hasDeliveryNote: boolean
): boolean {
  if (hasDeliveryNote) return false;
  return status === 'rascunho' || status === 'confirmada';
}

export function sanitizeOrderItems(items: OrderItem[]): OrderItem[] {
  return items
    .filter((it) => Number.isFinite(it.qty) && it.qty > 0)
    .slice(0, 40)
    .map((it) => ({
      productId: it.productId,
      productName: it.productName,
      category: it.category,
      unit: it.unit,
      unitPrice: Number(it.unitPrice),
      qty: Number(it.qty),
      deliveredQty: it.deliveredQty ?? null,
      divergenceNote: it.divergenceNote ?? '',
    }));
}

export function buildItemsFromStandardLines(
  lines: StandardLine[],
  deliveryDate: string,
  productsById: Map<string, Product>
): OrderItem[] {
  const targetWeekday = getWeekdayFromISODate(deliveryDate);

  // Separar linhas específicas do dia da semana das linhas 'todos'
  const specificByProduct = new Map<string, StandardLine>();
  const genericByProduct = new Map<string, StandardLine>();

  for (const line of lines) {
    if (line.weekday === targetWeekday) {
      specificByProduct.set(line.productId, line);
    } else if (line.weekday === 'todos') {
      genericByProduct.set(line.productId, line);
    }
  }

  // Se houver regra específica para um produto no dia da entrega, prevalece sobre 'todos'
  const resolvedLines = new Map<string, StandardLine>(genericByProduct);
  for (const [productId, line] of specificByProduct.entries()) {
    resolvedLines.set(productId, line);
  }

  const items: OrderItem[] = [];
  for (const line of resolvedLines.values()) {
    const product = productsById.get(line.productId);
    if (!product || !product.active) continue;
    if (!Number.isFinite(line.qty) || line.qty <= 0) continue;

    items.push({
      productId: product.id,
      productName: product.name,
      category: product.category,
      unit: product.unit,
      unitPrice: product.unitPrice,
      qty: line.qty,
      deliveredQty: null,
      divergenceNote: '',
    });
  }

  items.sort((a, b) => a.productName.localeCompare(b.productName, 'pt'));
  return items;
}

export function buildItemsFromPreviousOrder(
  previousOrder: Order,
  productsById: Map<string, Product>
): OrderItem[] {
  const items: OrderItem[] = [];
  for (const oldItem of previousOrder.items) {
    const currentProduct = productsById.get(oldItem.productId);
    if (currentProduct && !currentProduct.active) {
      continue;
    }
    items.push({
      productId: oldItem.productId,
      productName: currentProduct?.name ?? oldItem.productName,
      category: currentProduct?.category ?? oldItem.category,
      unit: currentProduct?.unit ?? oldItem.unit,
      unitPrice: currentProduct?.unitPrice ?? oldItem.unitPrice,
      qty: oldItem.qty,
      deliveredQty: null,
      divergenceNote: '',
    });
  }
  return items;
}

export interface OrderClientFilters {
  shift: 'todos' | OrderShift;
  status: 'todos' | OrderStatus;
  clientId: 'todos' | string;
}

export function filterOrders(orders: Order[], filters: OrderClientFilters): Order[] {
  return orders.filter((order) => {
    if (filters.shift !== 'todos' && order.shift !== filters.shift) return false;
    if (filters.status !== 'todos' && order.status !== filters.status) return false;
    if (filters.clientId !== 'todos' && order.clientId !== filters.clientId) return false;
    return true;
  });
}

export function generateNextOrderCode(
  deliveryDate: string,
  existingOrdersForDate: Pick<Order, 'code'>[]
): string {
  const dateCompact = deliveryDate.replace(/-/g, '').slice(2); // AAMMDD
  const prefix = `ENC-${dateCompact}-`;
  let maxSeq = 0;

  for (const ord of existingOrdersForDate) {
    if (ord.code.startsWith(prefix)) {
      const suffix = Number(ord.code.slice(prefix.length));
      if (Number.isFinite(suffix) && suffix > maxSeq) {
        maxSeq = suffix;
      }
    }
  }

  const nextSeq = String(maxSeq + 1).padStart(2, '0');
  return `${prefix}${nextSeq}`;
}
