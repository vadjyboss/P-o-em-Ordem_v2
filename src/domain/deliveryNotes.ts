import type { Order } from '../types/domain';

export const ISSUER_INFO = {
  name: 'Padaria Pão em Ordem, Lda.',
  nif: '000 000 100',
  address: 'Rua da Padaria, nº 10 · Mindelo, São Vicente · Cabo Verde',
  contact: '000 000 100',
} as const;

export const DELIVERY_NOTE_MOTIVE =
  'Transporte de mercadoria — documento interno de demonstração, sem valor fiscal';

export function getCapeVerdeYear(now: Date = new Date()): number {
  const yearStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Atlantic/Cape_Verde',
    year: 'numeric',
  }).format(now);
  const parsed = Number(yearStr);
  return Number.isFinite(parsed) ? parsed : now.getFullYear();
}

export function formatDeliveryNoteCode(year: number, seq: number): string {
  const padded = String(Math.max(1, seq)).padStart(4, '0');
  return `GR-${year}-${padded}`;
}

export function formatDateTimeCV(isoOrDate?: string | Date): string {
  if (!isoOrDate) return '—';
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return String(isoOrDate);
  return new Intl.DateTimeFormat('pt-PT', {
    timeZone: 'Atlantic/Cape_Verde',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function canEmitDeliveryNote(
  order: Pick<Order, 'status' | 'items'>,
  hasExistingGuide: boolean
): { ok: boolean; reason?: string } {
  if (hasExistingGuide) {
    return {
      ok: false,
      reason: 'Esta encomenda já possui uma guia de remessa emitida.',
    };
  }
  if (order.status !== 'confirmada') {
    return {
      ok: false,
      reason: 'Apenas encomendas no estado "Confirmada" podem emitir guia de remessa.',
    };
  }
  if (!order.items || order.items.length === 0) {
    return {
      ok: false,
      reason: 'A encomenda não tem artigos para expedir.',
    };
  }
  return { ok: true };
}
