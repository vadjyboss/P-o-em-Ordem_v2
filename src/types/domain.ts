import type { Timestamp } from 'firebase/firestore';

export const PRODUCT_CATEGORIES = [
  'Pão Tradicional',
  'Pão de Forma',
  'Pão Especial',
  'Pastelaria',
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const PRODUCT_UNITS = ['unidade', 'kg', 'tabuleiro'] as const;
export type ProductUnit = (typeof PRODUCT_UNITS)[number];

export const CLIENT_TYPES = ['fixo', 'ocasional'] as const;
export type ClientType = (typeof CLIENT_TYPES)[number];

export type OrderShift = 'manha' | 'tarde';
export type OrderStatus = 'rascunho' | 'confirmada' | 'em_distribuicao' | 'entregue';
export type DeliveryNoteStatus = 'emitida' | 'anulada';

export interface Client {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  nif?: string;
  contact: string;
  address: string;
  route: string;
  type: ClientType;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Product {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  category: ProductCategory;
  unit: ProductUnit;
  unitPrice: number;
  active: boolean;
  erpRef?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StandardLine {
  id: string;
  ownerId: string;
  clientId: string;
  productId: string;
  qty: number;
  weekday: string; // '0'..'6' ou 'todos'
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OrderItem {
  productId: string;
  productName: string;
  category: ProductCategory;
  unit: ProductUnit;
  unitPrice: number;
  qty: number;
  deliveredQty: number | null;
  divergenceNote: string;
}

export interface Order {
  id: string;
  ownerId: string;
  code: string;
  clientId: string;
  clientName: string;
  route: string;
  deliveryDate: string; // aaaa-mm-dd
  shift: OrderShift;
  status: OrderStatus;
  items: OrderItem[];
  total: number;
  notes: string;
  hasDivergence: boolean;
  receivedBy: string;
  receivedAt: string;
  signature?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DeliveryNote {
  id: string;
  ownerId: string;
  code: string; // GR-AAAA-NNNN
  orderId: string;
  orderCode: string;
  clientSnapshot: {
    id: string;
    code: string;
    name: string;
    nif?: string;
    contact: string;
    address: string;
    route: string;
  };
  items: OrderItem[];
  issuedAt: string;
  issuedBy: string;
  motive: string;
  status: DeliveryNoteStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export function formatCVE(value: number): string {
  const formatted = new Intl.NumberFormat('pt-PT', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
  return `${formatted} CVE`;
}

export function formatDateCV(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}
