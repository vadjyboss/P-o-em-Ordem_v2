import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DELIVERY_NOTE_MOTIVE,
  formatDeliveryNoteCode,
  getCapeVerdeYear,
} from '../domain/deliveryNotes';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { Client, DeliveryNote, Order, OrderItem } from '../types/domain';

export function subscribeDeliveryNotes(
  uid: string,
  onData: (notes: DeliveryNote[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'delivery_notes'), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: DeliveryNote[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<DeliveryNote, 'id'>),
      }));
      list.sort((a, b) => b.code.localeCompare(a.code, 'pt'));
      onData(list);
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

export async function emitDeliveryNoteForOrder(
  uid: string,
  issuedByName: string,
  orderId: string
): Promise<DeliveryNote> {
  // 1. Verificação prévia por consulta para impedir duplicação
  let existingSnap;
  try {
    const q = query(
      collection(db, 'delivery_notes'),
      where('ownerId', '==', uid),
      where('orderId', '==', orderId)
    );
    existingSnap = await getDocs(q);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'delivery_notes', {
      ownerId: uid,
      orderId,
    });
  }

  const activeExisting = existingSnap.docs.find(
    (d) => (d.data() as Partial<DeliveryNote>).status !== 'anulada'
  );
  if (activeExisting) {
    const existingCode = (activeExisting.data() as Partial<DeliveryNote>).code || '';
    throw new Error(
      `Esta encomenda já tem uma guia de remessa emitida (${existingCode}).`
    );
  }

  const noteDocId = `${uid}_${orderId}`;
  const counterRef = doc(db, 'counters', uid);
  const orderRef = doc(db, 'orders', orderId);
  const noteRef = doc(db, 'delivery_notes', noteDocId);

  let emittedNote: DeliveryNote | null = null;

  try {
    await runTransaction(db, async (tx) => {
      const counterSnap = await tx.get(counterRef);
      const orderSnap = await tx.get(orderRef);
      const noteSnap = await tx.get(noteRef);

      if (!orderSnap.exists()) {
        throw new Error('Encomenda não encontrada.');
      }

      const orderData = orderSnap.data() as Omit<Order, 'id'>;
      if (orderData.ownerId !== uid) {
        throw new Error('Sem permissão para emitir guia desta encomenda.');
      }
      if (orderData.status !== 'confirmada') {
        throw new Error(
          'Apenas encomendas no estado "Confirmada" podem emitir guia de remessa.'
        );
      }
      if (noteSnap.exists() && noteSnap.data()?.status !== 'anulada') {
        throw new Error(
          `Esta encomenda já possui uma guia emitida (${noteSnap.data()?.code || ''}).`
        );
      }
      if (!Array.isArray(orderData.items) || orderData.items.length === 0) {
        throw new Error('A encomenda não tem linhas para emitir guia.');
      }

      // Ler cliente atualizado para snapshot
      const clientRef = doc(db, 'clients', orderData.clientId);
      const clientSnap = await tx.get(clientRef);
      const clientData = clientSnap.exists()
        ? (clientSnap.data() as Omit<Client, 'id'>)
        : null;

      const currentSeq = counterSnap.exists()
        ? Number(counterSnap.data()?.guiaSeq || 0)
        : 0;
      const nextSeq = currentSeq + 1;
      const code = formatDeliveryNoteCode(getCapeVerdeYear(), nextSeq);
      const issuedAtIso = new Date().toISOString();

      const clientSnapshot = {
        id: orderData.clientId,
        code: clientData?.code ?? '',
        name: clientData?.name ?? orderData.clientName,
        nif: clientData?.nif ?? '',
        contact: clientData?.contact ?? '',
        address: clientData?.address ?? '',
        route: clientData?.route ?? orderData.route ?? '—',
      };

      const itemsCopy: OrderItem[] = orderData.items.slice(0, 40).map((it) => ({
        productId: it.productId,
        productName: it.productName,
        category: it.category,
        unit: it.unit,
        unitPrice: Number(it.unitPrice),
        qty: Number(it.qty),
        deliveredQty: it.deliveredQty ?? null,
        divergenceNote: it.divergenceNote ?? '',
      }));

      const notePayload = {
        ownerId: uid,
        code,
        orderId,
        orderCode: orderData.code,
        clientSnapshot,
        items: itemsCopy,
        issuedAt: issuedAtIso,
        issuedBy: issuedByName.trim() || 'Operador',
        motive: DELIVERY_NOTE_MOTIVE,
        status: 'emitida' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      // a) Atualizar ou criar documento counters
      if (counterSnap.exists()) {
        tx.update(counterRef, {
          guiaSeq: nextSeq,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(counterRef, {
          ownerId: uid,
          guiaSeq: nextSeq,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // b) Criar guia de remessa
      tx.set(noteRef, notePayload);

      // c) Atualizar estado da encomenda para em_distribuicao
      tx.update(orderRef, {
        status: 'em_distribuicao',
        updatedAt: serverTimestamp(),
      });

      emittedNote = {
        id: noteDocId,
        ownerId: uid,
        code,
        orderId,
        orderCode: orderData.code,
        clientSnapshot,
        items: itemsCopy,
        issuedAt: issuedAtIso,
        issuedBy: issuedByName.trim() || 'Operador',
        motive: DELIVERY_NOTE_MOTIVE,
        status: 'emitida',
      };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      !error.message.toLowerCase().includes('permission') &&
      !error.message.toLowerCase().includes('insufficient')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `transaction(counters/${uid},delivery_notes/${noteDocId},orders/${orderId})`, {
      uid,
      orderId,
    });
  }

  if (!emittedNote) {
    throw new Error('Não foi possível concluir a emissão da guia.');
  }

  return emittedNote;
}
