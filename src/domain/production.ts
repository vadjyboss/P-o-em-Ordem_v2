import {
  PRODUCT_CATEGORIES,
  type Order,
  type OrderShift,
  type OrderStatus,
  type ProductCategory,
  type ProductUnit,
} from '../types/domain';

export const PRODUCTION_ELIGIBLE_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'confirmada',
  'em_distribuicao',
  'entregue',
]);

export interface ProductionItemAggregate {
  productId: string;
  productName: string;
  category: ProductCategory;
  unit: ProductUnit;
  totalQty: number;
  totalValue: number;
  orderCount: number;
}

export interface ProductionCategoryGroup {
  category: ProductCategory;
  items: ProductionItemAggregate[];
  subtotalQty: number;
  subtotalValue: number;
}

export interface ProductionSummary {
  categories: ProductionCategoryGroup[];
  orderCount: number;
  distinctProductCount: number;
  globalQty: number;
  globalValue: number;
  includedOrders: Order[];
}

export function extractAvailableRoutes(orders: Order[]): string[] {
  const routes = new Set<string>();
  for (const order of orders) {
    if (!PRODUCTION_ELIGIBLE_STATUSES.has(order.status)) continue;
    if (order.route && order.route.trim()) {
      routes.add(order.route.trim());
    }
  }
  return Array.from(routes).sort((a, b) => a.localeCompare(b, 'pt'));
}

export function aggregateProduction(
  orders: Order[],
  shift: OrderShift,
  routeFilter: string = 'todas'
): ProductionSummary {
  const includedOrders = orders.filter((order) => {
    if (!PRODUCTION_ELIGIBLE_STATUSES.has(order.status)) return false;
    if (order.shift !== shift) return false;
    if (routeFilter !== 'todas' && (order.route || '—') !== routeFilter) return false;
    return true;
  });

  const itemMap = new Map<string, ProductionItemAggregate>();

  for (const order of includedOrders) {
    const seenInOrder = new Set<string>();
    for (const item of order.items) {
      if (!Number.isFinite(item.qty) || item.qty <= 0) continue;

      const existing = itemMap.get(item.productId);
      const lineValue = Math.round(item.qty * item.unitPrice * 100) / 100;

      if (existing) {
        existing.totalQty += item.qty;
        existing.totalValue = Math.round((existing.totalValue + lineValue) * 100) / 100;
        if (!seenInOrder.has(item.productId)) {
          existing.orderCount += 1;
        }
      } else {
        itemMap.set(item.productId, {
          productId: item.productId,
          productName: item.productName,
          category: item.category,
          unit: item.unit,
          totalQty: item.qty,
          totalValue: lineValue,
          orderCount: 1,
        });
      }
      seenInOrder.add(item.productId);
    }
  }

  const byCategory = new Map<ProductCategory, ProductionItemAggregate[]>();
  for (const cat of PRODUCT_CATEGORIES) {
    byCategory.set(cat, []);
  }

  for (const agg of itemMap.values()) {
    const bucket = byCategory.get(agg.category);
    if (bucket) {
      bucket.push(agg);
    } else {
      byCategory.set(agg.category, [agg]);
    }
  }

  const categories: ProductionCategoryGroup[] = [];
  let globalQty = 0;
  let globalValue = 0;

  for (const [category, items] of byCategory.entries()) {
    if (items.length === 0) continue;
    items.sort((a, b) => a.productName.localeCompare(b.productName, 'pt'));

    const subtotalQty = items.reduce((acc, it) => acc + it.totalQty, 0);
    const subtotalValue =
      Math.round(items.reduce((acc, it) => acc + it.totalValue, 0) * 100) / 100;

    globalQty += subtotalQty;
    globalValue = Math.round((globalValue + subtotalValue) * 100) / 100;

    categories.push({
      category,
      items,
      subtotalQty,
      subtotalValue,
    });
  }

  return {
    categories,
    orderCount: includedOrders.length,
    distinctProductCount: itemMap.size,
    globalQty,
    globalValue,
    includedOrders,
  };
}
