import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  calculateOrderTotal,
  canEditOrderQuantities,
  generateNextOrderCode,
  sanitizeOrderItems,
  validateOrderItems,
  validateOrderTransition,
} from '../domain/orders';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  DeliveryNote,
  Order,
  OrderItem,
  OrderShift,
  OrderStatus,
  StandardLine,
} from '../types/domain';

export interface CreateOrderInput {
  clientId: string;
  clientName: string;
  route: string;
  deliveryDate: string;
  shift: OrderShift;
  status: 'rascunho' | 'confirmada';
  items: OrderItem[];
  notes: string;
}

export interface UpdateOrderInput {
  clientId: string;
  clientName: string;
  route: string;
  deliveryDate: string;
  shift: OrderShift;
  status: OrderStatus;
  items: OrderItem[];
  notes: string;
}

export function subscribeOrdersByDate(
  uid: string,
  deliveryDate: string,
  onData: (orders: Order[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'orders'),
    where('ownerId', '==', uid),
    where('deliveryDate', '==', deliveryDate)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: Order[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Order, 'id'>),
      }));
      list.sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() ?? 0;
        const bTime = b.createdAt?.toMillis?.() ?? 0;
        if (bTime !== aTime) return bTime - aTime;
        return b.code.localeCompare(a.code, 'pt');
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'orders', {
          ownerId: uid,
          deliveryDate,
        });
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export function subscribeActiveDeliveryNoteOrderIds(
  uid: string,
  onData: (orderIdsWithGuide: Set<string>) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'delivery_notes'), where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const ids = new Set<string>();
      for (const docSnap of snapshot.docs) {
        const note = docSnap.data() as Omit<DeliveryNote, 'id'>;
        if (note.status !== 'anulada' && note.orderId) {
          ids.add(note.orderId);
        }
      }
      onData(ids);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'delivery_notes', { ownerId: uid });
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function getStandardLinesForClient(
  uid: string,
  clientId: string
): Promise<StandardLine[]> {
  try {
    const q = query(
      collection(db, 'standard_lines'),
      where('ownerId', '==', uid),
      where('clientId', '==', clientId)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<StandardLine, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'standard_lines', {
      ownerId: uid,
      clientId,
    });
  }
}

export async function getLastOrderForClient(
  uid: string,
  clientId: string,
  excludeOrderId?: string
): Promise<Order | null> {
  try {
    const q = query(
      collection(db, 'orders'),
      where('ownerId', '==', uid),
      where('clientId', '==', clientId)
    );
    const snap = await getDocs(q);
    const orders: Order[] = snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Order, 'id'>),
      }))
      .filter((o) => o.id !== excludeOrderId && o.items && o.items.length > 0);

    if (orders.length === 0) return null;

    orders.sort((a, b) => {
      const dateCmp = b.deliveryDate.localeCompare(a.deliveryDate);
      if (dateCmp !== 0) return dateCmp;
      const aTime = a.createdAt?.toMillis?.() ?? 0;
      const bTime = b.createdAt?.toMillis?.() ?? 0;
      return bTime - aTime;
    });

    return orders[0];
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders', {
      ownerId: uid,
      clientId,
    });
  }
}

async function orderHasActiveDeliveryNote(uid: string, orderId: string): Promise<boolean> {
  try {
    const q = query(
      collection(db, 'delivery_notes'),
      where('ownerId', '==', uid),
      where('orderId', '==', orderId)
    );
    const snap = await getDocs(q);
    return snap.docs.some((d) => (d.data() as Partial<DeliveryNote>).status !== 'anulada');
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'delivery_notes', {
      ownerId: uid,
      orderId,
    });
  }
}

export async function createOrder(
  uid: string,
  input: CreateOrderInput,
  existingOrdersForDate: Pick<Order, 'code'>[]
): Promise<string> {
  const cleanItems = sanitizeOrderItems(input.items);
  const validation = validateOrderItems(cleanItems);
  if (!validation.ok) {
    throw new Error(validation.reason || 'Linhas de encomenda inválidas.');
  }

  const code = generateNextOrderCode(input.deliveryDate, existingOrdersForDate);
  const total = calculateOrderTotal(cleanItems);

  const payload = {
    ownerId: uid,
    code,
    clientId: input.clientId,
    clientName: input.clientName,
    route: input.route || '—',
    deliveryDate: input.deliveryDate,
    shift: input.shift,
    status: input.status,
    items: cleanItems,
    total,
    notes: input.notes.trim(),
    hasDivergence: false,
    receivedBy: '',
    receivedAt: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = await addDoc(collection(db, 'orders'), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'orders', payload);
  }
}

export async function updateOrder(
  uid: string,
  orderId: string,
  currentStatus: OrderStatus,
  input: UpdateOrderInput
): Promise<void> {
  const hasGuide = await orderHasActiveDeliveryNote(uid, orderId);
  if (!canEditOrderQuantities(currentStatus, hasGuide)) {
    throw new Error(
      hasGuide
        ? 'Esta encomenda já tem uma guia de remessa emitida e não pode ser editada.'
        : 'Este estado de encomenda já não permite edição.'
    );
  }

  if (input.status !== currentStatus) {
    const transition = validateOrderTransition(
      { status: currentStatus, items: input.items },
      input.status
    );
    if (!transition.ok) {
      throw new Error(transition.reason || 'Transição de estado inválida.');
    }
  }

  const cleanItems = sanitizeOrderItems(input.items);
  const itemsCheck = validateOrderItems(cleanItems);
  if (!itemsCheck.ok) {
    throw new Error(itemsCheck.reason || 'Linhas de encomenda inválidas.');
  }

  const total = calculateOrderTotal(cleanItems);

  const payload =
    currentStatus === 'rascunho'
      ? {
          clientId: input.clientId,
          clientName: input.clientName,
          route: input.route || '—',
          deliveryDate: input.deliveryDate,
          shift: input.shift,
          status: input.status,
          items: cleanItems,
          total,
          notes: input.notes.trim(),
          updatedAt: serverTimestamp(),
        }
      : {
          items: cleanItems,
          total,
          notes: input.notes.trim(),
          updatedAt: serverTimestamp(),
        };

  try {
    await updateDoc(doc(db, 'orders', orderId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`, payload);
  }
}

export async function confirmOrder(uid: string, orderId: string): Promise<void> {
  let snap;
  try {
    snap = await getDoc(doc(db, 'orders', orderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `orders/${orderId}`);
  }

  if (!snap.exists()) {
    throw new Error('Encomenda não encontrada.');
  }

  const current = snap.data() as Omit<Order, 'id'>;
  if (current.ownerId !== uid) {
    throw new Error('Sem permissão para confirmar esta encomenda.');
  }

  const transition = validateOrderTransition(
    { status: current.status, items: current.items },
    'confirmada'
  );
  if (!transition.ok) {
    throw new Error(transition.reason || 'Não é possível confirmar esta encomenda.');
  }

  const payload = {
    status: 'confirmada' as OrderStatus,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'orders', orderId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`, payload);
  }
}

export interface CompleteDeliveryInput {
  items: OrderItem[];
  hasDivergence: boolean;
  receivedBy: string;
  receivedAt: string;
  signature?: string;
}

export async function completeOrderDelivery(
  orderId: string,
  input: CompleteDeliveryInput
): Promise<{ queuedOffline: boolean }> {
  const cleanItems: OrderItem[] = input.items.slice(0, 40).map((it) => {
    const delivered =
      it.deliveredQty !== null && it.deliveredQty !== undefined
        ? Number(it.deliveredQty)
        : Number(it.qty);
    const note = delivered !== Number(it.qty) ? (it.divergenceNote ?? '').trim() : '';
    return {
      productId: it.productId,
      productName: it.productName,
      category: it.category,
      unit: it.unit,
      unitPrice: Number(it.unitPrice),
      qty: Number(it.qty),
      deliveredQty: delivered,
      divergenceNote: note,
    };
  });

  const payload = {
    items: cleanItems,
    status: 'entregue' as const,
    hasDivergence: Boolean(input.hasDivergence),
    receivedBy: input.receivedBy.trim(),
    receivedAt: input.receivedAt,
    signature: input.signature || '',
    updatedAt: serverTimestamp(),
  };

  let settled = false;
  let timedOut = false;
  const writePromise = updateDoc(doc(db, 'orders', orderId), payload)
    .then(() => {
      settled = true;
    })
    .catch((error) => {
      settled = true;
      if (timedOut) {
        console.error('Erro Firestore ao sincronizar entrega:', {
          colecao: `orders/${orderId}`,
          operacao: OperationType.UPDATE,
          erro: error instanceof Error ? error.message : String(error),
          payload: import.meta.env.DEV ? payload : '[oculto em produção]',
        });
        return;
      }
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`, payload);
    });

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    timedOut = true;
    return { queuedOffline: true };
  }

  await Promise.race([
    writePromise,
    new Promise<void>((resolve) =>
      setTimeout(() => {
        timedOut = true;
        resolve();
      }, 2000)
    ),
  ]);

  return { queuedOffline: !settled };
}

