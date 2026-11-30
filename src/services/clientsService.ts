import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { Client, ClientType } from '../types/domain';

export interface ClientFormInput {
  code: string;
  name: string;
  nif?: string;
  contact: string;
  address: string;
  route: string;
  type: ClientType;
  active: boolean;
}

export function subscribeClients(
  uid: string,
  onData: (clients: Client[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'clients'), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Client[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Client, 'id'>),
      }));
      list.sort((a, b) => a.code.localeCompare(b.code, 'pt'));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'clients', { ownerId: uid });
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function createClient(uid: string, input: ClientFormInput): Promise<string> {
  const payload = {
    ownerId: uid,
    code: input.code.trim().toUpperCase(),
    name: input.name.trim(),
    nif: (input.nif ?? '').trim(),
    contact: input.contact.trim(),
    address: input.address.trim(),
    route: input.route.trim() || '—',
    type: input.type,
    active: Boolean(input.active),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = await addDoc(collection(db, 'clients'), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'clients', payload);
  }
}

export async function updateClient(clientId: string, input: ClientFormInput): Promise<void> {
  const payload = {
    code: input.code.trim().toUpperCase(),
    name: input.name.trim(),
    nif: (input.nif ?? '').trim(),
    contact: input.contact.trim(),
    address: input.address.trim(),
    route: input.route.trim() || '—',
    type: input.type,
    active: Boolean(input.active),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'clients', clientId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `clients/${clientId}`, payload);
  }
}

export async function toggleClientActive(clientId: string, active: boolean): Promise<void> {
  const payload = {
    active,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'clients', clientId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `clients/${clientId}`, payload);
  }
}
