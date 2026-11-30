import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Package,
  Database,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  Info,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { seedDemoData } from '../data/seedData';

interface FeedbackState {
  type: 'success' | 'info' | 'error';
  message: string;
}

export function MorePage() {
  const { user } = useAuth();
  const [seeding, setSeeding] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const handleSeedDemo = async () => {
    if (!user || seeding) return;
    setSeeding(true);
    setFeedback(null);
    try {
      const res = await seedDemoData(user.uid);
      if (res.status === 'already_exists') {
        setFeedback({
          type: 'info',
          message:
            'Os dados de demonstração já foram carregados para esta conta (cliente C01 já existe). Nenhum registo duplicado foi criado.',
        });
      } else {
        setFeedback({
          type: 'success',
          message: `Dados de demonstração carregados: ${res.clientsCount} clientes, ${res.productsCount} produtos e ${res.standardLinesCount} linhas padrão.`,
        });
      }
    } catch (error) {
      let detail = 'Não foi possível carregar os dados de demonstração.';
      if (error instanceof Error) {
        try {
          const parsed = JSON.parse(error.message) as { error?: string };
          if (parsed.error) detail = `Erro ao gravar no Firestore: ${parsed.error}`;
        } catch {
          detail = error.message;
        }
      }
      setFeedback({ type: 'error', message: detail });
    } finally {
      setSeeding(false);
    }
  };

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">Mais</h1>
        <p className="text-sm text-stone-600 mt-1">
          Catálogos base, dados de demonstração e conta de utilizador
        </p>
      </div>

      {/* Atalhos para Clientes e Produtos */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link
          to="/mais/clientes"
          className="min-h-[76px] bg-white border border-stone-200 hover:border-amber-600/50 rounded-2xl p-5 flex items-center justify-between gap-4 transition-colors"
        >
          <div className="flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-stone-900">Clientes</h2>
              <p className="text-sm text-stone-600">
                Gerir clientes fixos, ocasionais, rotas e contactos
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-stone-400 shrink-0" />
        </Link>

        <Link
          to="/mais/produtos"
          className="min-h-[76px] bg-white border border-stone-200 hover:border-amber-600/50 rounded-2xl p-5 flex items-center justify-between gap-4 transition-colors"
        >
          <div className="flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-stone-900">Produtos</h2>
              <p className="text-sm text-stone-600">
                Gerir catálogo de pão, pastelaria e preços em CVE
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-stone-400 shrink-0" />
        </Link>
      </div>

      {/* Secção Dados de Demonstração */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-stone-100 text-stone-700 flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h2 className="text-base font-semibold text-stone-900">Dados de demonstração</h2>
            <p className="text-sm text-stone-600 mt-1">
              Insere os 10 clientes fictícios, 13 produtos e 10 linhas padrão do Anexo A. A operação
              é idempotente: se o cliente C01 já existir, não cria duplicados.
            </p>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : feedback.type === 'info'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {feedback.type === 'success' && <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />}
            {feedback.type === 'info' && <Info className="w-5 h-5 shrink-0 mt-0.5" />}
            {feedback.type === 'error' && <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />}
            <span>{feedback.message}</span>
          </div>
        )}

        <div>
          <button
            type="button"
            onClick={handleSeedDemo}
            disabled={seeding}
            className="min-h-[44px] px-5 py-2.5 bg-amber-700 hover:bg-amber-800 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {seeding ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>A carregar dados...</span>
              </>
            ) : (
              <span>Carregar dados de demonstração</span>
            )}
          </button>
        </div>
      </div>

      {/* Conta atual */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
        <div>
          <span className="text-stone-500">Sessão iniciada como: </span>
          <span className="font-semibold text-stone-900">{user?.displayName || user?.email}</span>
        </div>
        <span className="text-xs text-stone-500 font-mono-tabular">{user?.email}</span>
      </div>
    </section>
  );
}
