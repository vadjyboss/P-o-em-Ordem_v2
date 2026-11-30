import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { ClientType, ProductCategory, ProductUnit } from '../types/domain';

export interface SeedProduct {
  code: string;
  name: string;
  category: ProductCategory;
  unit: ProductUnit;
  unitPrice: number;
}

export interface SeedClient {
  code: string;
  name: string;
  type: ClientType;
  route: string;
  contact: string;
  address: string;
}

export interface SeedStandardLine {
  clientCode: string;
  productCode: string;
  qty: number;
  weekday: string;
}

export const DEMO_PRODUCTS: SeedProduct[] = [
  { code: 'P01', name: 'Carcaça', category: 'Pão Tradicional', unit: 'unidade', unitPrice: 15 },
  { code: 'P02', name: 'Hambúrguer', category: 'Pão Especial', unit: 'unidade', unitPrice: 18 },
  { code: 'P03', name: 'Trança', category: 'Pastelaria', unit: 'unidade', unitPrice: 15 },
  { code: 'P04', name: 'Pão Doce Redondo', category: 'Pastelaria', unit: 'unidade', unitPrice: 18 },
  { code: 'P05', name: 'Brindeira', category: 'Pastelaria', unit: 'unidade', unitPrice: 18 },
  { code: 'P06', name: 'Pãozinha', category: 'Pão Tradicional', unit: 'unidade', unitPrice: 15 },
  { code: 'P07', name: 'Bomba', category: 'Pastelaria', unit: 'unidade', unitPrice: 18 },
  { code: 'P08', name: 'Pão de Canela', category: 'Pastelaria', unit: 'unidade', unitPrice: 20 },
  { code: 'P09', name: 'Pão de Leite', category: 'Pão Especial', unit: 'unidade', unitPrice: 20 },
  { code: 'P10', name: 'Forma Grande', category: 'Pão de Forma', unit: 'unidade', unitPrice: 130 },
  { code: 'P11', name: 'Forma Pequena', category: 'Pão de Forma', unit: 'unidade', unitPrice: 100 },
  { code: 'P12', name: 'Carcaça Fibra', category: 'Pão Especial', unit: 'unidade', unitPrice: 15 },
  { code: 'P13', name: 'Pão de Côco', category: 'Pastelaria', unit: 'unidade', unitPrice: 15 },
];

export const DEMO_CLIENTS: SeedClient[] = [
  {
    code: 'C01',
    name: 'Posto Fragatas',
    type: 'fixo',
    route: 'ROT-002',
    contact: '000 000 201',
    address: 'Rua das Fragatas, nº 12',
  },
  {
    code: 'C02',
    name: 'Meu Super',
    type: 'fixo',
    route: 'ROT-002',
    contact: '000 000 202',
    address: 'Av. da Liberdade, nº 45',
  },
  {
    code: 'C03',
    name: 'Mercearia Salamansa Norte',
    type: 'fixo',
    route: 'ROT-001',
    contact: '000 000 205',
    address: 'Estrada de Salamansa, Norte',
  },
  {
    code: 'C04',
    name: 'Mini-Mercado Salamansa Sul',
    type: 'fixo',
    route: 'ROT-001',
    contact: '000 000 206',
    address: 'Largo de Salamansa, Sul',
  },
  {
    code: 'C05',
    name: 'Bar e Snack Horizonte',
    type: 'fixo',
    route: 'ROT-001',
    contact: '000 000 207',
    address: 'Rua do Miradouro, nº 8',
  },
  {
    code: 'C06',
    name: 'Cantina Escola Amizade',
    type: 'fixo',
    route: 'ROT-003',
    contact: '000 000 208',
    address: 'Bairro da Amizade, s/n',
  },
  {
    code: 'C07',
    name: 'Café Brisa do Mar',
    type: 'fixo',
    route: 'ROT-004',
    contact: '000 000 212',
    address: 'Av. Marginal, nº 30',
  },
  {
    code: 'C08',
    name: 'Mercearia Central',
    type: 'ocasional',
    route: '—',
    contact: '000 000 301',
    address: 'Rua de Lisboa, nº 5',
  },
  {
    code: 'C09',
    name: 'Café Sol Nascente',
    type: 'ocasional',
    route: '—',
    contact: '000 000 302',
    address: 'Praça Nova, nº 18',
  },
  {
    code: 'C10',
    name: 'Mini-Mercado Horizonte',
    type: 'ocasional',
    route: '—',
    contact: '000 000 303',
    address: 'Rua Bela Vista, nº 22',
  },
];

export const DEMO_STANDARD_LINES: SeedStandardLine[] = [
  { clientCode: 'C01', productCode: 'P01', qty: 120, weekday: 'todos' },
  { clientCode: 'C01', productCode: 'P02', qty: 40, weekday: 'todos' },
  { clientCode: 'C02', productCode: 'P01', qty: 100, weekday: 'todos' },
  { clientCode: 'C02', productCode: 'P10', qty: 8, weekday: 'todos' },
  { clientCode: 'C03', productCode: 'P01', qty: 60, weekday: 'todos' },
  { clientCode: 'C03', productCode: 'P06', qty: 30, weekday: 'todos' },
  { clientCode: 'C04', productCode: 'P01', qty: 45, weekday: 'todos' },
  { clientCode: 'C05', productCode: 'P01', qty: 25, weekday: 'todos' },
  { clientCode: 'C06', productCode: 'P01', qty: 50, weekday: 'todos' },
  { clientCode: 'C07', productCode: 'P09', qty: 20, weekday: 'todos' },
];

export interface SeedResult {
  status: 'seeded' | 'already_exists';
  clientsCount: number;
  productsCount: number;
  standardLinesCount: number;
}

export async function seedDemoData(uid: string): Promise<SeedResult> {
  // 1. Verificar idempotência: o cliente com código 'C01' já existe para o utilizador atual?
  let existingClientsSnap;
  try {
    const q = query(collection(db, 'clients'), where('ownerId', '==', uid));
    existingClientsSnap = await getDocs(q);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'clients', { ownerId: uid });
  }

  const hasC01 = existingClientsSnap.docs.some((docSnap) => {
    const code = docSnap.data()?.code;
    return typeof code === 'string' && code.trim().toUpperCase() === 'C01';
  });

  if (hasC01) {
    return {
      status: 'already_exists',
      clientsCount: 0,
      productsCount: 0,
      standardLinesCount: 0,
    };
  }

  // 2. Inserir Clientes, Produtos e Linhas Padrão num único writeBatch atómico
  const batch = writeBatch(db);
  const clientIdByCode = new Map<string, string>();
  const productIdByCode = new Map<string, string>();

  for (const c of DEMO_CLIENTS) {
    const clientDocId = `${uid}_${c.code}`;
    clientIdByCode.set(c.code, clientDocId);
    batch.set(doc(db, 'clients', clientDocId), {
      ownerId: uid,
      code: c.code,
      name: c.name,
      nif: '',
      contact: c.contact,
      address: c.address,
      route: c.route,
      type: c.type,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const p of DEMO_PRODUCTS) {
    const productDocId = `${uid}_${p.code}`;
    productIdByCode.set(p.code, productDocId);
    batch.set(doc(db, 'products', productDocId), {
      ownerId: uid,
      code: p.code,
      name: p.name,
      category: p.category,
      unit: p.unit,
      unitPrice: p.unitPrice,
      active: true,
      erpRef: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const line of DEMO_STANDARD_LINES) {
    const clientId = clientIdByCode.get(line.clientCode);
    const productId = productIdByCode.get(line.productCode);
    if (!clientId || !productId) continue;

    const lineDocId = `${uid}_SL_${line.clientCode}_${line.productCode}`;
    batch.set(doc(db, 'standard_lines', lineDocId), {
      ownerId: uid,
      clientId,
      productId,
      qty: line.qty,
      weekday: line.weekday,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch(clients,products,standard_lines)', {
      uid,
      clients: DEMO_CLIENTS.length,
      products: DEMO_PRODUCTS.length,
      standardLines: DEMO_STANDARD_LINES.length,
    });
  }

  return {
    status: 'seeded',
    clientsCount: DEMO_CLIENTS.length,
    productsCount: DEMO_PRODUCTS.length,
    standardLinesCount: DEMO_STANDARD_LINES.length,
  };
}
