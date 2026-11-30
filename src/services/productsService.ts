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
import type { Product, ProductCategory, ProductUnit } from '../types/domain';

export interface ProductFormInput {
  code: string;
  name: string;
  category: ProductCategory;
  unit: ProductUnit;
  unitPrice: number;
  erpRef?: string;
  active: boolean;
}

export function subscribeProducts(
  uid: string,
  onData: (products: Product[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'products'), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Product[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Product, 'id'>),
      }));
      list.sort((a, b) => a.code.localeCompare(b.code, 'pt'));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'products', { ownerId: uid });
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function createProduct(uid: string, input: ProductFormInput): Promise<string> {
  const payload = {
    ownerId: uid,
    code: input.code.trim().toUpperCase(),
    name: input.name.trim(),
    category: input.category,
    unit: input.unit,
    unitPrice: Number(input.unitPrice),
    erpRef: (input.erpRef ?? '').trim(),
    active: Boolean(input.active),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = await addDoc(collection(db, 'products'), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'products', payload);
  }
}

export async function updateProduct(productId: string, input: ProductFormInput): Promise<void> {
  const payload = {
    code: input.code.trim().toUpperCase(),
    name: input.name.trim(),
    category: input.category,
    unit: input.unit,
    unitPrice: Number(input.unitPrice),
    erpRef: (input.erpRef ?? '').trim(),
    active: Boolean(input.active),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'products', productId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`, payload);
  }
}

export async function toggleProductActive(productId: string, active: boolean): Promise<void> {
  const payload = {
    active,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'products', productId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`, payload);
  }
}
