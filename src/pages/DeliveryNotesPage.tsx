import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  Printer,
  Search,
} from 'lucide-react';
import { DeliveryNotePrintModal } from '../components/DeliveryNotePrintModal';
import { useAuth } from '../contexts/AuthContext';
import { formatDateTimeCV } from '../domain/deliveryNotes';
import { calculateOrderTotal } from '../domain/orders';
import { subscribeDeliveryNotes } from '../services/deliveryNotesService';
import { formatCVE, type DeliveryNote } from '../types/domain';

export function DeliveryNotesPage() {
  const { user } = useAuth();
  const [notes, setNotes] = useState<DeliveryNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [printNote, setPrintNote] = useState<DeliveryNote | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    setError(null);
    const unsub = subscribeDeliveryNotes(
      user.uid,
      (list) => {
        setNotes(list);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [user]);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) =>
        n.code.toLowerCase().includes(q) ||
        n.orderCode.toLowerCase().includes(q) ||
        n.clientSnapshot.name.toLowerCase().includes(q) ||
        (n.clientSnapshot.route || '').toLowerCase().includes(q)
    );
  }, [notes, search]);

  if (!user) return null;

  return (
    <>
      <section className={`space-y-5 ${printNote ? 'print:hidden' : ''}`}>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Guias de Remessa</h1>
          <p className="text-sm text-stone-600 mt-0.5">
            Documentos internos emitidos para transporte e conferência no cliente
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-4">
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar por número da guia (GR-...), encomenda ou cliente..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-stone-50 border border-stone-200 rounded-xl text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-700"
            />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-sm flex items-start gap-2.5"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span className="break-words">{error}</span>
          </div>
        )}

        {loading ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-10 flex flex-col items-center justify-center text-stone-600">
            <Loader2 className="w-6 h-6 animate-spin text-amber-700 mb-2" />
            <p className="text-sm">A carregar guias de remessa...</p>
          </div>
        ) : filteredNotes.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-stone-100 text-stone-500 flex items-center justify-center mx-auto">
              <FileText className="w-5 h-5" />
            </div>
            <h2 className="text-base font-semibold text-stone-900">Sem guias de remessa</h2>
            <p className="text-sm text-stone-600 max-w-md mx-auto">
              {notes.length === 0
                ? 'Ainda não foi emitida nenhuma guia de remessa. Abra uma encomenda no estado "Confirmada" e clique em "Emitir guia".'
                : 'Nenhuma guia corresponde à pesquisa introduzida.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredNotes.map((note) => {
              const totalQty = note.items.reduce((acc, it) => acc + (Number(it.qty) || 0), 0);
              const totalValue = calculateOrderTotal(note.items);

              return (
                <article
                  key={note.id}
                  className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-stone-500 font-mono-tabular">
                          <span className="font-bold text-stone-900">{note.code}</span>
                          <span aria-hidden="true">·</span>
                          <span>{note.orderCode}</span>
                          <span aria-hidden="true">·</span>
                          <span>{note.clientSnapshot.route || '—'}</span>
                        </div>
                        <h2 className="text-base font-semibold text-stone-900 mt-1 truncate">
                          {note.clientSnapshot.name}
                        </h2>
                      </div>

                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{note.status === 'emitida' ? 'Emitida' : 'Anulada'}</span>
                      </span>
                    </div>

                    <p className="text-xs text-stone-500 font-mono-tabular">
                      Emitida em {formatDateTimeCV(note.issuedAt)} · por {note.issuedBy}
                    </p>

                    <div className="flex items-baseline justify-between pt-1">
                      <span className="text-xs text-stone-500">
                        {note.items.length} artigo(s) · {totalQty} un.
                      </span>
                      <span className="text-lg font-bold text-stone-900 font-mono-tabular">
                        {formatCVE(totalValue)}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-stone-100">
                    <button
                      type="button"
                      onClick={() => setPrintNote(note)}
                      className="w-full min-h-[44px] px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                      <span>Ver / Imprimir A4</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <DeliveryNotePrintModal note={printNote} onClose={() => setPrintNote(null)} />
    </>
  );
}
