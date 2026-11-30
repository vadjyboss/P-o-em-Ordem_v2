import { Printer, X } from 'lucide-react';
import { formatDateTimeCV, ISSUER_INFO } from '../domain/deliveryNotes';
import { calculateOrderItemSubtotal, calculateOrderTotal } from '../domain/orders';
import { formatCVE, type DeliveryNote } from '../types/domain';

interface DeliveryNotePrintModalProps {
  note: DeliveryNote | null;
  onClose: () => void;
}

export function DeliveryNotePrintModal({ note, onClose }: DeliveryNotePrintModalProps) {
  if (!note) return null;

  const totalQty = note.items.reduce((acc, it) => acc + (Number(it.qty) || 0), 0);
  const totalValue = calculateOrderTotal(note.items);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 print:static print:inset-auto print:bg-white print:p-0 print:block"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guia-print-title"
    >
      <div className="w-full sm:max-w-3xl bg-white rounded-t-3xl sm:rounded-2xl border border-stone-200 max-h-[94vh] flex flex-col print:max-w-none print:max-h-none print:border-0 print:rounded-none print:block">
        {/* Barra de ações (oculta na impressão) */}
        <div className="print:hidden px-5 py-3.5 border-b border-stone-200 flex items-center justify-between gap-3">
          <div>
            <h2 id="guia-print-title" className="text-base font-bold text-stone-900">
              Guia de Remessa <span className="font-mono-tabular">{note.code}</span>
            </h2>
            <p className="text-xs text-stone-500">
              Pré-visualização A4 · Encomenda {note.orderCode}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir / Guardar PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-500 hover:text-stone-900 rounded-xl cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Documento A4 */}
        <div className="p-5 sm:p-8 overflow-y-auto flex-1 print:p-0 print:overflow-visible">
          <article className="bg-white text-black space-y-6 text-sm">
            {/* Cabeçalho Emitente vs Documento */}
            <div className="border-b-2 border-stone-900 pb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 print:flex-row">
              <div className="space-y-1">
                <p className="text-lg font-bold tracking-tight">{ISSUER_INFO.name}</p>
                <p className="text-xs text-stone-700">{ISSUER_INFO.address}</p>
                <p className="text-xs text-stone-700 font-mono-tabular">
                  {ISSUER_INFO.nif} · Tel: {ISSUER_INFO.contact}
                </p>
              </div>

              <div className="sm:text-right print:text-right space-y-1 shrink-0">
                <p className="text-xs font-semibold text-stone-600">GUIA DE REMESSA</p>
                <p className="text-xl font-bold font-mono-tabular">{note.code}</p>
                <p className="text-xs text-stone-700 font-mono-tabular">
                  Emissão: {formatDateTimeCV(note.issuedAt)}
                </p>
              </div>
            </div>

            {/* Dados do Cliente e Referência */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 print:grid-cols-2">
              <div className="border border-stone-300 rounded-xl print:rounded-md p-3.5 space-y-1">
                <p className="text-xs font-semibold text-stone-600">Destinatário / Cliente</p>
                <p className="font-bold text-stone-900">
                  {note.clientSnapshot.code ? `${note.clientSnapshot.code} — ` : ''}
                  {note.clientSnapshot.name}
                </p>
                <p className="text-xs text-stone-700">
                  {note.clientSnapshot.address || 'Morada não especificada'}
                </p>
                <p className="text-xs text-stone-700 font-mono-tabular">
                  Tel: {note.clientSnapshot.contact || '—'}
                  {note.clientSnapshot.nif ? ` · NIF: ${note.clientSnapshot.nif}` : ''}
                </p>
              </div>

              <div className="border border-stone-300 rounded-xl print:rounded-md p-3.5 space-y-1">
                <p className="text-xs font-semibold text-stone-600">Dados de Expedição</p>
                <p className="text-xs text-stone-800">
                  Encomenda: <strong className="font-mono-tabular">{note.orderCode}</strong>
                </p>
                <p className="text-xs text-stone-800">
                  Rota: <strong className="font-mono-tabular">{note.clientSnapshot.route || '—'}</strong>
                </p>
                <p className="text-xs text-stone-800">
                  Emitido por: <strong>{note.issuedBy}</strong>
                </p>
              </div>
            </div>

            {/* Tabela de Artigos */}
            <div className="border border-stone-300 rounded-xl print:rounded-md overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-stone-100 print:bg-stone-100 border-b border-stone-300 text-xs text-stone-700">
                    <th className="py-2.5 px-3 font-semibold">Artigo</th>
                    <th className="py-2.5 px-2 font-semibold">Un.</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Qtd.</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Preço Unit.</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200 text-xs sm:text-sm">
                  {note.items.map((item) => (
                    <tr key={item.productId}>
                      <td className="py-2 px-3 font-medium text-stone-900">
                        {item.productName}{' '}
                        <span className="text-xs text-stone-500">({item.category})</span>
                      </td>
                      <td className="py-2 px-2 text-stone-600">{item.unit}</td>
                      <td className="py-2 px-3 text-right font-mono-tabular font-bold text-stone-900">
                        {item.qty}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular text-stone-700">
                        {formatCVE(item.unitPrice)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular font-semibold text-stone-900">
                        {formatCVE(calculateOrderItemSubtotal(item.qty, item.unitPrice))}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-stone-400 bg-stone-50 font-bold text-sm">
                    <td colSpan={2} className="py-2.5 px-3">
                      Total ({note.items.length} linhas)
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular">{totalQty}</td>
                    <td className="py-2.5 px-3" />
                    <td className="py-2.5 px-3 text-right font-mono-tabular">
                      {formatCVE(totalValue)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Motivo */}
            <div className="border border-stone-300 rounded-xl print:rounded-md p-3 bg-stone-50 print:bg-white">
              <p className="text-xs font-semibold text-stone-600 mb-0.5">Motivo do transporte</p>
              <p className="text-xs text-stone-900">{note.motive}</p>
            </div>

            {/* Espaço para assinaturas manuscritas */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-6 print:grid-cols-2">
              <div className="space-y-8">
                <p className="text-xs font-semibold text-stone-700">O Emitente / Expedição</p>
                <div className="border-t border-stone-500 pt-1.5 text-xs text-stone-500">
                  Assinatura e Data
                </div>
              </div>
              <div className="space-y-8">
                <p className="text-xs font-semibold text-stone-700">
                  Recebido por (Conferência no Cliente)
                </p>
                <div className="border-t border-stone-500 pt-1.5 text-xs text-stone-500">
                  Nome legível, Assinatura e Hora
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
}
